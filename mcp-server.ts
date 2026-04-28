#!/usr/bin/env node
// Standalone MCP server for Claude Desktop
// Usage: npx tsx mcp-server.ts

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { initializePresets } from './lib/store.js'
import { createProjectTool } from './lib/mcp/tools/createProject.js'
import { importFigmaDesignTool } from './lib/mcp/tools/importFigmaDesign.js'
import { getDesignContextTool } from './lib/mcp/tools/getDesignContext.js'
import { confirmSegmentsTool } from './lib/mcp/tools/confirmSegments.js'
import { listPresetsTool } from './lib/mcp/tools/listPresets.js'
import { createBatchTool } from './lib/mcp/tools/createBatch.js'
import { setVariantSvgTool } from './lib/mcp/tools/setVariantSvg.js'
import { previewVariantsTool } from './lib/mcp/tools/previewVariants.js'
import { saveVersionTool } from './lib/mcp/tools/saveVersion.js'
import { markFinalTool } from './lib/mcp/tools/markFinal.js'
import { completeProjectTool } from './lib/mcp/tools/completeProject.js'
import { getDownloadSummaryTool } from './lib/mcp/tools/getDownloadSummary.js'

// Initialize presets
initializePresets()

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

// Create server
const server = new Server(
  {
    name: 'design-to-marketing-v2',
    version: '2.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
)

// List tools handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })),
  }
})

// Call tool handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const tool = tools.find((t) => t.name === request.params.name)
  if (!tool) {
    throw new Error(`Tool not found: ${request.params.name}`)
  }

  try {
    const result = await tool.execute(request.params.arguments)
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${message}`,
        },
      ],
      isError: true,
    }
  }
})

// Start server
async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('DesignToMarketing V2 MCP server running on stdio')
}

main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})
