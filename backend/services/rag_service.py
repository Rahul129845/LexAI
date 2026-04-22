"""
rag_service.py — RAG retrieval + Ollama LLM response generation.
"""
import os
from typing import List, Dict, Any

from langchain_ollama import OllamaLLM
from langchain_core.prompts import PromptTemplate
from dotenv import load_dotenv

from services.embedding_service import retrieve_chunks
from services.risk_service import detect_risks

load_dotenv()

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3")

# Prompt template for legal simplification
LEGAL_PROMPT = PromptTemplate(
    input_variables=["query", "context"],
    template="""You are a legal document assistant that helps people understand complex legal language.
Using ONLY the context below, answer the user's question in simple, plain English.

Context from the legal document:
{context}

User Question: {query}

Provide your response in this EXACT format:

## Simple Explanation
[Explain in 2-3 sentences what the relevant clause means in plain English]

## Clause Breakdown
[List the key points as numbered items, one per clause or concept]

## Quick Summary
[3-5 bullet points summarizing the most important takeaways]

## ⚠️ Important Notes
[Any deadlines, obligations, or consequences the user should be aware of]

Keep your language simple, clear, and avoid legal jargon.
""",
)

RISK_PROMPT = PromptTemplate(
    input_variables=["context"],
    template="""You are a legal risk analyst. Review the following legal text and identify:
1. Any penalties or fines
2. Termination conditions
3. Liabilities and obligations
4. Critical deadlines
5. Any other risks

Legal text:
{context}

List only the ACTUAL risks found in the text. If none found, say "No significant risks detected."
Be concise and direct.
""",
)


def _get_llm() -> OllamaLLM:
    return OllamaLLM(base_url=OLLAMA_BASE_URL, model=OLLAMA_MODEL)


def call_ollama(prompt: str) -> str:
    """
    Send a raw prompt string directly to Ollama and return the text response.
    Used for tasks like document comparison that don't require RAG retrieval.
    """
    llm = _get_llm()
    return llm.invoke(prompt).strip()


def generate_response(query: str, top_k: int = 5) -> Dict[str, Any]:
    """
    Full RAG pipeline:
    1. Retrieve top-K relevant chunks
    2. Build context
    3. Generate LLM response
    4. Run risk detection
    Returns structured response dict.
    """
    # Step 1: Retrieve relevant chunks
    chunks = retrieve_chunks(query, top_k=top_k)

    if not chunks:
        return {
            "query": query,
            "chunks": [],
            "explanation": "No relevant content found in the uploaded documents. Please upload a legal document first.",
            "risks": [],
            "sources": [],
        }

    # Step 2: Build context string
    context = "\n\n---\n\n".join(
        [f"[Page {c['metadata'].get('page', '?')}]: {c['text']}" for c in chunks]
    )

    # Step 3: Generate main response via Ollama
    llm = _get_llm()
    chain = LEGAL_PROMPT | llm
    explanation = chain.invoke({"query": query, "context": context})

    # Step 4: Detect risks from retrieved context
    full_context_text = " ".join([c["text"] for c in chunks])
    risks = detect_risks(full_context_text)

    # Step 5: Collect source references
    sources = [
        {
            "page": c["metadata"].get("page"),
            "source_file": c["metadata"].get("source_file"),
            "snippet": c["text"][:200] + "..." if len(c["text"]) > 200 else c["text"],
            "relevance_score": round(1 - c.get("distance", 0), 3),
        }
        for c in chunks
    ]

    return {
        "query": query,
        "chunks": chunks,
        "explanation": explanation.strip(),
        "risks": risks,
        "sources": sources,
    }
