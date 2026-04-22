from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, Dict, Any
import database

router = APIRouter()

class NoteCreate(BaseModel):
    type: str
    content: str
    meta_data: Optional[Dict[str, Any]] = None

@router.post("/notes")
def create_note(request: NoteCreate):
    try:
        note_id = database.add_note(request.type, request.content, request.meta_data)
        return {"status": "success", "id": note_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/notes")
def list_notes():
    return {"notes": database.get_notes()}

@router.delete("/notes/{note_id}")
def delete_note(note_id: int):
    database.delete_note(note_id)
    return {"status": "success"}
