import json, os
from concurrent.futures import ThreadPoolExecutor
import httpx
base = "https://generativelanguage.googleapis.com/v1beta"
key = os.environ.get("GEMINI_API_KEY", "")
print("key present:", bool(key), "length:", len(key), "has spaces:", key != key.strip())
c = httpx.Client(timeout=100, headers={"x-goog-api-key": key.strip()})
r = c.get(f"{base}/models", params={"pageSize": 200})
print("models", r.status_code)
if r.status_code == 200:
    print([m["name"].removeprefix("models/") for m in r.json()["models"] if "flash" in m["name"]])
else:
    print(r.text[:600])
schema = {"type": "object", "properties": {"word": {"type": "string"}, "n": {"type": "integer"}}, "required": ["word", "n"]}
forms = {
    "responseFormat": {"responseFormat": {"text": {"mimeType": "application/json", "schema": schema}}},
    "responseJsonSchema": {"responseMimeType": "application/json", "responseJsonSchema": schema},
}
def ask(model, config):
    return c.post(f"{base}/models/{model}:generateContent", json={"contents": [{"role": "user", "parts": [{"text": "Give one word for the sky and its letter count."}]}], "generationConfig": config})

import time
form = forms["responseJsonSchema"]
def show(model):
    t = time.time()
    try:
        r = ask(model, form); body = r.json()
        if r.status_code == 200:
            return f"{model} 200 {time.time()-t:.1f}s {body['usageMetadata'].get('thoughtsTokenCount')} {body['candidates'][0]['content']['parts'][0].get('text')!r}"
        return f"{model} {r.status_code} {time.time()-t:.1f}s {json.dumps(body)[:1200]}"
    except Exception as e:
        return f"{model} {type(e).__name__} {time.time()-t:.1f}s"
with ThreadPoolExecutor(30) as pool:
    slow = [pool.submit(show, m) for m in ("gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash")]
    burst = list(pool.map(lambda _: show("gemini-3.5-flash-lite"), range(20)))
    print("burst", sum(" 200 " in b for b in burst), "ok")
    print(next((b for b in burst if " 200 " not in b), "no refusal"))
    for s in slow: print(s.result())
