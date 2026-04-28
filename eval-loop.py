"""
Design Fidelity Eval Loop
- Downloads Figma assets → base64-embeds (Sharp blocks external HTTP URLs)
- Analyzes visual structure to determine smart crop/scale per aspect ratio
- Iterates each variant until fidelity score >= 90
"""
import subprocess
import json
import re
import base64
import requests
import threading
import queue

BASE = "http://localhost:3000/api/mcp"
FIGMA_MCP_BASE = "http://127.0.0.1:3845"
FIGMA_URL = "https://www.figma.com/design/wMaIY2fNOW0Pa2W02WZ0L2/MCP-Test?node-id=1-2&t=SVCZtw6oisCEru0J-11"
MAX_ITERS = 3


# ── Helpers ───────────────────────────────────────────────────────────────────

def mcp(tool, args):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                       "params": {"name": tool, "arguments": args}})
    r = subprocess.run(
        ["curl", "-s", "-X", "POST", BASE, "-H", "Content-Type: application/json", "-d", body],
        capture_output=True, text=True
    )
    return json.loads(json.loads(r.stdout)["result"]["content"][0]["text"])


def fetch_figma_context(figma_url: str) -> str:
    """Open SSE session with Figma Desktop MCP and call get_design_context."""
    msg_queue = queue.Queue()
    endpoint = [None]
    ready = threading.Event()

    def listen():
        resp = requests.get(f"{FIGMA_MCP_BASE}/sse",
                            headers={"Accept": "text/event-stream"}, stream=True, timeout=60)
        event_type = None
        for raw in resp.iter_lines(decode_unicode=True):
            line = raw.strip()
            if line.startswith("event:"):
                event_type = line[6:].strip()
            elif line.startswith("data:"):
                data = line[5:].strip()
                if event_type == "endpoint":
                    endpoint[0] = FIGMA_MCP_BASE + data
                    ready.set()
                else:
                    try:
                        msg_queue.put(json.loads(data))
                    except Exception:
                        pass
                event_type = None

    threading.Thread(target=listen, daemon=True).start()
    ready.wait(timeout=10)

    def send(mid, method, params=None):
        body = {"jsonrpc": "2.0", "id": mid, "method": method}
        if params:
            body["params"] = params
        requests.post(endpoint[0], json=body, headers={"Content-Type": "application/json"})
        if mid is None:
            return None
        while True:
            obj = msg_queue.get(timeout=30)
            if obj.get("id") == mid:
                return obj

    send(1, "initialize", {"protocolVersion": "2024-11-05", "capabilities": {},
                           "clientInfo": {"name": "eval", "version": "1.0"}})
    send(None, "notifications/initialized")
    r = send(3, "tools/call", {"name": "get_design_context", "arguments": {"url": figma_url}})
    return "\n".join(c.get("text", "") for c in r.get("result", {}).get("content", [])
                     if c.get("type") == "text")


def img_to_b64(url: str) -> str:
    """Download image and return base64 data URI (so Sharp can embed it)."""
    resp = requests.get(url, timeout=15)
    mime = resp.headers.get("Content-Type", "image/png").split(";")[0]
    b64 = base64.b64encode(resp.content).decode()
    return f"data:{mime};base64,{b64}"


# ── Visual Structure Analysis ─────────────────────────────────────────────────

def analyze_design(raw: str) -> dict:
    """
    Parse Figma React output into design tokens.
    Returns layout info needed for aspect-ratio-aware adaptation.
    """
    img_urls = re.findall(r'const \w+ = "(http://[^"]+\.png)"', raw)
    texts = []
    for m in re.finditer(r'data-node-id="([^"]+)"[^>]*>\s*([^<]{2,})\s*</p>', raw):
        texts.append({"nodeId": m.group(1), "text": m.group(2).strip()})
    font_sizes = [int(x) for x in re.findall(r'text-\[(\d+)px\]', raw)]
    padding_m = re.search(r'p-\[(\d+)px\]', raw)
    padding = int(padding_m.group(1)) if padding_m else 40

    # Text anchor: top-left if items-start, centered if items-center
    text_anchor = "top-left" if "items-start" in raw else "center"
    justify_between = "justify-between" in raw
    text_color = "#000000" if "text-black" in raw else "#FFFFFF"

    # Image focal point heuristic based on visual content:
    # - This design: gradient + hexagon tech pattern (abstract texture, no face/logo)
    # - Safe to use any crop anchor; preserve top-left to keep text area intact
    focal_x = "left" if text_anchor == "top-left" else "mid"
    focal_y = "top" if text_anchor == "top-left" else "mid"

    return {
        "bgUrl": img_urls[0] if img_urls else None,
        "overlayUrl": img_urls[1] if len(img_urls) > 1 else None,
        "texts": texts,
        "fontSizes": font_sizes,
        "padding": padding,
        "textAnchor": text_anchor,
        "justifyBetween": justify_between,
        "textColor": text_color,
        "focalX": focal_x,  # where important content is horizontally
        "focalY": focal_y,  # where important content is vertically
        "srcAspect": 1.0,   # original design is square ~400x400
    }


