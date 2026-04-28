import { projects } from '../../db'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  projectId: z.string(),
})

// Configurable per-user via env — defaults to Figma Desktop MCP port
const FIGMA_MCP_BASE = process.env.FIGMA_MCP_URL || 'http://127.0.0.1:3845'
const FIGMA_ACCESS_TOKEN = process.env.FIGMA_ACCESS_TOKEN

// Parse file key and optional node id from any Figma URL
function parseFigmaUrl(url: string): { fileKey: string; nodeId?: string } {
  const match = url.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9]+)/)
  if (!match) throw new Error(`Cannot parse Figma file key from URL: ${url}`)
  const fileKey = match[1]
  const nodeMatch = url.match(/node-id=([^&]+)/)
  const nodeId = nodeMatch ? decodeURIComponent(nodeMatch[1]).replace('-', ':') : undefined
  return { fileKey, nodeId }
}

// Figma REST API fallback — no desktop app required
async function importViaRestApi(figmaUrl: string) {
  if (!FIGMA_ACCESS_TOKEN) {
    throw new Error(
      'FIGMA_ACCESS_TOKEN is not set.\n\n' +
      'To use the REST API fallback (no Figma Desktop needed):\n' +
      '  1. Go to figma.com → Account Settings → Personal Access Tokens\n' +
      '  2. Create a token with File content (read) scope\n' +
      '  3. Add FIGMA_ACCESS_TOKEN="your-token" to your .env file\n' +
      '  4. Restart the server\n\n' +
      'Alternatively, open Figma Desktop and enable Figma for AI under Preferences.'
    )
  }

  const { fileKey, nodeId } = parseFigmaUrl(figmaUrl)
  const headers = { 'X-Figma-Token': FIGMA_ACCESS_TOKEN }

  // Fetch the specific node or full file
  const endpoint = nodeId
    ? `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}`
    : `https://api.figma.com/v1/files/${fileKey}`

  const res = await fetch(endpoint, { headers })
  if (!res.ok) {
    const body = await res.text()
    if (res.status === 403) throw new Error('Figma REST API: access denied. Check your FIGMA_ACCESS_TOKEN has read access to this file.')
    if (res.status === 404) throw new Error('Figma REST API: file not found. Check the Figma URL is correct and you have access.')
    throw new Error(`Figma REST API error ${res.status}: ${body}`)
  }

  const data = await res.json() as {
    name?: string
    document?: { children: FigmaNode[] }
    nodes?: Record<string, { document: FigmaNode }>
  }

  // Get the root node(s) to traverse
  let rootNodes: FigmaNode[] = []
  if (data.nodes) {
    rootNodes = Object.values(data.nodes).map(n => n.document)
  } else if (data.document) {
    rootNodes = data.document.children
  }

  // Walk nodes and extract text + styles
  type TextNode = { id: string; name: string; text: string; fontSize?: number }
  const textNodes: TextNode[] = []
  const fontSet = new Set<string>()
  const colorSet = new Set<string>()

  function walk(node: FigmaNode) {
    if (node.type === 'TEXT' && node.characters) {
      textNodes.push({ id: node.id, name: node.name || node.id, text: node.characters, fontSize: node.style?.fontSize })
      if (node.style?.fontFamily) fontSet.add(node.style.fontFamily)
    }
    if (node.fills) {
      for (const fill of node.fills) {
        if (fill.type === 'SOLID' && fill.color) {
          const { r, g, b } = fill.color
          colorSet.add(`rgb(${Math.round(r*255)},${Math.round(g*255)},${Math.round(b*255)})`)
        }
      }
    }
    if (node.children) node.children.forEach(walk)
  }

  rootNodes.forEach(walk)

  const rawContext = `[Imported via Figma REST API]\nFile: ${data.name || fileKey}\nNode: ${nodeId || 'root'}\nText nodes: ${textNodes.map(t => `"${t.text}"`).join(', ')}`

  return {
    rawContext,
    textNodes,
    fonts: fontSet.size ? Array.from(fontSet) : ['Inter'],
    colors: Array.from(colorSet),
    source: 'rest-api' as const,
  }
}

interface FigmaNode {
  id: string
  name: string
  type: string
  characters?: string
  style?: { fontFamily?: string; fontSize?: number }
  fills?: Array<{ type: string; color?: { r: number; g: number; b: number }; opacity?: number }>
  children?: FigmaNode[]
}

