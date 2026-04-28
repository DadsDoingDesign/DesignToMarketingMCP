#!/usr/bin/env node
// Windsurf Cascade MCP Interface
// Run: npx tsx cascade-mcp.ts <tool-name> [args]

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

// Initialize
initializePresets()

// Tool registry
const tools: Record<string, { execute: (args: unknown) => Promise<unknown> }> = {
  'create_project': createProjectTool,
  'import_figma_design': importFigmaDesignTool,
  'get_design_context': getDesignContextTool,
  'confirm_segments': confirmSegmentsTool,
  'list_presets': listPresetsTool,
  'create_batch': createBatchTool,
  'set_variant_svg': setVariantSvgTool,
  'preview_variants': previewVariantsTool,
  'save_version': saveVersionTool,
  'mark_final': markFinalTool,
  'complete_project': completeProjectTool,
  'get_download_summary': getDownloadSummaryTool,
}

// CLI runner
async function run() {
  const toolName = process.argv[2]
  const argsJson = process.argv[3] || '{}'

  if (!toolName || toolName === '--help' || toolName === '-h') {
    console.log('🎨 DesignToMarketing V2 - Windsurf Cascade Tools')
    console.log('')
    console.log('Usage: npx tsx cascade-mcp.ts <tool-name> \'{"arg": "value"}\'')
    console.log('')
    console.log('Available tools:')
    Object.keys(tools).forEach(t => console.log(`  - ${t}`))
    console.log('')
    console.log('Example:')
    console.log('  npx tsx cascade-mcp.ts create_project \'{\n    "figmaUrl": "https://figma.com/file/...",\n    "name": "Campaign"\n  }\'')
    process.exit(0)
  }

  const tool = tools[toolName]
  if (!tool) {
    console.error(`❌ Unknown tool: ${toolName}`)
    console.log(`Available: ${Object.keys(tools).join(', ')}`)
    process.exit(1)
  }

  try {
    const args = JSON.parse(argsJson)
    console.log(`🔧 Running: ${toolName}`)
    console.log(`📥 Input: ${JSON.stringify(args, null, 2)}`)
    console.log('')
    
    const result = await tool.execute(args)
    
    console.log('✅ Result:')
    console.log(JSON.stringify(result, null, 2))
  } catch (error) {
    console.error('❌ Error:', error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

run()