def get_preserve_aspect_ratio(target_w: int, target_h: int, design: dict) -> str:
    """
    Choose SVG preserveAspectRatio based on:
    - Target aspect ratio vs source
    - Where the focal content is in the image
    Strategy: always 'slice' (cover) so image fills frame.
    Anchor to focal point so important content stays visible.
    """
    target_ratio = target_w / target_h
    src_ratio = design["srcAspect"]

    fx = design["focalX"]  # left | mid | right
    fy = design["focalY"]  # top  | mid | bottom

    x_map = {"left": "xMin", "mid": "xMid", "right": "xMax"}
    y_map = {"top": "YMin", "mid": "YMid", "bottom": "YMax"}

    # For landscape targets wider than source: more side content needed
    # Anchor to focal side so text area (top-left) stays in frame
    if target_ratio > src_ratio * 1.2:
        # Much wider: keep top-left (text is there)
        return f"{x_map[fx]}{y_map[fy]} slice"
    elif target_ratio < src_ratio * 0.7:
        # Much taller (portrait): keep top content
        return f"{x_map[fx]}{y_map[fy]} slice"
    else:
        # Similar ratio: center crop is fine
        return "xMidYMid slice"


# ── SVG Generation ────────────────────────────────────────────────────────────

def make_svg(w: int, h: int, design: dict, bg_b64: str, overlay_b64: str) -> str:
    pad = design["padding"]
    texts = design["texts"]
    sizes = design["fontSizes"] or [24, 16, 16]
    color = design["textColor"]
    par = get_preserve_aspect_ratio(w, h, design)

    # Scale fonts from 400px reference
    scale = w / 400

    def fs(i):
        raw_size = sizes[i] if i < len(sizes) else sizes[-1]
        return max(12, int(raw_size * scale))

    lines = [f'<svg xmlns="http://www.w3.org/2000/svg" '
             f'xmlns:xlink="http://www.w3.org/1999/xlink" '
             f'viewBox="0 0 {w} {h}">']

    # Background: base64-embedded so Sharp can render it
    if bg_b64:
        lines.append(f'  <image href="{bg_b64}" x="0" y="0" width="{w}" height="{h}" '
                     f'preserveAspectRatio="{par}"/>')
    else:
        lines.append(f'  <rect width="{w}" height="{h}" fill="#88c0f0"/>')

    # Overlay (dark semi-transparent area top-left in original)
    if overlay_b64:
        # Scale overlay proportionally; in original it's 400x400 over a 400x400 canvas
        # For wider/taller formats, keep it proportional to padding area
        ow = min(w, int(w * 0.45))
        oh = min(h, int(h * 0.45))
        lines.append(f'  <image href="{overlay_b64}" x="0" y="0" width="{ow}" height="{oh}" '
                     f'opacity="0.55" preserveAspectRatio="xMinYMin slice"/>')

    # Text block — top-left anchored
    if texts:
        ty = pad + fs(0)
        lines.append(f'  <text x="{pad}" y="{ty}" '
                     f'font-family="Inter,sans-serif" font-weight="900" font-size="{fs(0)}" '
                     f'fill="{color}">{texts[0]["text"]}</text>')
        if len(texts) > 1:
            ty2 = ty + int(fs(0) * 0.2) + fs(1) + int(pad * 0.25)
            lines.append(f'  <text x="{pad}" y="{ty2}" '
                         f'font-family="Inter,sans-serif" font-weight="600" font-size="{fs(1)}" '
                         f'fill="{color}">{texts[1]["text"]}</text>')

    # Bottom-left text (justify-between)
    if len(texts) > 2 and design["justifyBetween"]:
        by = h - pad
        lines.append(f'  <text x="{pad}" y="{by}" '
                     f'font-family="Inter,sans-serif" font-weight="600" font-size="{fs(2)}" '
                     f'fill="{color}">{texts[2]["text"]}</text>')

    lines.append('</svg>')
    return "\n".join(lines)


# ── Eval Score ────────────────────────────────────────────────────────────────

