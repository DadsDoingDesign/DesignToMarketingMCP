"""
Design Fidelity Eval Loop v2
- Loads Figma context from cache (updated when Figma MCP is live)
- Downloads actual Figma assets and base64-embeds them (Sharp can't load external HTTP)
- Adapts background preserveAspectRatio per target aspect ratio vs source
- Scores and iterates each variant until fidelity >= 90/100
"""
import subprocess
import json
import re
import base64
import io
import os
import requests
from PIL import Image

BASE = "http://localhost:3000/api/mcp"
CACHE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "figma-context-cache.json")
MAX_ITERS = 3


# ── Helpers ───────────────────────────────────────────────────────────────────

def mcp(tool, args):
    resp = requests.post(
        BASE,
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/call",
              "params": {"name": tool, "arguments": args}},
        timeout=60
    )
    return json.loads(resp.json()["result"]["content"][0]["text"])


def fetch_image(url: str) -> Image.Image:
    """Download and return PIL Image."""
    data = requests.get(url, timeout=15).content
    return Image.open(io.BytesIO(data)).convert("RGBA")


def cover_resize(img: Image.Image, w: int, h: int) -> Image.Image:
    """Resize image to cover (w,h): scale so smallest dim fills, crop center."""
    iw, ih = img.size
    scale = max(w / iw, h / ih)
    new_w = int(iw * scale)
    new_h = int(ih * scale)
    img = img.resize((new_w, new_h), Image.LANCZOS)
    left = (new_w - w) // 2
    top = (new_h - h) // 2
    return img.crop((left, top, left + w, top + h))


