"""
pdf_service.py — Extract and chunk text from uploaded PDFs.
"""
import os
import pdfplumber
from typing import List, Dict, Any
from langchain_text_splitters import RecursiveCharacterTextSplitter


def extract_text_from_pdf(file_path: str) -> List[Dict[str, Any]]:
    """
    Extract text from each page of a PDF.
    Returns a list of dicts: {page_number, text}
    """
    pages = []
    with pdfplumber.open(file_path) as pdf:
        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            if text.strip():
                pages.append({
                    "page_number": i + 1,
                    "text": text.strip(),
                })
    return pages


def chunk_text(pages: List[Dict[str, Any]], source_file: str) -> List[Dict[str, Any]]:
    """
    Split page texts into overlapping chunks with metadata.
    Returns list of {text, metadata: {page, section_index, source_file}}
    """
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=800,
        chunk_overlap=100,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks = []
    for page_data in pages:
        page_chunks = splitter.split_text(page_data["text"])
        for idx, chunk_text_content in enumerate(page_chunks):
            chunks.append({
                "text": chunk_text_content,
                "metadata": {
                    "page": page_data["page_number"],
                    "section_index": idx,
                    "source_file": source_file,
                },
            })
    return chunks
