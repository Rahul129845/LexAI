"""
routers/query.py — Text and voice query endpoints.
"""
import os
import uuid
import shutil
from pathlib import Path
from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel
from typing import Optional

from services.rag_service import generate_response
from services.stt_service import transcribe_audio
from services.tts_service import synthesize_speech

UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")
Path(UPLOAD_DIR).mkdir(parents=True, exist_ok=True)

router = APIRouter()

# In-memory chat history (per server session)
chat_history: list = []


class QueryRequest(BaseModel):
    query: str
    top_k: Optional[int] = 5
    tts: Optional[bool] = True


@router.post("/query")
def text_query(request: QueryRequest):
    """
    Accept a text query, run RAG pipeline, return structured response + optional TTS audio.
    """
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    result = generate_response(request.query, top_k=request.top_k)

    # Generate TTS for the explanation
    audio_url = None
    if request.tts and result.get("explanation"):
        try:
            audio_url = synthesize_speech(result["explanation"])
        except Exception as e:
            audio_url = None  # TTS failure is non-fatal

    # Save to chat history
    chat_history.append({
        "role": "user",
        "content": request.query,
    })
    chat_history.append({
        "role": "assistant",
        "content": result["explanation"],
        "risks": result["risks"],
    })

    return {
        **result,
        "audio_url": audio_url,
        "chat_history": chat_history[-10:],  # Last 5 exchanges
    }


@router.post("/voice-query")
def voice_query(
    audio: UploadFile = File(...),
    top_k: int = 5,
    tts: bool = True,
):
    """
    Accept an audio file, transcribe via Whisper, then run RAG pipeline.
    """
    # Save audio file temporarily
    audio_filename = f"{uuid.uuid4().hex}_{audio.filename}"
    audio_path = os.path.join(UPLOAD_DIR, audio_filename)

    with open(audio_path, "wb") as buffer:
        shutil.copyfileobj(audio.file, buffer)

    try:
        # Transcribe audio to text
        transcript = transcribe_audio(audio_path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Speech transcription failed: {str(e)}")
    finally:
        # Clean up temp audio file
        if os.path.exists(audio_path):
            os.remove(audio_path)

    if not transcript.strip():
        raise HTTPException(status_code=422, detail="Could not transcribe audio. Please speak clearly and try again.")

    # Run RAG pipeline with transcribed text
    result = generate_response(transcript, top_k=top_k)

    # Generate TTS audio for response
    audio_url = None
    if tts and result.get("explanation"):
        try:
            audio_url = synthesize_speech(result["explanation"])
        except Exception:
            audio_url = None

    # Save to chat history
    chat_history.append({"role": "user", "content": transcript, "type": "voice"})
    chat_history.append({"role": "assistant", "content": result["explanation"], "risks": result["risks"]})

    return {
        **result,
        "transcript": transcript,
        "audio_url": audio_url,
        "chat_history": chat_history[-10:],
    }


@router.get("/history")
async def get_history():
    """Return chat history."""
    return {"chat_history": chat_history}


@router.delete("/history")
async def clear_history():
    """Clear chat history."""
    chat_history.clear()
    return {"status": "cleared"}
