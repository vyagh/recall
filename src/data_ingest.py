from config import NOTES_PATHS, NOTES_EXTENSIONS, NOTES_EXCLUDE
from pathlib import Path
from langchain_core.documents import Document

def ingest_data():
    """Load all notes from configured directories."""
    documents = []
    
    for base_path in NOTES_PATHS:
        if not base_path.exists():
            print(f"Warning: Path does not exist: {base_path}")
            continue
            
        for ext in NOTES_EXTENSIONS:
            for file_path in base_path.rglob(f"*{ext}"):
                # Skip excluded directories
                if any(excl in str(file_path) for excl in NOTES_EXCLUDE):
                    continue
                
                try:
                    content = file_path.read_text(encoding='utf-8', errors='ignore')
                    if content.strip():  # Only add non-empty files
                        documents.append(Document(
                            page_content=content,
                            metadata={
                                "source": str(file_path),
                                "type": "note",
                                "filename": file_path.name
                            }
                        ))
                except Exception as e:
                    print(f"Warning: Could not read {file_path}: {e}")
    
    if not documents:
        raise ValueError(f"No notes found in {NOTES_PATHS}")
    
    return documents