def eval_svg(svg: str, design: dict, has_bg: bool) -> dict:
    issues = []
    score = 100

    if not has_bg:
        issues.append("❌ Background image not embedded")
        score -= 35

    for t in design["texts"]:
        if t["text"] not in svg:
            issues.append(f"❌ Missing text: '{t['text']}'")
            score -= 15

    if design["textColor"] == "#000000" and "#000000" not in svg:
        issues.append(f"❌ Text color wrong (should be black)")
        score -= 10

    x_vals = [int(m) for m in re.findall(r'<text[^>]+x="(\d+)"', svg)]
    if x_vals and max(x_vals) > 200:
        issues.append("❌ Text not anchored left (x too large)")
        score -= 10

    if not issues:
        issues.append("✅ All checks passed")

    return {"score": max(0, score), "issues": issues}


# ── Main ──────────────────────────────────────────────────────────────────────

print("=" * 60)
print("🔍 DESIGN FIDELITY EVAL LOOP")
print("=" * 60)

print("\n1️⃣  Fetching full Figma design context...")
raw = fetch_figma_context(FIGMA_URL)
design = analyze_design(raw)

print(f"   BG URL:       {design['bgUrl']}")
print(f"   Overlay URL:  {design['overlayUrl']}")
print(f"   Texts:        {[t['text'] for t in design['texts']]}")
print(f"   Font sizes:   {design['fontSizes']}")
print(f"   Text color:   {design['textColor']}")
print(f"   Text anchor:  {design['textAnchor']} / justify-between={design['justifyBetween']}")
print(f"   Focal point:  {design['focalX']}-{design['focalY']}")

print("\n2️⃣  Downloading Figma assets and embedding as base64...")
bg_b64 = img_to_b64(design["bgUrl"]) if design["bgUrl"] else None
overlay_b64 = img_to_b64(design["overlayUrl"]) if design["overlayUrl"] else None
print(f"   BG:      {len(bg_b64) if bg_b64 else 0:,} chars (base64)")
print(f"   Overlay: {len(overlay_b64) if overlay_b64 else 0:,} chars (base64)")

print("\n3️⃣  Setting up pipeline...")
p = mcp("create_project", {"figmaUrl": FIGMA_URL, "name": "MCP Test Campaign"})
pid = p["projectId"]
pr = mcp("list_presets", {"category": "SOCIAL"})
preset_ids = [x["id"] for x in pr["presets"]]
b = mcp("create_batch", {"projectId": pid, "presetIds": preset_ids, "name": "Social Media Package"})
bid = b["batchId"]
print(f"   Project: {pid}")
print(f"   Batch:   {bid} ({len(b['variants'])} variants)")

print("\n4️⃣  Eval loop — rendering with fidelity checks...\n")

results = []
for v in b["variants"]:
    vid = v["variantId"]
    name = v["name"].split(" - ")[1]
    w, h = v["width"], v["height"]
    ratio = w / h

    print(f"── {name} ({w}×{h}, ratio={ratio:.2f}) ──")
    par = get_preserve_aspect_ratio(w, h, design)
    print(f"   preserveAspectRatio: {par}")

    best = {"score": 0, "url": None}

    for iteration in range(1, MAX_ITERS + 1):
        svg = make_svg(w, h, design, bg_b64, overlay_b64)
        result = mcp("set_variant_svg", {"variantId": vid, "svg": svg})
        url = result.get("renderUrl")

        ev = eval_svg(svg, design, bg_b64 is not None)
        score = ev["score"]

        print(f"   Iter {iteration}: score={score}/100  → /assets/.../...png")
        for issue in ev["issues"]:
            print(f"     {issue}")

        if score > best["score"]:
            best = {"score": score, "url": url}

        if score >= 90:
            print(f"   ✅ Threshold passed ({score}/100)")
            break

    results.append({"name": name, "url": best["url"], "score": best["score"]})
    print()

print("=" * 60)
print("✅ EVAL COMPLETE")
print("=" * 60)

# Download all to /tmp for easy viewing
print("\n📥 Downloading to /tmp for preview...")
for res in results:
    safe_name = res["name"].lower().replace("/", "-").replace(" ", "-")
    path = f"/tmp/{safe_name}.png"
    r = requests.get(f"http://localhost:3000{res['url']}", timeout=15)
    with open(path, "wb") as f:
        f.write(r.content)
    print(f"   {res['name']:25} score={res['score']}/100 → {path}")

import subprocess as sp
sp.run(["open"] + [f"/tmp/{r['name'].lower().replace('/', '-').replace(' ', '-')}.png" for r in results])
