# Design to Marketing V2

Turns a Figma design into ready-to-export marketing assets (PNG, JPG, SVG, PDF) across every common social, digital, and print size. Controlled entirely through natural language via Claude Desktop, Windsurf, or Cursor using MCP.

---

## How It Works

You give it a Figma URL. It reads your design through the Figma Desktop app, lets an AI agent generate SVG layouts resized for every format you need, then exports finished files.

```
Figma URL → import design → confirm content → pick sizes → AI generates layouts → export files
```

**No database. No API keys. Runs fully in memory locally.**

---

## Prerequisites

Before starting, make sure you have:

- **Node.js 18+** installed
- **Figma Desktop app** installed and signed in (not the browser — the native app)
- **Figma for AI / MCP enabled** in Figma: `Menu → Preferences → Enable Figma for AI` → restart Figma
- **Claude Desktop, Windsurf, or Cursor** (any one of them) to act as the AI agent

Verify Figma MCP is running after enabling it:
```bash
curl -s http://127.0.0.1:3845/health
```
You should get a 200 response. If not, Figma MCP is not running — fully quit and reopen Figma.

---

## Setup (one time)

```bash
git clone https://github.com/DadsDoingDesign/DesignToMarketingMCP.git
cd DesignToMarketingMCP
npm install
cp .env.example .env
# Add FIGMA_ACCESS_TOKEN to .env (your own token)
npm run dev
```

The app runs at `http://localhost:3000` (or `3001` if 3000 is in use — check the terminal output).

**Get your Figma token:** figma.com → Account Settings → Personal Access Tokens → create one with **File content (read)** scope. Paste it into `.env` as `FIGMA_ACCESS_TOKEN="fig_..."`.

### Connect your AI tool

Add this to your **Claude Desktop / Windsurf / Cursor MCP config file**:

```json
{
  "mcpServers": {
    "design-to-marketing": {
      "url": "http://localhost:3000/api/mcp"
    }
  }
}
```

> If the server started on port 3001, use `http://localhost:3001/api/mcp` instead.

Then **restart your AI tool** so it loads the new MCP server.

**Where is the MCP config file?**
- **Claude Desktop** → `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windsurf** → Settings → MCP → Edit config
- **Cursor** → Settings → MCP → Edit config

---

## Using It (the workflow)

Once the server is running and your AI tool is connected, just talk to your AI agent. Tell it to run each step in order.

### Step 1 — Create a project
```
"Create a project called 'Summer Campaign' for this Figma URL: https://figma.com/design/..."
```

### Step 2 — Import the design
```
"Import the Figma design for project <id>"
```
This connects to Figma Desktop and reads your design. **Figma Desktop must be open.**

### Step 3 — Review the design content
```
"Show me the design context for project <id>"
```

### Step 4 — Confirm what the content segments are
```
"Confirm segments for project <id> — headline is 'Summer Sale', body is 'Up to 50% off'"
```

### Step 5 — See available export sizes
```
"List the export presets"
```

### Step 6 — Create a batch of export variants
```
"Create a batch for project <id> using Instagram Post, LinkedIn Post, and Facebook Post presets"
```

### Step 7 — Preview the generated layouts
```
"Preview the variants for project <id>"
```

### Step 8 — Mark the best version as final
```
"Mark variant <id> as final"
```

### Step 9 — Export everything
```
"Complete project <id>"
```
This generates PNG (1x, 2x, 3x), JPG, SVG, and PDF for every variant.

### Step 10 — Get download links
```
"Get the download summary for project <id>"
```

---

## Available Export Sizes

| Category | Format | Size |
|----------|--------|------|
| Social | Instagram Post | 1080 × 1080 px |
| Social | Instagram Story | 1080 × 1920 px |
| Social | Twitter/X Post | 1200 × 675 px |
| Social | LinkedIn Post | 1200 × 627 px |
| Social | Facebook Post | 1200 × 630 px |
| Digital | Email Header | 600 × 200 px |
| Digital | Web Hero | 1920 × 600 px |
| Digital | Display Ad – Medium Rectangle | 300 × 250 px |
| Digital | Display Ad – Leaderboard | 728 × 90 px |
| Print | Business Card | 3.5 × 2 in @ 300dpi |
| Print | Flyer (US Letter) | 8.5 × 11 in @ 300dpi |
| Print | Poster (A3) | 11.7 × 16.5 in @ 300dpi |

---

## Project Structure

```
├── app/
│   ├── api/
│   │   ├── mcp/route.ts           # MCP endpoint (JSON-RPC 2.0 over HTTP)
│   │   └── variants/[id]/render/  # SVG → PNG render endpoint
│   ├── page.tsx                   # Landing page (shows MCP config snippet)
│   └── globals.css
├── lib/
│   ├── db.ts                      # Re-exports in-memory store
│   ├── store.ts                   # In-memory data store (no DB needed)
│   └── mcp/
│       ├── server.ts              # MCP server definition
│       └── tools/                 # 12 MCP tools (one file each)
└── package.json
```

---

## Deploying to Production (Vercel)

```bash
vercel --prod
```

Update your MCP config URL to your Vercel deployment URL after deploying.

Note: for production you may want to add a real database (`DATABASE_URL`) and file storage (`BLOB_READ_WRITE_TOKEN`) — see `.env.example` for details. Locally, neither is required.
