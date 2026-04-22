"""
run.py — Simple launcher for LexAI backend.
Run: python run.py
"""
import subprocess
import sys
import os

os.chdir(os.path.dirname(__file__) + "/backend")

subprocess.run([
    sys.executable, "-m", "uvicorn", "main:app",
    "--host", "0.0.0.0",
    "--port", "8000",
    "--reload"
])
