import os
import sys
from pathlib import Path
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

# Ensure directories exist
for d in [
    os.getenv("UPLOAD_DIR", "./uploads"),
    os.getenv("TTS_DIR", "./uploads/tts"),
    os.getenv("CHROMA_PERSIST_DIR", "./vectorstore"),
]:
    Path(d).mkdir(parents=True, exist_ok=True)

from routers import upload, query, tts, notes, compare

app = FastAPI(
    title="Legal Document Simplifier API",
    description="RAG-powered voice-based legal document simplifier",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(upload.router, prefix="/api", tags=["Upload"])
app.include_router(query.router, prefix="/api", tags=["Query"])
app.include_router(tts.router, prefix="/api", tags=["TTS"])
app.include_router(notes.router, prefix="/api", tags=["Notes"])
app.include_router(compare.router, prefix="/api", tags=["Compare"])

# Serve uploaded files (audio etc.)
app.mount("/uploads", StaticFiles(directory=os.getenv("UPLOAD_DIR", "./uploads")), name="uploads")

# Serve frontend
frontend_dir = Path(__file__).parent.parent / "frontend"
if frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
