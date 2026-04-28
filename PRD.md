# DesignToMarketing — Product Requirements Document

> **Version:** 2.0 (MCP-first rewrite)
> **Date:** April 2026
> **Status:** Active

---

## 1. Problem Statement

A designer has a Figma source design. A marketing colleague needs that design adapted into multiple output formats (social posts, digital banners, print) without Figma access, without a design tool, and without back-and-forth over files. The entire pipeline should run inside the AI chat client they already use (Claude Desktop, Windsurf, Cursor).

---

## 2. Core Philosophy

**The AI chat is the product.** The pipeline is driven entirely through MCP tools in Claude. There is no separate app to learn, no login flow, no dashboard to manage. The user describes what they want in natural language — Claude calls the tools, generates the outputs, and returns the images directly in the conversation.

The web layer exists only to serve assets that need to be viewed in a browser (rendered output URLs, share links for manual forwarding). It is not an editing surface.

---

## 3. Users

| User | Tool | What They Do |
|---|---|---|
| **Designer / Marketing Manager** | Claude Desktop, Windsurf, or Cursor with MCP connected | Drives the full pipeline via chat |
| **Stakeholder / Teammate** | Browser (no account) | Receives a share link, views final outputs |

**No auth, no accounts.** Share links are the access mechanism for stakeholders. The MCP user is implicitly trusted.

---

## 4. Deployment Model

The app runs as a **Next.js app on Vercel** with:

- **`/api/mcp`** — HTTP + SSE MCP endpoint (replaces the local stdio server)
- **`/api/*`** — REST endpoints called by MCP tools internally
- **`/share/[token]`** — Public share page for final outputs (no login)
- **Vercel Postgres** (or PlanetScale / Turso) — shared database so multiple teammates can use the same MCP endpoint
- **Vercel Blob** — image/asset storage

Any teammate adds this to their Claude Desktop / Windsurf / Cursor MCP config:

```json
{
  "mcpServers": {
    "design-to-marketing": {
      "url": "https://your-app.vercel.app/api/mcp"
    }
  }
}
```

That's it. No install. No local process. Shared state across the team.

---

## 5. The Pipeline (MCP Tool Flow)

The pipeline is a linear conversation. Claude walks the user through each step.

```
create_project
    └── import_figma_design
            └── get_design_context
                    └── confirm_segments
                            └── list_presets
                                    └── create_batch
                                            └── generate_variants   ← Claude generates SVGs here
                                                    └── preview_variants  ← images returned in chat
                                                            └── mark_final
                                                                    └── complete_project
                                                                            └── get_download_summary
```

### Step-by-Step

| Step | Tool | What Happens |
|---|---|---|
| 1 | `create_project` | User pastes Figma URL. Project created, named from frame. |
| 2 | `import_figma_design` | Figma REST API fetches colors, fonts, text nodes, SVG. Stored in DB. |
| 3 | `get_design_context` | Returns extracted content for Claude to review. |
| 4 | `confirm_segments` | Claude summarizes the design segments (headline, body, logo, image, etc.) and user confirms mapping. |
| 5 | `list_presets` | Returns available output sizes (social, digital, print). |
| 6 | `create_batch` | User picks preset IDs. Batch + Variant records created. |
| 7 | *(Claude generates SVGs)* | Using design context + layout rules, Claude writes SVG for each variant. |
| 8 | `set_variant_svg` | Each SVG stored against its Variant. |
| 9 | `preview_variants` | Server renders SVGs → PNGs. Returns image URLs for inline display in chat. |
| 10 | `mark_final` | User picks a variant version as final. |
| 11 | `complete_project` | Project marked complete. Final renders confirmed. |
| 12 | `get_download_summary` | Returns direct download URLs + optional share link for forwarding. |

---

## 6. SVG Generation (The Core Intelligence)

Claude is the layout engine. After `confirm_segments`, Claude has:
- Source design content (text, colors, fonts, logo, image references)
- Target dimensions (from selected presets)
- Layout rules (below)

Claude generates a valid, self-contained SVG for each variant that:
- Uses the correct canvas dimensions (e.g. 1080×1080, 1200×628, 728×90)
- Reflows content appropriately for the aspect ratio
- Embeds or references brand fonts
- References uploaded image assets by URL
- Is production-quality (not a placeholder)

### Layout Rules Claude Follows

| Ratio Family | Examples | Layout Approach |
|---|---|---|
| **Square (~1:1)** | Instagram Post, Facebook Post | Centered layout, hero image top/center, text below |
| **Landscape (~16:9, ~2:1)** | Twitter, LinkedIn, Facebook OG | Image left/right, text takes 40–50% width |
| **Ultra-wide (~8:1+)** | Leaderboard, Billboard | Logo + headline only, minimal content, large type |
| **Portrait (~9:16)** | Stories, Skyscraper | Stacked vertical layout, full-bleed image behind text |
| **Print (any ratio)** | Posters, Banners | High-content, structured, bleed-aware |

---

## 7. Data Model

```
Team
  └── Project (from Figma URL)
        └── ExportBatch
              ├── ContentRecord (canonical: headline, body, logo, image refs)
              └── Variant[]
                    ├── ExportPreset ref (dimensions, unit, DPI)
                    ├── generatedSvg   (Claude-authored SVG)
                    ├── renderUrl      (server-rendered PNG/JPG)
                    ├── finalVersionId
                    └── Version[]
                          ├── svgSnapshot
                          ├── contentSnapshot
                          └── editorName / editorEmail
```

**Key simplifications vs. old model:**
- No per-field content linking/unlinking (removed)
- No dot voting (removed)
- No canvas web editor (removed)
- No auth / magic links (removed)
- No Figma plugin (removed — Figma REST API only)

