# MCP Interaction Flow — LLM Orchestration Guide

> **How Claude should orchestrate the DesignToMarketing MCP tools**

---

## Trigger Phrase Detection

When user says any variation of:
- "turn this design into marketing assets"
- "create marketing materials from this Figma"
- "generate social posts from this design"
- "adapt this design for different formats"
- "make marketing variants of this"

**→ Activate the Full Pipeline Flow below**

---

## Phase 1: Project Creation

**Claude Action:** Ask for Figma URL

```
Claude: "I can help you turn your Figma design into marketing assets. 
Please paste the Figma URL (file or design link)."
```

**User provides:** `https://www.figma.com/file/ABC123/...`

**Claude calls:** `create_project`
- Input: `{ figmaUrl: "...", name: "optional name" }`
- Output: `{ projectId, name, status, message }`

**Claude calls:** `import_figma_design` (immediately after)
- Input: `{ projectId }`
- Output: Design data (colors, fonts, textNodes)

---

## Phase 2: Content Segments (Auto-Extracted)

**Claude analyzes:** The imported textNodes, suggests segments

```
Claude: "From your design, I found these content elements:
- Headline: 'Summer Sale'
- Body: 'Get 50% off...'
- CTA: 'Shop Now'

Does this look right? You can edit any segment."
```

**Claude calls:** `confirm_segments`
- Input: `{ projectId, segments: { headline, body, subhead, logo, primaryImage } }`
- Output: Confirmation

---

## Phase 3: Use Case & Aspect Ratio Discovery

**Claude asks:** (if not provided)

```
Claude: "What use cases do you need?

Common options:
1. **Social Media Package** → Instagram Post (1:1), Instagram Story (9:16), 
   Twitter/X (16:9), LinkedIn (1.91:1)
   
2. **Digital Ads Package** → Web Hero (widescreen), Email Header (600x200),
   Display Ads (300x250, 728x90)
   
3. **Print Package** → Business Card (3.5x2), Flyer (8.5x11), Poster (A3)
   
4. **Custom** → You specify exact dimensions

Or tell me: 'social', 'ads', 'print', or specific like 'Instagram post and flyer'"
```

**Claude calls:** `list_presets` (optional, to show available)
- Input: `{ category: "SOCIAL" | "DIGITAL" | "PRINT" | null }`
- Output: Array of presets with id, name, width, height, ratio

**User selects:** "social package" or specific presets

---

## Phase 4: Batch Creation

**Claude calls:** `create_batch`
- Input: `{ projectId, presetIds: ["preset-1", "preset-2", ...], name? }`
- Output: `{ batchId, variants: [...] }`

**Claude:** "Created 4 variants: Instagram Post (1:1), Instagram Story (9:16), 
Twitter/X (16:9), LinkedIn (1.91:1). Generating SVGs now..."

---

## Phase 5: SVG Generation (LLM Generates Content)

**Claude generates:** SVG for each variant using:
- Design context (colors, fonts from import)
- Content segments (headline, body, etc.)
- Layout rules (auto-fit text, maintain hierarchy)

**For each variant, Claude calls:** `set_variant_svg`
- Input: `{ variantId, svg: "<svg>...generated...</svg>" }`
- Output: `{ renderUrl, width, height }`

---

## Phase 6: Preview & Iteration

**Claude calls:** `preview_variants`
- Input: `{ batchId }`
- Output: Array of variants with `renderUrl` (PNG images)

**Claude displays:** Images inline in chat

```
Claude: "Here are your marketing assets! [images display inline]

Do you want to:
1. **Iterate** — I can adjust text, colors, layout
2. **Save versions** — Create variations of specific sizes  
3. **Mark final** — Select which to export
4. **Complete** — Generate all final formats (PNG, JPG, SVG)"
```

---

## Phase 7: Versioning (Optional)

If user wants iterations on a specific variant:

**Claude generates:** New SVG with changes

**Claude calls:** `save_version`
- Input: `{ variantId, svg, editorName?, note? }`
- Output: `{ versionId, renderUrl }`

---

## Phase 8: Final Selection

**Claude:** "Which variants are final? I can mark them for export."

**User:** "All look good" or "Just the Instagram ones"

**For each final variant, Claude calls:** `mark_final`
- Input: `{ variantId, versionId }`
- Output: Confirmation

---

## Phase 9: Complete & Download

**Claude calls:** `complete_project`
- Input: `{ projectId }`
- Output: `{ finalRenderUrls }` with PNG 1x/2x/3x, JPG, SVG, PDF

**Claude calls:** `get_download_summary`
- Input: `{ projectId }`
- Output: All download URLs organized by variant

**Claude displays:** 
```
✅ All assets ready!

**Instagram Post (1080x1080)**
- PNG 1x: [link]
- PNG 2x: [link]  
- JPG: [link]
- SVG: [link]

**Instagram Story (1080x1920)**
- PNG 1x: [link]
...

Files saved locally in: public/assets/
```

---

## Quick Reference: Tool Call Sequence

```
1. create_project → 2. import_figma_design → 3. confirm_segments
→ 4. list_presets (optional) → 5. create_batch
→ 6. set_variant_svg (for each) → 7. preview_variants
→ 8. [iteration loop: save_version] 
→ 9. mark_final (for each) → 10. complete_project → 11. get_download_summary
```

---

## Error Handling

| Issue | Claude Response |
|-------|-----------------|
| Invalid Figma URL | "That doesn't look like a Figma URL. Please paste from figma.com/file/ or figma.com/design/" |
| No text found in design | "I didn't find editable text in this design. It may be flattened images." |
| SVG generation fails | "Let me try a different layout approach..." |
| Server not running | "Please run `npm run dev` in the project folder first." |

---

## MCP Endpoint

```
URL: http://localhost:3001/api/mcp
Method: POST
Content-Type: application/json

Body (JSON-RPC 2.0):
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "create_project",
    "arguments": { ... }
  }
}
```