def composite_background(bg_img: Image.Image, overlay_img: Image.Image,
                          w: int, h: int, focal_x: str, focal_y: str) -> str:
    """
    Composite bg + overlay to exact (w,h), return base64 data URI.
    - bg: scale to cover, anchor to focal point
    - overlay: scale to cover full canvas, apply 0.55 opacity (matches Figma)
    """
    # Scale bg to cover with focal anchor
    iw, ih = bg_img.size
    scale = max(w / iw, h / ih)
    new_w, new_h = int(iw * scale), int(ih * scale)
    bg_scaled = bg_img.resize((new_w, new_h), Image.LANCZOS)

    x_offset = {"left": 0, "mid": (new_w - w) // 2, "right": new_w - w}.get(focal_x, (new_w - w) // 2)
    y_offset = {"top": 0, "mid": (new_h - h) // 2, "bottom": new_h - h}.get(focal_y, 0)
    bg_cropped = bg_scaled.crop((x_offset, y_offset, x_offset + w, y_offset + h))

    # Scale overlay to cover full canvas
    over_cover = cover_resize(overlay_img, w, h)

    # Apply 0.55 opacity to overlay
    r, g, b, a = over_cover.split()
    a = a.point(lambda x: int(x * 0.55))
    over_cover = Image.merge("RGBA", (r, g, b, a))

    # Composite: bg → overlay
    result = bg_cropped.copy()
    result.paste(over_cover, (0, 0), over_cover)

    # Encode to base64 PNG data URI
    buf = io.BytesIO()
    result.convert("RGB").save(buf, "PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode()
    return f"data:image/png;base64,{b64}"


def par_for_ratio(target_w: int, target_h: int, design: dict) -> str:
    """
    Choose SVG preserveAspectRatio to adapt background image to target format.

    Strategy:
    - Always use 'slice' (CSS cover) so image fills frame fully
    - Anchor to focal point so key content stays visible
    - For this design: text is top-left, so anchor xMin/YMin for portrait
    - For landscape (wider than src): spread horizontally, keep top
    - For portrait (taller than src): spread vertically, keep left side
    """
    src_ratio = design.get("srcAspect", 1.0)
    target_ratio = target_w / target_h

    focal_x = design.get("focalX", "left")   # left | mid | right
    focal_y = design.get("focalY", "top")     # top  | mid | bottom

    x_map = {"left": "xMin", "mid": "xMid", "right": "xMax"}
    y_map = {"top": "YMin",  "mid": "YMid",  "bottom": "YMax"}

    x_anchor = x_map.get(focal_x, "xMin")
    y_anchor = y_map.get(focal_y, "YMin")

    if target_ratio > src_ratio * 1.3:
        # Much wider than source (e.g. Twitter 16:9 vs square source)
        # Scale to fill width; crop vertically — keep top since text is there
        return f"{x_anchor}YMin slice"
    elif target_ratio < src_ratio * 0.8:
        # Much taller than source (e.g. Story 9:16 vs square source)
        # Scale to fill height; crop horizontally — keep left since text is there
        return f"xMin{y_anchor} slice"
    else:
        # Similar ratio: center crop works fine
        return f"{x_anchor}{y_anchor} slice"


# ── SVG Generation ────────────────────────────────────────────────────────────

def make_svg(w: int, h: int, design: dict, bg_b64: str, overlay_b64: str) -> str:
    """
    Generate a faithful SVG reproduction of the Figma design at target dimensions.
    - Background image fills frame with smart crop based on aspect ratio
    - Overlay scaled proportionally from original canvas size
    - Text scaled from 400px reference, anchored to original positions
    """
    pad = design["padding"]
    texts = design["texts"]
    sizes = design["fontSizes"] or [24, 16, 16]
    color = design["textColor"]
    par = par_for_ratio(w, h, design)

    # Scale factor from Figma's ~400px base canvas
    scale = w / 400

    def fs(idx):
        raw = sizes[idx] if idx < len(sizes) else sizes[-1]
        return max(12, int(raw * scale))

    def scaled_pad():
        return int(pad * scale)

    sp = scaled_pad()

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" '
        f'xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'viewBox="0 0 {w} {h}">'
    ]

    # Background — base64 embedded, smart crop anchor
    if bg_b64:
        lines.append(
            f'  <image href="{bg_b64}" x="0" y="0" width="{w}" height="{h}" '
            f'preserveAspectRatio="{par}"/>'
        )
    else:
        lines.append(f'  <rect width="{w}" height="{h}" fill="#b3d4f5"/>')

    # Overlay (dark semi-transparent top-left block from original)
    if overlay_b64:
        # In original: 400x400 overlay over 400x400 canvas = full width
        # Scale proportionally; for portrait keep it at left side
        ow = min(w, int(w * 0.5))
        oh = min(h, int(h * 0.35))
        lines.append(
            f'  <image href="{overlay_b64}" x="0" y="0" width="{ow}" height="{oh}" '
            f'opacity="0.55" preserveAspectRatio="xMinYMin slice"/>'
        )

    # Top text block (top-left anchored)
    if texts:
        ty = sp + fs(0)
        lines.append(
            f'  <text x="{sp}" y="{ty}" '
            f'font-family="Inter,sans-serif" font-weight="900" font-size="{fs(0)}" '
            f'fill="{color}">{texts[0]["text"]}</text>'
        )
        if len(texts) > 1:
            ty2 = ty + int(fs(1) * 1.5)
            lines.append(
                f'  <text x="{sp}" y="{ty2}" '
                f'font-family="Inter,sans-serif" font-weight="600" font-size="{fs(1)}" '
                f'fill="{color}">{texts[1]["text"]}</text>'
            )

    # Bottom-left text (justify-between puts it at bottom)
    if len(texts) > 2 and design.get("justifyBetween"):
        by = h - sp
        lines.append(
            f'  <text x="{sp}" y="{by}" '
            f'font-family="Inter,sans-serif" font-weight="600" font-size="{fs(2)}" '
            f'fill="{color}">{texts[2]["text"]}</text>'
        )

    lines.append('</svg>')
    return "\n".join(lines)


# ── Eval Score ────────────────────────────────────────────────────────────────

def eval_svg(svg: str, design: dict, has_bg: bool, target_w: int = 1080) -> dict:
    issues = []
    score = 100

    if not has_bg:
        issues.append("❌ Background image not embedded (will render solid color)")
        score -= 35

    for t in design["texts"]:
        if t["text"] not in svg:
            issues.append(f"❌ Missing text: '{t['text']}'")
            score -= 15

    if design["textColor"] == "#000000" and "#000000" not in svg:
        issues.append("❌ Text color should be black (#000000)")
        score -= 10

    x_vals = [int(m) for m in re.findall(r'<text[^>]+x="(\d+)"', svg)]
    if x_vals and min(x_vals) > target_w // 4:
        issues.append("❌ Text not anchored left")
        score -= 10

    if not issues:
        issues.append("✅ All checks passed")

    return {"score": max(0, score), "issues": issues}


# ── Main ──────────────────────────────────────────────────────────────────────

print("=" * 60)
print("🔍 DESIGN FIDELITY EVAL LOOP v2")
print("=" * 60)

print(f"\n1️⃣  Loading Figma context from cache: {CACHE_FILE}")
design = json.load(open(CACHE_FILE))
print(f"   BG:           {design['bgUrl']}")
print(f"   Texts:        {[t['text'] for t in design['texts']]}")
print(f"   Font sizes:   {design['fontSizes']}")
print(f"   Text color:   {design['textColor']}")
print(f"   Anchor:       {design['textAnchor']} / justify-between={design['justifyBetween']}")

print("\n2️⃣  Downloading Figma source images...")
bg_img = fetch_image(design["bgUrl"]) if design.get("bgUrl") else None
overlay_img = fetch_image(design["overlayUrl"]) if design.get("overlayUrl") else None
print(f"   BG:      {bg_img.size if bg_img else 'none'}")
print(f"   Overlay: {overlay_img.size if overlay_img else 'none'}")

print("\n3️⃣  Setting up pipeline...")
p = mcp("create_project", {
    "figmaUrl": design["figmaUrl"],
    "name": "MCP Test Campaign"
})
pid = p["projectId"]
pr = mcp("list_presets", {"category": "SOCIAL"})
preset_ids = [x["id"] for x in pr["presets"]]
b = mcp("create_batch", {
    "projectId": pid,
    "presetIds": preset_ids,
    "name": "Social Media Package"
})
bid = b["batchId"]
print(f"   Project:  {pid}")
print(f"   Batch:    {bid} ({len(b['variants'])} variants)")

print("\n4️⃣  Eval loop...\n")

results = []
for v in b["variants"]:
    vid = v["variantId"]
    name = v["name"].split(" - ")[1]
    w, h = v["width"], v["height"]

    print(f"── {name} ({w}×{h}, ratio={w/h:.2f}) ──")

    # Composite background at exact target size using Pillow
    bg_b64 = composite_background(
        bg_img, overlay_img, w, h,
        design.get("focalX", "left"), design.get("focalY", "top")
    ) if bg_img and overlay_img else None
    print(f"   Composited bg: {len(bg_b64) // 1024 if bg_b64 else 0} KB (base64)")

    best = {"score": 0, "url": None}

    for iteration in range(1, MAX_ITERS + 1):
        svg = make_svg(w, h, design, bg_b64, None)  # bg already composited; no separate overlay
        result = mcp("set_variant_svg", {"variantId": vid, "svg": svg})
        url = result.get("renderUrl")

        ev = eval_svg(svg, design, bg_b64 is not None, target_w=w)
        score = ev["score"]
        print(f"   Iter {iteration}: {score}/100")
        for issue in ev["issues"]:
            print(f"     {issue}")

        if score > best["score"]:
            best = {"score": score, "url": url}
        if score >= 90:
            print(f"   ✅ Passed ({score}/100)")
            break

    results.append({"name": name, "url": best["url"], "score": best["score"]})
    print()

print("=" * 60)
print("✅ EVAL COMPLETE — downloading results...")
print("=" * 60)

paths = []
for res in results:
    safe = res["name"].lower().replace("/", "-").replace(" ", "-")
    path = f"/tmp/{safe}.png"
    r = requests.get(f"http://localhost:3000{res['url']}", timeout=15)
    with open(path, "wb") as f:
        f.write(r.content)
    paths.append(path)
    print(f"  {res['name']:25} {res['score']}/100 → {path}")

subprocess.run(["open"] + paths)
