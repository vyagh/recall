import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from config import MODELS, NOTES_PATHS, OLLAMA_BASE_URL

def test_config_loads():
    assert MODELS["llm"] == "llama3.2:3b"
    assert MODELS["top_k"] > 0
    assert MODELS["chunk_size"] > 0

def test_notes_paths_configured():
    assert len(NOTES_PATHS) > 0
    for p in NOTES_PATHS:
        assert hasattr(p, "exists"), "NOTES_PATHS should contain Path-like objects"

def test_ollama_url_format():
    assert OLLAMA_BASE_URL.startswith("http")
