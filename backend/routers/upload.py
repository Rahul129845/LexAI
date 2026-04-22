"""
routers/upload.py — PDF upload + ingestion endpoint.
Runs clause detection after embedding and stores results in memory.
"""
import os
import uuid
import shutil
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv

from services.pdf_service import extract_text_from_pdf, chunk_text
from services.embedding_service import generate_and_store
from services.clause_service import detect_clauses

load_dotenv()

UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

router = APIRouter()

# In-memory store: doc_id → clause list (cleared on each new upload)
_clause_store: dict = {}
_last_doc_id: str = ""


@router.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    """
    Upload a PDF legal document.
    Pipeline: Save → Extract → Chunk → Embed → Detect Clauses → Store
    """
    global _last_doc_id

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    # Save the uploaded file
    doc_id = uuid.uuid4().hex
    safe_name = f"{doc_id}_{file.filename}"
    file_path = os.path.join(UPLOAD_DIR, safe_name)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Extract text from PDF
    pages = extract_text_from_pdf(file_path)
    if not pages:
        raise HTTPException(
            status_code=422,
            detail="Could not extract text from PDF. Ensure it is not a scanned image-only PDF.",
        )

    # Chunk the text
    chunks = chunk_text(pages, source_file=file.filename)

    # Generate embeddings and store in ChromaDB
    chunk_count = generate_and_store(chunks, doc_id=doc_id)

    # Detect legal clauses
    clauses = detect_clauses(pages)

    # Store for later retrieval
    _clause_store.clear()
    _clause_store[doc_id] = clauses
    _last_doc_id = doc_id

    return {
        "status": "success",
        "doc_id": doc_id,
        "filename": file.filename,
        "pages_processed": len(pages),
        "chunk_count": chunk_count,
        "clause_count": len(clauses),
        "clauses": clauses,
        "message": f"Document ingested successfully. {chunk_count} chunks stored, {len(clauses)} clauses detected.",
    }


@router.get("/clauses")
def get_clauses():
    """Return detected clauses for the most recently uploaded document."""
    if not _last_doc_id or _last_doc_id not in _clause_store:
        return {"clauses": []}
    return {"clauses": _clause_store[_last_doc_id]}


@router.get("/clauses/{doc_id}")
def get_clauses_by_doc(doc_id: str):
    """Return detected clauses for a specific doc_id."""
    if doc_id not in _clause_store:
        return {"clauses": []}
    return {"clauses": _clause_store[doc_id]}
