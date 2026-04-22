"""
routers/compare.py — Document comparison endpoint.
Accepts two PDFs, extracts their text, and uses Ollama to perform
a staggered section-by-section analysis to stay within local model context limits.
"""
import os
import uuid
import shutil
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException
from services.pdf_service import extract_text_from_pdf, chunk_text
from services.rag_service import call_ollama

UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

router = APIRouter()

MAX_CHARS_PER_DOC = 6000  # Stay safely within local 8B model context

def _truncate(text: str, max_chars: int = MAX_CHARS_PER_DOC) -> str:
    """Truncate text to stay within model context window."""
    if len(text) <= max_chars:
        return text
    return text[:max_chars] + "\n\n[...document truncated for context window...]"


@router.post("/compare")
async def compare_documents(
    base_file: UploadFile = File(...),
    target_file: UploadFile = File(...),
):
    """
    Compare two legal PDF documents.
    Returns high-level clause differences, missing/added clauses, and risk escalation.
    """
    for f in [base_file, target_file]:
        if not f.filename.lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail=f"Only PDF files are supported. Got: {f.filename}")

    # Save both files temporarily
    base_path = os.path.join(UPLOAD_DIR, f"{uuid.uuid4().hex}_{base_file.filename}")
    target_path = os.path.join(UPLOAD_DIR, f"{uuid.uuid4().hex}_{target_file.filename}")

    try:
        with open(base_path, "wb") as b:
            shutil.copyfileobj(base_file.file, b)
        with open(target_path, "wb") as t:
            shutil.copyfileobj(target_file.file, t)

        # Extract text from both PDFs
        base_pages = extract_text_from_pdf(base_path)
        target_pages = extract_text_from_pdf(target_path)

        if not base_pages:
            raise HTTPException(status_code=422, detail="Could not extract text from Base Document.")
        if not target_pages:
            raise HTTPException(status_code=422, detail="Could not extract text from Target Document.")

        base_text = "\n\n".join([p["text"] for p in base_pages])
        target_text = "\n\n".join([p["text"] for p in target_pages])

        # Truncate to stay within model context
        base_text = _truncate(base_text)
        target_text = _truncate(target_text)

        # Prompt Ollama to compare
        prompt = f"""You are a senior legal analyst AI. You have been given two legal documents to compare.

=== BASE DOCUMENT ({base_file.filename}) ===
{base_text}

=== TARGET DOCUMENT ({target_file.filename}) ===
{target_text}

Perform a detailed comparative legal analysis. Structure your response with these exact sections:

## 📋 High-Level Summary
Briefly describe what each document is about and their key differences in 2-3 sentences.

## ⚖️ Key Clause Differences
CRITICAL: You MUST present this section as a Markdown TABLE. DO NOT use bullet points or lists.
Format the table with exactly three columns: | Clause | Base Document | Target Document |

Example Table Format (FOLLOW THIS EXACTLY):
| Clause | Base Document ({base_file.filename}) | Target Document ({target_file.filename}) |
| :--- | :--- | :--- |
| Payment Terms | 30 days net | 60 days net |
| Liability | Capped at fee | Unlimited |

List differences in payment terms, liability, termination, confidentiality, etc. in this table.

## ➕ Clauses Added in Target
List clauses or sections that exist in the Target Document but are absent from the Base Document.

## ➖ Clauses Removed from Base
List clauses or sections present in the Base Document that are missing from the Target Document.

## ⚠️ Risk Escalation Analysis
Identify which document carries more legal risk and explain why in plain English. Note any red flags or concerning language.

## ✅ Recommendation
Give a plain-English recommendation: which version is more favorable, and what should be negotiated or flagged before signing.
"""

        result = call_ollama(prompt)

        return {
            "status": "success",
            "base_filename": base_file.filename,
            "target_filename": target_file.filename,
            "base_pages": len(base_pages),
            "target_pages": len(target_pages),
            "comparison": result,
        }

    finally:
        # Always clean up temp files
        for path in [base_path, target_path]:
            if os.path.exists(path):
                os.remove(path)
