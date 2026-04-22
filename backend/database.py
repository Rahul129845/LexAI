import sqlite3
import json
import os
from datetime import datetime

DB_PATH = "lexai_notes.db"

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            content TEXT NOT NULL,
            meta_data TEXT,
            created_at TEXT NOT NULL
        )
    ''')
    conn.commit()
    conn.close()

# Initialize on import
init_db()

def add_note(note_type: str, content: str, meta_data: dict = None):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO notes (type, content, meta_data, created_at) VALUES (?, ?, ?, ?)",
        (note_type, content, json.dumps(meta_data or {}), datetime.now().isoformat())
    )
    conn.commit()
    note_id = cursor.lastrowid
    conn.close()
    return note_id

def get_notes():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM notes ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    
    notes = []
    for row in rows:
        notes.append({
            "id": row["id"],
            "type": row["type"],
            "content": row["content"],
            "meta_data": json.loads(row["meta_data"] if row["meta_data"] else "{}"),
            "created_at": row["created_at"]
        })
    return notes

def delete_note(note_id: int):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM notes WHERE id = ?", (note_id,))
    conn.commit()
    conn.close()
