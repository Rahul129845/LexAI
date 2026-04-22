"""
routers/tts.py — Standalone TTS endpoint.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from services.tts_service import synthesize_speech

router = APIRouter()


class TTSRequest(BaseModel):
    text: str
    lang: Optional[str] = "en"


@router.post("/tts")
async def text_to_speech(request: TTSRequest):
    """
    Convert text to speech. Returns URL to the generated audio file.
    """
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty.")

    try:
        audio_url = synthesize_speech(request.text, lang=request.lang)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"TTS synthesis failed: {str(e)}")

    return {"audio_url": audio_url, "lang": request.lang}
