#!/usr/bin/env node
// Test script for MCP tools

import { initializePresets } from './lib/store.js'
import { createProjectTool } from './lib/mcp/tools/createProject.js'
import { importFigmaDesignTool } from './lib/mcp/tools/importFigmaDesign.js'
import { getDesignContextTool } from './lib/mcp/tools/getDesignContext.js'
import { listPresetsTool } from './lib/mcp/tools/listPresets.js'

// Initialize
initializePresets()

async function runTest() {
  console.log('🚀 Starting MCP Tool Test\n')

  // Step 1: Create Project
  console.log('📋 STEP 1: Create Project')
  console.log('========================')
  const projectResult = await createProjectTool.execute({
    figmaUrl: 'https://www.figma.com/design/wMaIY2fNOW0Pa2W02WZ0L2/MCP-Test?node-id=1-2&t=SVCZtw6oisCEru0J-11',
    name: 'MCP Test'
  })
  console.log(JSON.stringify(projectResult, null, 2))
  console.log()

  const projectId = (projectResult as { projectId: string }).projectId

  // Step 2: Import Figma Design
  console.log('🎨 STEP 2: Import Figma Design')
  console.log('===============================')
  try {
    const importResult = await importFigmaDesignTool.execute({
      projectId: projectId
    })
    console.log(JSON.stringify(importResult, null, 2))
  } catch (error) {
    console.log('❌ Import error (Figma Desktop MCP must be running):\n', error instanceof Error ? error.message : String(error))
  }
  console.log()

  // Step 3: Get Design Context
  console.log('📊 STEP 3: Get Design Context')
  console.log('=============================')
  const contextResult = await getDesignContextTool.execute({
    projectId: projectId
  })
  console.log(JSON.stringify(contextResult, null, 2))
  console.log()

  // Step 4: List Presets
  console.log('📐 STEP 4: List Presets')
  console.log('=======================')
  const presetsResult = await listPresetsTool.execute({
    category: 'SOCIAL'
  })
  console.log(JSON.stringify(presetsResult, null, 2))
  console.log()

  console.log('✅ Test completed!')
}

runTest().catch(console.error)
