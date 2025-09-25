import os
import sys

# Ensure src/ is on the path so local imports work
sys.path.insert(0, os.path.dirname(__file__))

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app import get_qa_chain
from config import MODELS, NOTES_PATHS, OLLAMA_BASE_URL
from data_ingest import ingest_data
from chunker import chunk_documents
import json
import time
import urllib.request

# -- State --
qa_chain = None
cached_docs = []
chunk_count = 0


def check_ollama():
    """Quick pre-flight: is Ollama running and does the model exist?"""
    try:
        with urllib.request.urlopen(f"{OLLAMA_BASE_URL}/api/tags", timeout=3) as r:
            models = [m["name"] for m in json.loads(r.read())["models"]]
    except Exception:
        print(f"WARNING: Cannot reach Ollama at {OLLAMA_BASE_URL}. Is it running?")
        return
    if not any(m.startswith(MODELS["llm"]) for m in models):
        print(f"WARNING: Model '{MODELS['llm']}' not found. Run: ollama pull {MODELS['llm']}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize the RAG chain once at startup."""
    global qa_chain, cached_docs, chunk_count
    print("Initializing RAG chain...")
    check_ollama()
    qa_chain = get_qa_chain()
    cached_docs = ingest_data()
    chunk_count = len(chunk_documents(cached_docs))
    print(f"Ready — {len(cached_docs)} docs, {chunk_count} chunks")
    yield


app = FastAPI(lifespan=lifespan)

# -- Static files --
static_dir = os.path.join(os.path.dirname(__file__), "static")
app.mount("/static", StaticFiles(directory=static_dir), name="static")


@app.get("/")
def index():
    return FileResponse(os.path.join(static_dir, "index.html"))


# -- API models --
class QueryRequest(BaseModel):
    query: str


# -- Endpoints --
@app.post("/api/query")
def api_query(req: QueryRequest):
    start = time.time()
    result = qa_chain.invoke({"query": req.query})
    sources = [
        doc.metadata.get("source", "").replace(os.path.expanduser("~"), "~")
        for doc in result["source_documents"]
    ]
    return {
        "answer": result["result"],
        "sources": sources,
        "elapsed": round(time.time() - start, 1),
    }


@app.get("/api/config")
def api_config():
    notes_path = str(NOTES_PATHS[0]).replace(os.path.expanduser("~"), "~")
    return {
        "llm": MODELS["llm"],
        "embedding": MODELS["embedding"],
        "chunk_size": MODELS["chunk_size"],
        "top_k": MODELS["top_k"],
        "notes_path": notes_path,
        "chunks": chunk_count,
        "ollama_url": OLLAMA_BASE_URL,
    }


@app.get("/api/sources")
def api_sources():
    files = sorted(
        set(
            d.metadata.get("source", "").replace(os.path.expanduser("~"), "~")
            for d in cached_docs
        )
    )
    return {"count": len(files), "files": files}


@app.get("/api/preview")
def api_preview(path: str):
    """Return the contents of a source file for inline preview.
    Only files under configured NOTES_PATHS are served, capped at 4 KB."""
    real = os.path.expanduser(path)
    # Security: only serve files that live under a configured notes path
    if not any(real.startswith(str(p)) for p in NOTES_PATHS):
        return {"error": "path not allowed"}
    if not os.path.isfile(real):
        return {"error": "file not found"}
    try:
        with open(real, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read(4001)
        truncated = len(content) > 4000
        if truncated:
            content = content[:4000]
        return {"path": path, "content": content, "truncated": truncated}
    except Exception as e:
        return {"error": f"could not read file: {e}"}
