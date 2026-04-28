#!/usr/bin/env node
// Full workflow runner for Windsurf Cascade

import { initializePresets, generateId, projects, batches, variants, presets } from './lib/store.js'
import { createProjectTool } from './lib/mcp/tools/createProject.js'
import { importFigmaDesignTool } from './lib/mcp/tools/importFigmaDesign.js'
import { listPresetsTool } from './lib/mcp/tools/listPresets.js'
import { createBatchTool } from './lib/mcp/tools/createBatch.js'

// Initialize
initializePresets()

async function runWorkflow() {
  const figmaUrl = 'https://www.figma.com/design/wMaIY2fNOW0Pa2W02WZ0L2/MCP-Test?node-id=1-2&t=Xqqj7TiqHlDGGooi-11'
  
  console.log('🚀 Starting Full Workflow\n')
  console.log('=' .repeat(50))
  
  // Step 1: Create Project
  console.log('\n📋 STEP 1: Create Project')
  console.log('-'.repeat(50))
  const projectResult = await createProjectTool.execute({
    figmaUrl,
    name: 'MCP Test Campaign'
  })
  console.log(JSON.stringify(projectResult, null, 2))
  const projectId = (projectResult as { projectId: string }).projectId
  
  // Step 2: Import Design
  console.log('\n🎨 STEP 2: Import Figma Design')
  console.log('-'.repeat(50))
  const importResult = await importFigmaDesignTool.execute({ projectId })
  console.log(JSON.stringify(importResult, null, 2))
  
  // Step 3: List Social Presets
  console.log('\n📐 STEP 3: List Social Presets')
  console.log('-'.repeat(50))
  const presetsResult = await listPresetsTool.execute({ category: 'SOCIAL' })
  console.log(JSON.stringify(presetsResult, null, 2))
  
  // Get preset IDs
  const allPresets = (presetsResult as { presets: Array<{ id: string; name: string }> }).presets
  const socialPresetIds = allPresets.slice(0, 4).map(p => p.id) // Take first 4 social presets
  
  // Step 4: Create Batch
  console.log('\n📦 STEP 4: Create Social Media Batch')
  console.log('-'.repeat(50))
  const batchResult = await createBatchTool.execute({
    projectId,
    presetIds: socialPresetIds,
    name: 'Social Media Package'
  })
  console.log(JSON.stringify(batchResult, null, 2))
  
  // Summary
  console.log('\n' + '='.repeat(50))
  console.log('✅ WORKFLOW COMPLETE!')
  console.log('='.repeat(50))
  console.log(`\nProject ID: ${projectId}`)
  console.log(`Batch ID: ${(batchResult as { batchId: string }).batchId}`)
  console.log(`\nNext steps:`)
  console.log(`1. Generate SVGs: npm run mcp -- set_variant_svg '{"variantId": "...", "svg": "..."}'`)
  console.log(`2. Preview: npm run mcp -- preview_variants '{"batchId": "..."}'`)
  console.log(`3. Complete: npm run mcp -- complete_project '{"projectId": "${projectId}"}'`)
}

runWorkflow().catch(console.error)
