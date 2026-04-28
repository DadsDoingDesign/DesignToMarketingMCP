import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { createProjectTool } from './tools/createProject'
import { importFigmaDesignTool } from './tools/importFigmaDesign'
import { getDesignContextTool } from './tools/getDesignContext'
import { confirmSegmentsTool } from './tools/confirmSegments'
import { listPresetsTool } from './tools/listPresets'
import { createBatchTool } from './tools/createBatch'
import { setVariantSvgTool } from './tools/setVariantSvg'
import { previewVariantsTool } from './tools/previewVariants'
import { saveVersionTool } from './tools/saveVersion'
import { markFinalTool } from './tools/markFinal'
import { completeProjectTool } from './tools/completeProject'
import { getDownloadSummaryTool } from './tools/getDownloadSummary'

// Define all available tools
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

export function createMcpServer() {
  const server = new Server(
    {
      name: 'design-to-marketing',
      version: '2.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  )

  // Register tool list handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: tools.map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    }
  })

  // Register tool call handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params
    
    const tool = tools.find(t => t.name === name)
    if (!tool) {
      throw new Error(`Unknown tool: ${name}`)
    }

    try {
      const result = await tool.execute(args)
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: message }, null, 2),
          },
        ],
        isError: true,
      }
    }
  })

  return server
}

export { SSEServerTransport }
