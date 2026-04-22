# LexAI — Voice-Based Legal Document Simplifier

> RAG-powered legal assistant. Upload any legal PDF and ask questions by voice or text. Get plain-English explanations, clause breakdowns, and risk highlights — all running 100% locally and for free.

---

## Tech Stack (All Free & Local)

| Component | Tool |
|---|---|
| Backend | Python + FastAPI |
| LLM | Ollama (`llama3`) |
| Vector DB | ChromaDB (persistent) |
| Embeddings | `sentence-transformers` |
| STT | OpenAI Whisper (local) |
| TTS | gTTS |
| Frontend | HTML + CSS + Vanilla JS |

---

## Prerequisites

### 1. Install Ollama
Download from https://ollama.com and install, then run:
```bash
ollama pull llama3
```

### 2. Python 3.11+
Make sure Python is installed.

---

## Setup & Run

### Step 1 — Create Virtual Environment
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate
```

### Step 2 — Install Dependencies
```bash
pip install -r requirements.txt
```

### Step 3 — Start the App
From the **project root**:
```bash
python run.py
```
Or from the `backend/` folder:
```bash
uvicorn main:app --reload --port 8000
```

### Step 4 — Open in Browser
```
http://localhost:8000
```

---

## How to Use

1. **Upload a PDF** — Drag and drop or click to browse. The document is chunked, embedded, and stored in ChromaDB automatically.
2. **Ask a question** — Type in the query box or click **🎤 Record** to ask by voice.
3. **View results** — Get a plain-English explanation, clause-by-clause breakdown, bullet summary, and ⚠️ risk highlights.
4. **Listen** — The response is converted to audio via gTTS and played back automatically.

---

## Project Structure

```
legal-doc-simplifier/
├── run.py                        ← Launch server from here
├── .env                          ← Config (model, paths)
├── backend/
│   ├── main.py                   ← FastAPI app
│   ├── requirements.txt
│   ├── routers/
│   │   ├── upload.py             ← POST /api/upload
│   │   ├── query.py              ← POST /api/query, /api/voice-query
│   │   └── tts.py                ← POST /api/tts
│   ├── services/
│   │   ├── pdf_service.py        ← Extract + chunk PDF
│   │   ├── embedding_service.py  ← Embed + ChromaDB
│   │   ├── rag_service.py        ← Retrieval + Ollama LLM
│   │   ├── stt_service.py        ← Whisper STT
│   │   ├── tts_service.py        ← gTTS
│   │   └── risk_service.py       ← Risk keyword detection
│   ├── vectorstore/              ← ChromaDB data (auto-created)
│   └── uploads/                  ← PDF + TTS audio (auto-created)
└── frontend/
    ├── index.html
    ├── style.css
    └── app.js
```

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/upload` | Upload + ingest a PDF |
| POST | `/api/query` | Text query via RAG |
| POST | `/api/voice-query` | Audio file → STT → RAG |
| POST | `/api/tts` | Text → audio file |
| GET | `/api/history` | Get chat history |
| DELETE | `/api/history` | Clear chat history |

---

## Notes

- First query after startup may be slow (~10–30 sec) as Whisper and Ollama models load.
- gTTS requires an internet connection for audio synthesis only.
- All other processing (LLM, STT, Embeddings) is fully offline.
