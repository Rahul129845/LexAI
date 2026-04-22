"""
risk_service.py — Detect risky clauses in legal text.
"""
import re
from typing import List, Dict, Any

RISK_KEYWORDS = [
    "penalty", "penalties",
    "termination", "terminate",
    "liability", "liable",
    "obligation", "obligate",
    "deadline",
    "indemnify", "indemnification",
    "breach",
    "forfeit", "forfeiture",
    "damages",
    "non-disclosure", "confidentiality",
    "irrevocable",
    "waive", "waiver",
    "arbitration",
    "governing law",
]

RISK_LEVELS = {
    "penalty": "HIGH",
    "penalties": "HIGH",
    "termination": "HIGH",
    "terminate": "HIGH",
    "liability": "HIGH",
    "liable": "HIGH",
    "breach": "HIGH",
    "forfeit": "HIGH",
    "forfeiture": "HIGH",
    "damages": "HIGH",
    "indemnify": "MEDIUM",
    "indemnification": "MEDIUM",
    "obligation": "MEDIUM",
    "obligate": "MEDIUM",
    "deadline": "MEDIUM",
    "non-disclosure": "MEDIUM",
    "confidentiality": "MEDIUM",
    "irrevocable": "MEDIUM",
    "waive": "LOW",
    "waiver": "LOW",
    "arbitration": "LOW",
    "governing law": "LOW",
}


def detect_risks(text: str) -> List[Dict[str, Any]]:
    """
    Scan text for risk keywords. Returns list of risk findings.
    Each finding: {keyword, sentence, risk_level}
    """
    risks = []
    sentences = re.split(r"(?<=[.!?])\s+", text)

    seen_sentences = set()
    for sentence in sentences:
        sentence_lower = sentence.lower()
        for keyword in RISK_KEYWORDS:
            if keyword in sentence_lower and sentence not in seen_sentences:
                risks.append({
                    "keyword": keyword,
                    "sentence": sentence.strip(),
                    "risk_level": RISK_LEVELS.get(keyword, "LOW"),
                })
                seen_sentences.add(sentence)
                break  # one risk per sentence to avoid duplicates

    # Sort by risk level: HIGH > MEDIUM > LOW
    level_order = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
    risks.sort(key=lambda r: level_order.get(r["risk_level"], 3))
    return risks