---

## 8. Output Formats

Final outputs generated on `complete_project`:

| Format | Variants |
|---|---|
| **PNG** | @1x, @2x, @3x |
| **JPG** | @1x, @2x, @3x |
| **SVG** | Source SVG (vector) |
| **PDF** | Print variants only |

Delivered as:
1. Direct URLs returned in chat (viewable/downloadable immediately)
2. Optional `/share/[token]` page with all final outputs (for manual forwarding to team)

---

## 9. Output Presets

### Built-in Presets

| Category | Name | Width | Height | Unit |
|---|---|---|---|---|
| Social | Instagram Post | 1080 | 1080 | px |
| Social | Instagram Story | 1080 | 1920 | px |
| Social | Facebook Post | 1200 | 630 | px |
| Social | X / Twitter Post | 1600 | 900 | px |
| Social | LinkedIn Post | 1200 | 627 | px |
| Digital | Leaderboard | 728 | 90 | px |
| Digital | Medium Rectangle | 300 | 250 | px |
| Digital | Billboard | 970 | 250 | px |
| Digital | Skyscraper | 160 | 600 | px |
| Print | Poster A3 | 297 | 420 | mm |
| Print | Poster A2 | 420 | 594 | mm |
| Print | Business Card | 3.5 | 2 | in |

---

## 10. MCP Tool Specifications

### `create_project`
```
Input:  figmaUrl (string), name? (string)
Output: { projectId, name, figmaUrl }
```

### `import_figma_design`
```
Input:  projectId (string)
Output: { status, colors, fonts, textNodes[], svgUrl }
```

### `get_design_context`
```
Input:  projectId (string)
Output: { contentSegments, colors, fonts, assetUrls, analysisNotes }
```

### `confirm_segments`
```
Input:  projectId (string), segments (object: { headline, body, subhead?, logo?, primaryImage? })
Output: { confirmed: true, segmentSummary }
```

### `list_presets`
```
Input:  category? ("Social" | "Digital" | "Print")
Output: { presets: [{ id, name, width, height, unit, dpi }] }
```

### `create_batch`
```
Input:  projectId (string), presetIds (string[]), name? (string)
Output: { batchId, variants: [{ variantId, name, width, height }] }
```

### `set_variant_svg`
```
Input:  variantId (string), svg (string)
Output: { variantId, renderUrl }
```

### `preview_variants`
```
Input:  batchId (string)
Output: { variants: [{ variantId, name, renderUrl, width, height }] }
  → renderUrls are direct image URLs that display inline in Claude chat
```

### `save_version`
```
Input:  variantId (string), svg (string), editorName? (string), note? (string)
Output: { versionId, variantId, createdAt }
```

### `mark_final`
```
Input:  variantId (string), versionId (string)
Output: { variantId, finalVersionId }
```

### `complete_project`
```
Input:  projectId (string)
Output: { status: "complete", finalRenderUrls: { variantId → { png1x, png2x, png3x, jpg1x, jpg2x, svg } } }
```

### `get_download_summary`
```
Input:  projectId (string)
Output: { shareUrl, variants: [{ name, downloads: { png1x, png2x, svg, pdf? } }] }
```

---

## 11. Web Layer (Minimal)

The web layer is **not an editor**. It exists for:

1. **`/share/[token]`** — Static-style page showing all final outputs for a project. No edit controls. Designed for forwarding to stakeholders via link. Shows variant thumbnails + download buttons.

2. **Asset serving** — `/public/uploads/` or Vercel Blob for rendered PNGs/SVGs referenced in MCP responses.

3. **MCP endpoint** — `/api/mcp` (HTTP + SSE transport).

---

## 12. Technical Stack

| Layer | Technology |
|---|---|
| Framework | Next.js (App Router) |
| Database | Vercel Postgres (prod) / SQLite (local dev) |
| ORM | Prisma |
| Asset Storage | Vercel Blob (prod) / local `public/uploads` (dev) |
| SVG → Raster | Sharp (Node.js) |
| MCP Transport | HTTP + SSE via `@modelcontextprotocol/sdk` |
| UI | React, TailwindCSS, shadcn/ui |
| Figma Access | Figma REST API (access token per user) |
| Deployment | Vercel |

---

## 13. Implementation Phases

### Phase 1 — Remote MCP (Foundation)
- Migrate MCP transport from stdio → HTTP/SSE (`/api/mcp`)
- Migrate DB from SQLite → Vercel Postgres
- Migrate file storage → Vercel Blob
- Deploy to Vercel — teammate can connect via URL

**Done when:** Two people can run MCP tools against the same project from different machines.

### Phase 2 — Core Pipeline
- Implement all 12 MCP tools end-to-end
- SVG → PNG render pipeline via Sharp
- `preview_variants` returns inline-displayable image URLs
- `complete_project` triggers multi-resolution export

**Done when:** Full pipeline runs in a single Claude conversation: Figma URL → generated variants → final downloads.

### Phase 3 — Share Page
- `/share/[token]` — public viewer page
- Thumbnails + download buttons per variant
- `get_download_summary` returns share URL

**Done when:** User can paste a link into Slack and the recipient can view + download finals without a login.

### Phase 4 — Iteration & Tuning
- `save_version` for tracking SVG iterations
- Versioned history per variant (visible in web layer)
- Claude can compare versions and suggest improvements

---

## 14. Out of Scope (for now)

- Auth / user accounts / team management
- Web-based SVG editor
- Dot voting / approval workflows
- Figma plugin (plugin-based extraction)
- Content linking/unlinking across variants
- CMYK / print-professional PDF pipeline
- Real-time collaboration / concurrent editing
