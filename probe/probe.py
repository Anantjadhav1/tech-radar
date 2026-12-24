import json, os
from concurrent.futures import ThreadPoolExecutor
import httpx
base = "https://generativelanguage.googleapis.com/v1beta"
key = os.environ.get("GEMINI_API_KEY", "")
print("key present:", bool(key), "length:", len(key), "has spaces:", key != key.strip())
c = httpx.Client(timeout=60, headers={"x-goog-api-key": key.strip()})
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
for model in ("gemini-3.5-flash-lite", "gemini-3.8-flash"):
    for name, config in forms.items():
        r = ask(model, config)
        print("\n==", model, name, r.status_code, round(r.elapsed.total_seconds(), 1), "s")
        body = r.json()
        print(json.dumps(body if r.status_code != 200 else {"parts": body["candidates"][0]["content"]["parts"], "finish": body["candidates"][0].get("finishReason"), "usage": body["usageMetadata"]})[:900])
with ThreadPoolExecutor(20) as pool:
    rs = list(pool.map(lambda _: ask("gemini-3.5-flash-lite", forms["responseJsonSchema"]), range(20)))
print("\nburst", [r.status_code for r in rs])
for r in rs:
    if r.status_code == 429:
        print(json.dumps(r.json())[:1500]); break
