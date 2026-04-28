import { projects, batches, variants, versions, presets, generateId } from '../../db'
import type { Variant, Version, ExportPreset } from '../../store'
import { ToolDefinition } from './base'
import { z } from 'zod'
import { saveFile } from '../../fileStore'
import { randomUUID } from 'crypto'

const inputSchema = z.object({
  projectId: z.string(),
})

export const completeProjectTool: ToolDefinition = {
  name: 'complete_project',
  description: 'Marks project complete and triggers multi-resolution export (PNG @1x/2x/3x, JPG, SVG).',
  inputSchema: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'The project ID to complete',
      },
    },
    required: ['projectId'],
  },
  async execute(args) {
    const { projectId } = inputSchema.parse(args)
    
    const project = projects.get(projectId)
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }

    // Get project batches with variants and their relations
    const projectBatches = Array.from(batches.values())
      .filter(b => b.projectId === projectId)
      .map(b => {
        const batchVariants = Array.from(variants.values())
          .filter(v => v.batchId === b.id)
          .map(v => {
            const preset = presets.get(v.presetId)
            const finalVersion = v.finalVersionId ? versions.get(v.finalVersionId) : null
            return { ...v, preset, finalVersion }
          })
        return { ...b, variants: batchVariants }
      })
    
    const sharp = (await import('sharp')).default
    const finalRenderUrls: Record<string, {
      png1x?: string
      png2x?: string
      png3x?: string
      jpg1x?: string
      jpg2x?: string
      svg?: string
      pdf?: string
    }> = {}

    // Process each variant with a final version
    for (const batch of projectBatches) {
      for (const variant of batch.variants) {
        const v = variant as Variant & { preset?: ExportPreset; finalVersion?: Version | null }
        const svg = v.generatedSvg || v.finalVersion?.svgSnapshot
        if (!svg) continue

        const urls: typeof finalRenderUrls[string] = {}
        const basePath = `finals/${projectId}/${v.id}`

        // Generate PNG at multiple scales
        const scales = [
          { scale: 1, key: 'png1x' as const },
          { scale: 2, key: 'png2x' as const },
          { scale: 3, key: 'png3x' as const },
        ]

        for (const { scale, key } of scales) {
          const svgBuffer = Buffer.from(svg, 'utf-8')
          const pngBuffer = await sharp(svgBuffer)
            .resize(v.width * scale, v.height * scale, { fit: 'contain' })
            .png()
            .toBuffer()
          
          const filename = `${basePath}/${key}-${randomUUID()}.png`
          urls[key] = await saveFile(pngBuffer, filename, 'image/png')
        }

        // Generate JPG
        for (const scale of [1, 2]) {
          const svgBuffer = Buffer.from(svg, 'utf-8')
          const jpgBuffer = await sharp(svgBuffer)
            .resize(v.width * scale, v.height * scale, { fit: 'contain' })
            .jpeg({ quality: 90 })
            .toBuffer()
          
          const key = scale === 1 ? 'jpg1x' : 'jpg2x'
          const filename = `${basePath}/${key}-${randomUUID()}.jpg`
          urls[key] = await saveFile(jpgBuffer, filename, 'image/jpeg')
        }

        // Store original SVG
        const svgFilename = `${basePath}/source-${randomUUID()}.svg`
        urls.svg = await saveFile(svg, svgFilename, 'image/svg+xml')

        // PDF for print variants
        if (v.preset?.category === 'PRINT') {
          urls.pdf = urls.svg // Fallback to SVG for now
        }

        // Update version with all URLs
        if (v.finalVersionId) {
          const version = versions.get(v.finalVersionId)
          if (version) {
            version.png1xUrl = urls.png1x
            version.png2xUrl = urls.png2x
            version.png3xUrl = urls.png3x
            version.jpg1xUrl = urls.jpg1x
            version.jpg2xUrl = urls.jpg2x
            version.svgUrl = urls.svg
            version.pdfUrl = urls.pdf
          }
        }

        finalRenderUrls[v.id] = urls
      }
    }

    // Update project status
    project.status = 'COMPLETE'

    return {
      status: 'complete',
      projectId,
      finalRenderUrls,
      message: 'Project complete. Run get_download_summary for all download links.',
    }
  },
}
