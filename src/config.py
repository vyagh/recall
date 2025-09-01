from pathlib import Path
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Paths
DATA_DIR = Path(__file__).parent / 'data'

# Ollama Configuration
OLLAMA_BASE_URL = os.getenv('OLLAMA_BASE_URL', 'http://localhost:11434')

# Notes Configuration
NOTES_PATHS = [
    Path.home() / "Documents",
]
NOTES_EXTENSIONS = [".md", ".txt"]
NOTES_EXCLUDE = ["node_modules", ".git", "venv", "__pycache__", ".obsidian"]

# Models & Parameters
MODELS = {
    'embedding': 'all-MiniLM-L6-v2',
    'llm': "llama3.2:3b",
    'temperature': 0.2,
    'num_predict': 256,
    'chunk_size': 500,
    'top_k': 5,
}
