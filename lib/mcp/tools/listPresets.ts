import { presets } from '../../db'
import { ToolDefinition } from './base'
import { z } from 'zod'

type PresetCategory = 'SOCIAL' | 'DIGITAL' | 'PRINT'

const inputSchema = z.object({
  category: z.enum(['SOCIAL', 'DIGITAL', 'PRINT']).optional(),
})

// Built-in presets from PRD section 9
interface BuiltInPreset {
  category: PresetCategory
  name: string
  width: number
  height: number
  unit: string
  dpi: number
}

const BUILT_IN_PRESETS: BuiltInPreset[] = [
  // Social
  { category: 'SOCIAL', name: 'Instagram Post', width: 1080, height: 1080, unit: 'px', dpi: 72 },
  { category: 'SOCIAL', name: 'Instagram Story', width: 1080, height: 1920, unit: 'px', dpi: 72 },
  { category: 'SOCIAL', name: 'Facebook Post', width: 1200, height: 630, unit: 'px', dpi: 72 },
  { category: 'SOCIAL', name: 'X / Twitter Post', width: 1600, height: 900, unit: 'px', dpi: 72 },
  { category: 'SOCIAL', name: 'LinkedIn Post', width: 1200, height: 627, unit: 'px', dpi: 72 },
  
  // Digital
  { category: 'DIGITAL', name: 'Leaderboard', width: 728, height: 90, unit: 'px', dpi: 72 },
  { category: 'DIGITAL', name: 'Medium Rectangle', width: 300, height: 250, unit: 'px', dpi: 72 },
  { category: 'DIGITAL', name: 'Billboard', width: 970, height: 250, unit: 'px', dpi: 72 },
  { category: 'DIGITAL', name: 'Skyscraper', width: 160, height: 600, unit: 'px', dpi: 72 },
  
  // Print
  { category: 'PRINT', name: 'Poster A3', width: 297, height: 420, unit: 'mm', dpi: 300 },
  { category: 'PRINT', name: 'Poster A2', width: 420, height: 594, unit: 'mm', dpi: 300 },
  { category: 'PRINT', name: 'Business Card', width: 3.5, height: 2, unit: 'in', dpi: 300 },
]

// Presets are already initialized in store.ts on load
async function ensurePresetsExist() {
  // No-op - presets initialized in store.ts
}

export const listPresetsTool: ToolDefinition = {
  name: 'list_presets',
  description: 'Returns available output size presets for social, digital, and print formats.',
  inputSchema: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: ['SOCIAL', 'DIGITAL', 'PRINT'],
        description: 'Filter by category (optional)',
      },
    },
  },
  async execute(args) {
    const { category } = inputSchema.parse(args)
    
    // Ensure built-in presets exist
    await ensurePresetsExist()
    
    const allPresets = Array.from(presets.values())
    const filteredPresets = category
      ? allPresets.filter((p) => p.category === category && p.isSystem)
      : allPresets.filter((p) => p.isSystem)

    // Sort by category then name
    filteredPresets.sort((a, b) => {
      if (a.category !== b.category) return a.category.localeCompare(b.category)
      return a.name.localeCompare(b.name)
    })

    return {
      presets: filteredPresets.map((p) => ({
        id: p.id,
        category: p.category,
        name: p.name,
        width: p.width,
        height: p.height,
        unit: p.unit,
        dpi: p.dpi,
        ratio: p.width / p.height,
        ratioFamily: getRatioFamily(p.width, p.height),
      })),
      message: 'Select preset IDs and run create_batch to generate variants.',
    }
  },
}

function getRatioFamily(width: number, height: number): string {
  const ratio = width / height
  
  if (ratio >= 0.9 && ratio <= 1.1) return 'Square (~1:1)'
  if (ratio >= 1.3 && ratio <= 2.1) return 'Landscape (~16:9 to ~2:1)'
  if (ratio >= 3) return 'Ultra-wide (~8:1+)'
  if (ratio <= 0.6) return 'Portrait (~9:16)'
  return 'Other'
}
