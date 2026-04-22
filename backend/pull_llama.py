import httpx
import json
import sys

print("Triggering LLaMA 3.2 1B download via REST API...")
url = "http://localhost:11434/api/pull"
payload = {"name": "llama3.2:1b"}

try:
    with httpx.stream("POST", url, json=payload, timeout=None) as r:
        for line in r.iter_lines():
            if line:
                data = json.loads(line)
                status = data.get("status", "")
                completed = data.get("completed", 0)
                total = data.get("total", 0)
                
                if total > 0:
                    percent = (completed / total) * 100
                    print(f"\r{status} - {percent:.1f}%", end="", flush=True)
                else:
                    print(f"\r{status}", end="", flush=True)
                
                if data.get("status") == "success":
                    print("\n\nSuccessfully downloaded llama3!")
                    break
except Exception as e:
    print(f"\nError: {e}")
