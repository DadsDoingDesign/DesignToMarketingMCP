import { projects, batches, variants, presets, contentRecords, generateId } from '../../db'
import type { ExportBatch, ContentRecord, Variant, ExportPreset } from '../../store'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  projectId: z.string(),
  presetIds: z.array(z.string()),
  name: z.string().optional(),
})

export const createBatchTool: ToolDefinition = {
  name: 'create_batch',
  description: 'Creates a batch of variants from selected preset IDs. Batch + Variant records are created.',
  inputSchema: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'The project ID',
      },
      presetIds: {
        type: 'array',
        items: { type: 'string' },
        description: 'Array of preset IDs from list_presets',
      },
      name: {
        type: 'string',
        description: 'Optional batch name',
      },
    },
    required: ['projectId', 'presetIds'],
  },
  async execute(args) {
    const { projectId, presetIds, name } = inputSchema.parse(args)
    
    const project = projects.get(projectId)
    
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }

    // Find presets by IDs
    const selectedPresets = Array.from(presets.values()).filter(p => presetIds.includes(p.id))
    if (selectedPresets.length !== presetIds.length) {
      const foundIds = new Set(selectedPresets.map((p) => p.id))
      const missing = presetIds.filter((id) => !foundIds.has(id))
      throw new Error(`Presets not found: ${missing.join(', ')}`)
    }

    // Create batch
    const now = new Date()
    const batch: ExportBatch = {
      id: generateId(),
      projectId,
      name: name || `Batch ${new Date().toISOString().slice(0, 10)}`,
      createdAt: now,
      updatedAt: now,
    }
    batches.set(batch.id, batch)

    // Create content record if segments exist
    const segments = project.segments as Record<string, string> | null
    if (segments) {
      const contentRecord: ContentRecord = {
        id: generateId(),
        batchId: batch.id,
        headline: segments.headline,
        body: segments.body,
        subhead: segments.subhead,
        logoUrl: segments.logo,
        primaryImageUrl: segments.primaryImage,
        createdAt: now,
        updatedAt: now,
      }
      contentRecords.set(contentRecord.id, contentRecord)
    }

    // Create variants for each preset
    const createdVariants: Variant[] = []
    for (const preset of selectedPresets) {
      const variant: Variant = {
        id: generateId(),
        batchId: batch.id,
        presetId: preset.id,
        name: `${project.name} - ${preset.name}`,
        width: preset.width,
        height: preset.height,
        unit: preset.unit,
        createdAt: now,
        updatedAt: now,
      }
      variants.set(variant.id, variant)
      createdVariants.push(variant)
    }

    return {
      batchId: batch.id,
      batchName: batch.name,
      projectId,
      variants: createdVariants.map((v) => ({
        variantId: v.id,
        name: v.name,
        width: v.width,
        height: v.height,
        unit: v.unit,
        ratio: v.width / v.height,
      })),
      message: `Created ${createdVariants.length} variants. Claude will now generate SVGs for each variant using the design context and layout rules.`,
    }
  },
}
