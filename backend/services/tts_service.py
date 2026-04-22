"""
tts_service.py — Text-to-speech using gTTS (free, local output).
"""
import os
import uuid
from pathlib import Path
from gtts import gTTS
from dotenv import load_dotenv

load_dotenv()

TTS_DIR = os.getenv("TTS_DIR", "./uploads/tts")
Path(TTS_DIR).mkdir(parents=True, exist_ok=True)


def synthesize_speech(text: str, lang: str = "en") -> str:
    """
    Convert text to speech using gTTS.
    Saves .mp3 to TTS_DIR.
    Returns the relative URL path to the audio file.
    """
    # Truncate very long responses for TTS (first 1000 chars for readability)
    tts_text = text[:1500] if len(text) > 1500 else text

    filename = f"{uuid.uuid4().hex}.mp3"
    output_path = os.path.join(TTS_DIR, filename)

    tts = gTTS(text=tts_text, lang=lang, slow=False)
    tts.save(output_path)

    # Return URL path relative to server root
    return f"/uploads/tts/{filename}"
