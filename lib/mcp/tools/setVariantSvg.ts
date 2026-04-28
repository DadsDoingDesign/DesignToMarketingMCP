import { variants, presets } from '../../db'
import type { Variant, ExportPreset } from '../../store'
import { ToolDefinition } from './base'
import { z } from 'zod'
import { saveFile } from '../../fileStore'
import { randomUUID } from 'crypto'

const inputSchema = z.object({
  variantId: z.string(),
  svg: z.string(),
})

export const setVariantSvgTool: ToolDefinition = {
  name: 'set_variant_svg',
  description: 'Stores the Claude-generated SVG for a variant. Returns the render URL after server-side PNG conversion.',
  inputSchema: {
    type: 'object',
    properties: {
      variantId: {
        type: 'string',
        description: 'The variant ID',
      },
      svg: {
        type: 'string',
        description: 'The SVG markup string',
      },
    },
    required: ['variantId', 'svg'],
  },
  async execute(args) {
    const { variantId, svg } = inputSchema.parse(args)
    
    const variant = variants.get(variantId)
    const v = variant as (Variant & { preset?: ExportPreset }) | undefined
    if (v) {
      v.preset = presets.get(v.presetId)
    }
    
    if (!variant) {
      throw new Error(`Variant not found: ${variantId}`)
    }

    // Store SVG
    variant.generatedSvg = svg

    // Convert SVG to PNG using Sharp
    const sharp = (await import('sharp')).default

    // Inject correct width/height — capture entire opening tag, strip attrs, rebuild
    const sized = svg.replace(/<svg([^>]*)>/, (_, attrs: string) => {
      const clean = attrs
        .replace(/\s+width=["'][^"']*["']/g, '')
        .replace(/\s+height=["'][^"']*["']/g, '')
      return `<svg${clean} width="${variant.width}" height="${variant.height}">`
    })
    const svgBuffer = Buffer.from(sized, 'utf-8')

    // Render SVG → PNG, then resize to exact dimensions
    const pngBuffer = await sharp(svgBuffer, { density: v?.preset?.dpi || 72 })
      .resize(variant.width, variant.height, { fit: 'fill' })
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer()

    // Save to local file storage
    const filename = `variants/${variantId}/${randomUUID()}.png`
    const renderUrl = await saveFile(pngBuffer, filename, 'image/png')

    // Update variant with render URL
    variant.renderUrl = renderUrl

    return {
      variantId,
      renderUrl,
      width: variant.width,
      height: variant.height,
      message: 'SVG stored and PNG rendered successfully.',
    }
  },
}
