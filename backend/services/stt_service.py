"""
stt_service.py — Speech-to-text using local Whisper model.
ffmpeg is provided automatically via imageio-ffmpeg (no system install needed).
"""
import os
import sys
import whisper
from dotenv import load_dotenv

load_dotenv()

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "base")

# ── Auto-inject ffmpeg from imageio_ffmpeg (no system install required) ──────
import subprocess
try:
    import imageio_ffmpeg
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    
    # Monkeypatch subprocess.Popen to intercept Whisper's ffmpeg call locally
    _original_popen = subprocess.Popen
    def patched_popen(*args, **kwargs):
        if len(args) > 0 and isinstance(args[0], list) and args[0][0] == "ffmpeg":
            args[0][0] = ffmpeg_exe
        elif "args" in kwargs and isinstance(kwargs["args"], list) and kwargs["args"][0] == "ffmpeg":
            kwargs["args"][0] = ffmpeg_exe
        return _original_popen(*args, **kwargs)
    
    subprocess.Popen = patched_popen
    print(f"[STT] ffmpeg monkeypatched to use: {ffmpeg_exe}")
except Exception as e:
    print(f"[STT] Warning: could not set up imageio_ffmpeg monkeypatch: {e}")

# Load Whisper model once at startup
_whisper_model = None


def _get_model():
    global _whisper_model
    if _whisper_model is None:
        print(f"[STT] Loading Whisper model: {WHISPER_MODEL}")
        _whisper_model = whisper.load_model(WHISPER_MODEL)
        print("[STT] Whisper model loaded.")
    return _whisper_model


def transcribe_audio(audio_file_path: str) -> str:
    """
    Transcribe an audio file to text using local Whisper.
    Supports: mp3, wav, m4a, ogg, webm, etc.
    Returns transcribed text string.
    """
    model = _get_model()
    result = model.transcribe(audio_file_path, fp16=False)
    text = result.get("text", "").strip()
    return text
