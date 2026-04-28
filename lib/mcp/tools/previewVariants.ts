import { batches, variants, presets } from '../../db'
import type { Variant, ExportPreset } from '../../store'
import { ToolDefinition } from './base'
import { z } from 'zod'
import { saveFile } from '../../fileStore'
import { randomUUID } from 'crypto'

const inputSchema = z.object({
  batchId: z.string(),
})

export const previewVariantsTool: ToolDefinition = {
  name: 'preview_variants',
  description: 'Renders SVGs to PNGs and returns image URLs for inline display in Claude chat.',
  inputSchema: {
    type: 'object',
    properties: {
      batchId: {
        type: 'string',
        description: 'The batch ID containing variants to preview',
      },
    },
    required: ['batchId'],
  },
  async execute(args) {
    const { batchId } = inputSchema.parse(args)
    
    const batch = batches.get(batchId)
    if (!batch) {
      throw new Error(`Batch not found: ${batchId}`)
    }

    // Get batch variants with presets
    const batchVariants = Array.from(variants.values())
      .filter((v) => v.batchId === batchId)
      .map((v) => {
        const vWithPreset = v as Variant & { preset?: ExportPreset }
        vWithPreset.preset = presets.get(v.presetId)
        return vWithPreset
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    
    const variantResults = await Promise.all(
      batchVariants.map(async (v) => {
        // If no render URL but has SVG, render it
        if (!v.renderUrl && v.generatedSvg) {
          const sharp = (await import('sharp')).default
          const svgBuffer = Buffer.from(v.generatedSvg, 'utf-8')
          const pngBuffer = await sharp(svgBuffer)
            .resize(v.width, v.height, { fit: 'contain' })
            .png()
            .toBuffer()

          const filename = `variants/${v.id}/preview-${randomUUID()}.png`
          const renderUrl = await saveFile(pngBuffer, filename, 'image/png')

          // Update variant with render URL
          v.renderUrl = renderUrl
        }

        return {
          variantId: v.id,
          name: v.name,
          presetName: v.preset?.name ?? 'Unknown',
          width: v.width,
          height: v.height,
          renderUrl: v.renderUrl,
          hasSvg: !!v.generatedSvg,
        }
      })
    )

    return {
      batchId,
      batchName: batch.name,
      variants: variantResults,
      message: `${variantResults.length} variants ready for preview. Images display inline in chat. Run save_version to iterate or mark_final to select a final version.`,
    }
  },
}
