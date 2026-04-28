import { variants, versions, generateId } from '../../db'
import type { Version } from '../../store'
import { ToolDefinition } from './base'
import { z } from 'zod'
import { saveFile } from '../../fileStore'
import { randomUUID } from 'crypto'

const inputSchema = z.object({
  variantId: z.string(),
  svg: z.string(),
  editorName: z.string().optional(),
  note: z.string().optional(),
})

export const saveVersionTool: ToolDefinition = {
  name: 'save_version',
  description: 'Saves a new version of a variant SVG for iteration tracking.',
  inputSchema: {
    type: 'object',
    properties: {
      variantId: {
        type: 'string',
        description: 'The variant ID',
      },
      svg: {
        type: 'string',
        description: 'The new SVG markup',
      },
      editorName: {
        type: 'string',
        description: 'Name of the editor (optional)',
      },
      note: {
        type: 'string',
        description: 'Version note (optional)',
      },
    },
    required: ['variantId', 'svg'],
  },
  async execute(args) {
    const { variantId, svg, editorName, note } = inputSchema.parse(args)
    
    const variant = variants.get(variantId)
    
    if (!variant) {
      throw new Error(`Variant not found: ${variantId}`)
    }

    // Convert SVG to PNG for this version
    const sharp = (await import('sharp')).default
    const svgBuffer = Buffer.from(svg, 'utf-8')
    const pngBuffer = await sharp(svgBuffer)
      .resize(variant.width, variant.height, { fit: 'contain' })
      .png()
      .toBuffer()
    
    const filename = `versions/${variantId}/${randomUUID()}.png`
    const renderUrl = await saveFile(pngBuffer, filename, 'image/png')

    // Create version record
    const now = new Date()
    const version: Version = {
      id: generateId(),
      variantId,
      svgSnapshot: svg,
      editorName: editorName || 'Claude',
      note: note || 'Auto-saved version',
      renderUrl,
      createdAt: now,
    }
    versions.set(version.id, version)

    // Update variant with new SVG
    variant.generatedSvg = svg

    return {
      versionId: version.id,
      variantId,
      createdAt: version.createdAt,
      renderUrl,
      message: 'New version saved. Run preview_variants to see the updated render.',
    }
  },
}
