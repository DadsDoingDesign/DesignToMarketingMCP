// Direct tool execution without Server class - MCP protocol handler
import { createProjectTool } from '@/lib/mcp/tools/createProject'
import { importFigmaDesignTool } from '@/lib/mcp/tools/importFigmaDesign'
import { getDesignContextTool } from '@/lib/mcp/tools/getDesignContext'
import { confirmSegmentsTool } from '@/lib/mcp/tools/confirmSegments'
import { listPresetsTool } from '@/lib/mcp/tools/listPresets'
import { createBatchTool } from '@/lib/mcp/tools/createBatch'
import { setVariantSvgTool } from '@/lib/mcp/tools/setVariantSvg'
import { previewVariantsTool } from '@/lib/mcp/tools/previewVariants'
import { saveVersionTool } from '@/lib/mcp/tools/saveVersion'
import { markFinalTool } from '@/lib/mcp/tools/markFinal'
import { completeProjectTool } from '@/lib/mcp/tools/completeProject'
import { getDownloadSummaryTool } from '@/lib/mcp/tools/getDownloadSummary'

const tools = [
  createProjectTool,
  importFigmaDesignTool,
  getDesignContextTool,
  confirmSegmentsTool,
  listPresetsTool,
  createBatchTool,
  setVariantSvgTool,
  previewVariantsTool,
  saveVersionTool,
  markFinalTool,
  completeProjectTool,
  getDownloadSummaryTool,
]

interface MCPRequest {
  jsonrpc: '2.0'
  id: string | number
  method: string
  params?: {
    name?: string
    arguments?: unknown
    [key: string]: unknown
  }
}

interface MCPResponse {
  jsonrpc: '2.0'
  id: string | number
  result?: unknown
  error?: {
    code: number
    message: string
  }
}

function createJsonRpcResponse(id: string | number, result: unknown): MCPResponse {
  return {
    jsonrpc: '2.0',
    id,
    result,
  }
}

function createJsonRpcError(id: string | number, code: number, message: string): MCPResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: { code, message },
  }
}

async function handleMCPRequest(request: MCPRequest): Promise<MCPResponse> {
  const { id, method, params } = request

  if (method === 'tools/list') {
    return createJsonRpcResponse(id, {
      tools: tools.map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    })
  }

  if (method === 'tools/call') {
    const toolName = params?.name
    const args = params?.arguments
    
    const tool = tools.find(t => t.name === toolName)
    if (!tool) {
      return createJsonRpcError(id, -32602, `Unknown tool: ${toolName}`)
    }

    try {
      const result = await tool.execute(args)
      return createJsonRpcResponse(id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return createJsonRpcResponse(id, {
        content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
        isError: true,
      })
    }
  }

  if (method === 'initialize') {
    return createJsonRpcResponse(id, {
      name: 'design-to-marketing',
      version: '2.0.0',
      capabilities: { tools: {} },
    })
  }

  return createJsonRpcError(id, -32601, `Method not found: ${method}`)
}

export async function POST(request: Request) {
  try {
    const body: MCPRequest = await request.json()
    const result = await handleMCPRequest(body)
    
    return new Response(JSON.stringify(result), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid request'
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', error: { code: -32700, message } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )
  }
}

export async function GET(request: Request) {
  return new Response(
    JSON.stringify({
      name: 'design-to-marketing',
      version: '2.0.0',
      status: 'MCP endpoint available. Use POST with JSON-RPC 2.0 to call tools.',
    }),
    { headers: { 'Content-Type': 'application/json' } }
  )
}
