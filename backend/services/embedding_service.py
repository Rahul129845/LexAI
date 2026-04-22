"""
embedding_service.py — Generate embeddings and store/query ChromaDB.
"""
import os
import uuid
from typing import List, Dict, Any

import chromadb
from chromadb.config import Settings
from sentence_transformers import SentenceTransformer
from dotenv import load_dotenv

load_dotenv()

CHROMA_PERSIST_DIR = os.getenv("CHROMA_PERSIST_DIR", "./vectorstore")
COLLECTION_NAME = "legal_docs"

# Load embedding model once at startup (local, no API needed)
_model = SentenceTransformer("all-MiniLM-L6-v2")

# Init persistent ChromaDB client
_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
_collection = _client.get_or_create_collection(
    name=COLLECTION_NAME,
    metadata={"hnsw:space": "cosine"},
)


def generate_and_store(chunks: List[Dict[str, Any]], doc_id: str) -> int:
    """
    Generate embeddings for chunks and store them in ChromaDB.
    Returns the number of chunks stored.
    """
    texts = [c["text"] for c in chunks]
    metadatas = [c["metadata"] for c in chunks]

    embeddings = _model.encode(texts, show_progress_bar=False).tolist()

    ids = [f"{doc_id}_{i}" for i in range(len(chunks))]

    _collection.add(
        ids=ids,
        embeddings=embeddings,
        documents=texts,
        metadatas=metadatas,
    )
    return len(chunks)


def retrieve_chunks(query: str, top_k: int = 5) -> List[Dict[str, Any]]:
    """
    Convert query to embedding and perform Top-K similarity search.
    Returns list of {text, metadata, distance}.
    """
    query_embedding = _model.encode([query], show_progress_bar=False).tolist()[0]

    results = _collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        include=["documents", "metadatas", "distances"],
    )

    chunks = []
    if results and results["documents"]:
        for doc, meta, dist in zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ):
            chunks.append({"text": doc, "metadata": meta, "distance": dist})
    return chunks


def get_collection_count() -> int:
    """Return total number of chunks stored in the collection."""
    return _collection.count()


def delete_doc_chunks(doc_id: str) -> int:
    """Delete all chunks belonging to a specific doc_id."""
    existing = _collection.get(where={"source_file": doc_id})
    if existing and existing["ids"]:
        _collection.delete(ids=existing["ids"])
        return len(existing["ids"])
    return 0
