import requests
import json
import threading
import queue

FIGMA_MCP_BASE = "http://127.0.0.1:3845"
FIGMA_URL = "https://www.figma.com/design/bUIbwtPngk1cEcK7WSC6E5/Working-File---Cognition?node-id=41-2&t=ut4h5iO3TaHPIJ1r-11"

msg_queue = queue.Queue()
endpoint_url = None
endpoint_ready = threading.Event()

def sse_listener():
    global endpoint_url
    resp = requests.get(
        f"{FIGMA_MCP_BASE}/sse",
        headers={"Accept": "text/event-stream"},
        stream=True,
        timeout=60
    )
    event_type = None
    for raw in resp.iter_lines(decode_unicode=True):
        line = raw.strip()
        if line.startswith("event:"):
            event_type = line[6:].strip()
        elif line.startswith("data:"):
            data = line[5:].strip()
            if event_type == "endpoint":
                # e.g. /message?sessionId=xxx
                endpoint_url = FIGMA_MCP_BASE + data
                endpoint_ready.set()
            else:
                try:
                    obj = json.loads(data)
                    msg_queue.put(obj)
                except Exception:
                    pass
            event_type = None

# Start SSE listener
t = threading.Thread(target=sse_listener, daemon=True)
t.start()

print("🔌 Connecting to Figma Desktop MCP via SSE...")
endpoint_ready.wait(timeout=10)

if not endpoint_url:
    print("❌ Could not get endpoint URL from SSE stream")
    exit(1)

print(f"✅ Got endpoint: {endpoint_url}")

def send(msg_id, method, params=None):
    body = {"jsonrpc": "2.0", "id": msg_id, "method": method}
    if params:
        body["params"] = params
    requests.post(endpoint_url, json=body, headers={"Content-Type": "application/json"})
    if msg_id is None:
        return None
    # Wait for response on SSE stream
    try:
        while True:
            obj = msg_queue.get(timeout=30)
            if obj.get("id") == msg_id:
                return obj
    except queue.Empty:
        return {"error": "timeout"}

# 1. Initialize
print("\n1️⃣  Initializing...")
r1 = send(1, "initialize", {
    "protocolVersion": "2024-11-05",
    "capabilities": {},
    "clientInfo": {"name": "cascade", "version": "1.0.0"}
})
print(f"   Server: {r1.get('result', {}).get('serverInfo', {})}")

# 2. Initialized notification (no id, no response expected)
send(None, "notifications/initialized")

# 3. get_design_context
print("\n2️⃣  Calling get_design_context...")
r3 = send(3, "tools/call", {
    "name": "get_design_context",
    "arguments": {"url": FIGMA_URL}
})

if not r3 or "error" in r3:
    print(f"❌ Error: {r3}")
else:
    content = r3.get("result", {}).get("content", [])
    full_text = ""
    for item in content:
        if item.get("type") == "text":
            full_text += item["text"] + "\n"
        elif item.get("type") == "image":
            print(f"\n🖼  Image received ({item.get('mimeType')}) - {len(item.get('data',''))} chars")
    open("/tmp/cognition-context.txt", "w").write(full_text)
    print(f"\n✅ Context saved: {len(full_text)} chars → /tmp/cognition-context.txt")
    print(full_text[:4000])

# 4. get_screenshot
print("\n3️⃣  Getting screenshot...")
r4 = send(4, "tools/call", {"name": "get_screenshot", "arguments": {"url": FIGMA_URL}})
if r4 and "result" in r4:
    import base64
    for item in r4["result"].get("content", []):
        if item.get("type") == "image":
            data = base64.b64decode(item["data"])
            open("/tmp/cognition-screenshot.png", "wb").write(data)
            print(f"   Screenshot saved: {len(data)//1024}KB → /tmp/cognition-screenshot.png")
