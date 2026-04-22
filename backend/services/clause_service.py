"""
clause_service.py — Auto-detect legal clause sections from extracted PDF text.
Uses keyword matching per page to classify clauses by type and risk level.
"""
import re
from typing import List, Dict, Any

# Clause definitions: name, icon, risk_level, keywords to match
CLAUSE_DEFINITIONS = [
    {
        "type": "TERMINATION",
        "label": "Termination",
        "icon": "🚫",
        "risk_level": "HIGH",
        "keywords": ["termination", "terminate", "terminating", "cancellation", "cancel", "expiration"],
    },
    {
        "type": "LIABILITY",
        "label": "Liability & Indemnity",
        "icon": "⚖️",
        "risk_level": "HIGH",
        "keywords": ["liability", "liable", "indemnify", "indemnification", "indemnity", "damages", "limitation of liability", "consequential"],
    },
    {
        "type": "CONFIDENTIALITY",
        "label": "Confidentiality / NDA",
        "icon": "🔒",
        "risk_level": "HIGH",
        "keywords": ["confidential", "non-disclosure", "nda", "proprietary", "trade secret", "non disclosure"],
    },
    {
        "type": "PAYMENT",
        "label": "Payment Terms",
        "icon": "💰",
        "risk_level": "MEDIUM",
        "keywords": ["payment", "fee", "fees", "invoice", "compensation", "remuneration", "salary", "pricing", "cost", "rate"],
    },
    {
        "type": "GOVERNING_LAW",
        "label": "Governing Law",
        "icon": "🏛️",
        "risk_level": "MEDIUM",
        "keywords": ["governing law", "jurisdiction", "applicable law", "governed by", "laws of"],
    },
    {
        "type": "INTELLECTUAL_PROPERTY",
        "label": "Intellectual Property",
        "icon": "💡",
        "risk_level": "HIGH",
        "keywords": ["intellectual property", "copyright", "patent", "trademark", "ownership", "work product", "assignment of"],
    },
    {
        "type": "DISPUTE_RESOLUTION",
        "label": "Dispute Resolution",
        "icon": "⚔️",
        "risk_level": "MEDIUM",
        "keywords": ["dispute", "arbitration", "mediation", "litigation", "arbitrate", "settle", "claim"],
    },
    {
        "type": "FORCE_MAJEURE",
        "label": "Force Majeure",
        "icon": "🌪️",
        "risk_level": "MEDIUM",
        "keywords": ["force majeure", "act of god", "unforeseen", "beyond control", "natural disaster"],
    },
    {
        "type": "NON_COMPETE",
        "label": "Non-Compete / Non-Solicit",
        "icon": "🚷",
        "risk_level": "HIGH",
        "keywords": ["non-compete", "non-solicitation", "non-competition", "restraint of trade", "non compete"],
    },
    {
        "type": "WARRANTIES",
        "label": "Warranties & Representations",
        "icon": "✅",
        "risk_level": "MEDIUM",
        "keywords": ["warranty", "warranties", "represent", "representations", "as-is", "disclaimer"],
    },
    {
        "type": "AMENDMENT",
        "label": "Amendments & Modifications",
        "icon": "✏️",
        "risk_level": "LOW",
        "keywords": ["amendment", "modify", "modification", "change", "addendum", "supplement"],
    },
    {
        "type": "NOTICES",
        "label": "Notices",
        "icon": "📬",
        "risk_level": "LOW",
        "keywords": ["notice", "notices", "notification", "written notice", "notify"],
    },
]


def detect_clauses(pages: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Scan each page's text for clause keywords.
    Returns a deduplicated list of detected clauses sorted by page.
    Each clause: { type, label, icon, risk_level, page, snippet, keyword }
    """
    seen_types = set()
    detected = []

    for page_data in pages:
        page_num = page_data.get("page_number", 1)
        text = page_data.get("text", "")
        text_lower = text.lower()

        for clause_def in CLAUSE_DEFINITIONS:
            if clause_def["type"] in seen_types:
                continue  # Only capture first occurrence per clause type

            for keyword in clause_def["keywords"]:
                if keyword in text_lower:
                    # Find the matching sentence for the snippet
                    idx = text_lower.find(keyword)
                    start = max(0, idx - 60)
                    end = min(len(text), idx + 180)
                    snippet = text[start:end].strip()
                    snippet = re.sub(r'\s+', ' ', snippet)

                    detected.append({
                        "type": clause_def["type"],
                        "label": clause_def["label"],
                        "icon": clause_def["icon"],
                        "risk_level": clause_def["risk_level"],
                        "page": page_num,
                        "snippet": snippet,
                        "keyword": keyword,
                    })
                    seen_types.add(clause_def["type"])
                    break  # Move to next clause_def once matched

    # Sort by page order
    detected.sort(key=lambda c: c["page"])
    return detected