// Call Figma Desktop MCP using proper SSE transport
async function callFigmaMcp(toolName: string, args: Record<string, unknown>): Promise<unknown> {
  // Step 1: Open SSE stream to get session endpoint
  const sseResponse = await fetch(`${FIGMA_MCP_BASE}/sse`, {
    headers: { Accept: 'text/event-stream' },
  })

  if (!sseResponse.ok || !sseResponse.body) {
    throw new Error(`Figma SSE connection failed: ${sseResponse.status}`)
  }

  // Read SSE stream to find the endpoint event
  const reader = sseResponse.body.getReader()
  const decoder = new TextDecoder()
  let endpointPath = ''
  let buffer = ''

  while (!endpointPath) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    let nextIsEndpoint = false
    for (const line of lines) {
      if (line.trim() === 'event: endpoint') {
        nextIsEndpoint = true
      } else if (nextIsEndpoint && line.startsWith('data:')) {
        endpointPath = line.slice(5).trim()
        break
      }
    }
  }

  if (!endpointPath) {
    throw new Error('Figma MCP: no endpoint received from SSE stream')
  }

  const messageUrl = `${FIGMA_MCP_BASE}${endpointPath}`

  // Helper to post and read response from SSE stream
  async function postAndWait(id: number | null, method: string, params?: unknown) {
    const body: Record<string, unknown> = { jsonrpc: '2.0', id, method }
    if (params) body.params = params
    await fetch(messageUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (id === null) return null

    // Read response from SSE stream
    return new Promise<unknown>((resolve) => {
      let buf = ''
      const timer = setTimeout(() => resolve({ error: 'timeout' }), 30000)
      const readNext = async () => {
        while (true) {
          const { done, value } = await reader.read()
          if (done) { clearTimeout(timer); resolve({ error: 'stream closed' }); return }
          buf += decoder.decode(value, { stream: true })
          const parts = buf.split('\n')
          buf = parts.pop() || ''
          for (const line of parts) {
            if (line.startsWith('data:')) {
              try {
                const obj = JSON.parse(line.slice(5).trim()) as { id?: number }
                if (obj.id === id) { clearTimeout(timer); resolve(obj); return }
              } catch { /* skip */ }
            }
          }
        }
      }
      readNext()
    })
  }

  // Step 2: Initialize
  await postAndWait(1, 'initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'design-to-marketing', version: '2.0.0' },
  })

  // Step 3: Initialized notification
  await postAndWait(null, 'notifications/initialized')

  // Step 4: Call tool
  const result = await postAndWait(2, 'tools/call', {
    name: toolName,
    arguments: args,
  }) as { result?: { content?: Array<{ type: string; text?: string }> }; error?: { message: string } }

  if (result?.error) {
    throw new Error(`Figma MCP tool error: ${result.error.message}`)
  }

  // Extract text content
  const content = result?.result?.content || []
  const texts = content.filter((c) => c.type === 'text').map((c) => c.text || '')
  return texts.join('\n')
}

