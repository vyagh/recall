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

# -- State --
qa_chain = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize the RAG chain once at startup."""
    global qa_chain
    print("Initializing RAG chain...")
    qa_chain = get_qa_chain()
    print("Ready")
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
    result = qa_chain.invoke({"query": req.query})
    return {"answer": result["result"]}
