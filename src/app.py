from langchain_ollama import ChatOllama
from langchain_classic.chains import RetrievalQA
from config import OLLAMA_BASE_URL, MODELS, DATA_DIR
from vector_store import load_vectorstore, index_embeddings, save_vectorstore
from chunker import chunk_documents
from data_ingest import ingest_data
import shutil

def get_qa_chain():
    model = ChatOllama(
        model=MODELS['llm'],
        base_url=OLLAMA_BASE_URL,
        temperature=MODELS['temperature'],
        num_predict=MODELS['num_predict'],
    )
    
    vectorstore_path = DATA_DIR / 'processed' / 'vectorstore'
    try:
        return RetrievalQA.from_chain_type(
            llm=model,
            chain_type="stuff",
            retriever=load_vectorstore(str(vectorstore_path)).as_retriever(search_kwargs={"k": MODELS['top_k']}),
            return_source_documents=True
        )
    except Exception as e:
        print(f"Vector store not found or corrupted. Rebuilding... ({type(e).__name__})")
        # Remove corrupted/old vector store
        if vectorstore_path.exists():
            shutil.rmtree(vectorstore_path)
        chunks = chunk_documents(ingest_data())
        vectorstore = index_embeddings(chunks)
        save_vectorstore(vectorstore, str(vectorstore_path))
        return RetrievalQA.from_chain_type(
            llm=model,
            chain_type="stuff",
            retriever=vectorstore.as_retriever(search_kwargs={"k": MODELS['top_k']}),
            return_source_documents=True
        )
