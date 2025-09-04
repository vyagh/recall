from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document
from config import MODELS

def chunk_documents(documents):
    """Split documents into smaller chunks for better retrieval."""
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=MODELS['chunk_size'],
        chunk_overlap=50,
        length_function=len
    )
    
    chunks = []
    for doc in documents:
        split_texts = text_splitter.split_text(doc.page_content)
        for i, chunk_text in enumerate(split_texts):
            chunks.append(Document(
                page_content=chunk_text,
                metadata={**doc.metadata, "chunk_id": i}
            ))
    return chunks