export const importFigmaDesignTool: ToolDefinition = {
  name: 'import_figma_design',
  description: 'Fetches design data from Figma via MCP: colors, fonts, text nodes, and layout info.',
  inputSchema: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'The project ID created by create_project',
      },
    },
    required: ['projectId'],
  },
  async execute(args) {
    const { projectId } = inputSchema.parse(args)
    
    const project = projects.get(projectId)
    
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }
    
    if (!project.figmaUrl) {
      throw new Error('Project has no Figma URL')
    }

    // Update status to importing
    project.status = 'IMPORTING'

    type TextNode = { id: string; name: string; text: string; fontSize?: number }

    // --- Attempt 1: Figma Desktop MCP ---
    let desktopMcpError: string | null = null
    try {
      const rawContext = await callFigmaMcp('get_design_context', {
        url: project.figmaUrl,
      }) as string

      const textNodes: TextNode[] = []
      const textMatches = rawContext.matchAll(/<p[^>]*data-node-id="([^"]+)"[^>]*>\s*([\s\S]*?)\s*<\/p>/g)
      for (const match of textMatches) {
        const nodeId = match[1]
        const text = match[2].trim()
        if (text) textNodes.push({ id: nodeId, name: `Text-${nodeId}`, text })
      }

      const fontMatches = [...rawContext.matchAll(/font-\['([^']+)'/g)]
      const fonts = [...new Set(fontMatches.map((m) => m[1].split(':')[0]))]

      project.figmaContext = rawContext
      project.fonts = fonts.length ? fonts : ['Inter']
      project.colors = []
      project.textNodes = textNodes
      project.status = 'READY'

      return {
        status: 'success',
        source: 'desktop-mcp',
        projectId,
        name: project.name,
        fonts: project.fonts,
        textNodes: (project.textNodes as TextNode[]).slice(0, 10),
        textNodesCount: (project.textNodes as TextNode[]).length,
        rawContext: rawContext.slice(0, 500),
        message: `Design imported via Figma Desktop MCP. ${(project.textNodes as TextNode[]).length} text nodes found. Run confirm_segments to map content.`,
      }
    } catch (err) {
      desktopMcpError = err instanceof Error ? err.message : String(err)
    }

    // --- Attempt 2: Figma REST API fallback ---
    const isConnectionError = (
      desktopMcpError!.includes('ECONNREFUSED') ||
      desktopMcpError!.includes('fetch failed') ||
      desktopMcpError!.includes('SSE connection failed') ||
      desktopMcpError!.includes('no endpoint received') ||
      desktopMcpError!.includes('timeout')
    )

    if (isConnectionError) {
      try {
        const result = await importViaRestApi(project.figmaUrl)
        project.figmaContext = result.rawContext
        project.fonts = result.fonts
        project.colors = result.colors
        project.textNodes = result.textNodes
        project.status = 'READY'

        return {
          status: 'success',
          source: 'rest-api',
          projectId,
          name: project.name,
          fonts: project.fonts,
          textNodes: (project.textNodes as TextNode[]).slice(0, 10),
          textNodesCount: (project.textNodes as TextNode[]).length,
          note: 'Figma Desktop MCP was unavailable. Used REST API fallback instead.',
          message: `Design imported via Figma REST API. ${(project.textNodes as TextNode[]).length} text nodes found. Run confirm_segments to map content.`,
        }
      } catch (restErr) {
        const restError = restErr instanceof Error ? restErr.message : String(restErr)
        project.status = 'ERROR'
        throw new Error(
          `Both import methods failed.\n\n` +
          `Desktop MCP: ${desktopMcpError}\n\n` +
          `REST API: ${restError}`
        )
      }
    }

    // Desktop MCP failed for a non-connection reason — surface the original error
    project.status = 'ERROR'
    const raw = desktopMcpError!

    let reason = raw
    let fix = ''

    if (raw.includes('no endpoint received')) {
        reason = 'Figma MCP connected but did not return a session endpoint'
        fix = [
          'Troubleshooting steps:',
          '  1. This usually means the Figma MCP version is outdated.',
          '  2. Update Figma desktop to the latest version and retry.',
          '  3. If the problem persists, check if another process is using port 3845:',
          '       lsof -i :3845',
        ].join('\n')
      } else if (raw.includes('timeout')) {
        reason = 'Figma MCP connected but did not respond within 30 seconds'
        fix = [
          'Troubleshooting steps:',
          '  1. The Figma file may be very large or the MCP is overloaded.',
          '  2. Try opening the Figma file in the desktop app first, then retry.',
          '  3. Check that the Figma URL is a valid design or file link (not a prototype link).',
        ].join('\n')
      } else if (raw.includes('tool error')) {
        reason = `Figma MCP rejected the tool call: ${raw}`
        fix = [
          'Troubleshooting steps:',
          '  1. Confirm the Figma URL in the project is correct and accessible.',
          '  2. Open the file in Figma desktop to confirm you have view access.',
          '  3. Check the node-id in the URL — if it points to a specific frame,',
          '     try using the root file URL instead.',
        ].join('\n')
      } else {
        fix = [
          'Troubleshooting steps:',
          '  1. Confirm Figma desktop is open and signed in.',
          '  2. Check the Figma MCP is enabled: Menu → Preferences → Figma for AI.',
          '  3. Run: curl -s http://127.0.0.1:3845/health — should return 200.',
          `  4. Raw error: ${raw}`,
        ].join('\n')
      }

      throw new Error(
        `❌ Figma import failed — ${reason}\n\n${fix}\n\nProject "${project.name}" is now in ERROR status. Fix the issue above and run import_figma_design again.`
      )
  },
}
