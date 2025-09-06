from langchain_community.vectorstores import FAISS
from langchain_huggingface import HuggingFaceEmbeddings
from config import MODELS, DATA_DIR
from pathlib import Path

def index_embeddings(chunks, embedding_model=MODELS['embedding']):
    """Create FAISS index from document chunks."""
    return FAISS.from_documents(chunks, HuggingFaceEmbeddings(model_name=embedding_model))

def save_vectorstore(vectorstore, path=None):
    path = Path(path or DATA_DIR / 'processed' / 'vectorstore')
    path.mkdir(parents=True, exist_ok=True)
    vectorstore.save_local(str(path))
    return path

def load_vectorstore(path=None, embedding_model=MODELS['embedding']):
    path = str(path or DATA_DIR / 'processed' / 'vectorstore')
    return FAISS.load_local(path, HuggingFaceEmbeddings(model_name=embedding_model), allow_dangerous_deserialization=True)