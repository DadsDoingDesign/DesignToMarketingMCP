import { projects, batches, variants, versions, presets, contentRecords, generateId } from '../../db'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  projectId: z.string(),
})

export const getDownloadSummaryTool: ToolDefinition = {
  name: 'get_download_summary',
  description: 'Returns direct download URLs for all final outputs plus optional share link for forwarding.',
  inputSchema: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'The completed project ID',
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

    if (project.status !== 'COMPLETE') {
      throw new Error('Project is not complete. Run complete_project first.')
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

    const variantList = projectBatches.flatMap((b) =>
      b.variants.map((v) => ({
        variantId: v.id,
        name: v.name,
        presetName: v.preset?.name,
        downloads: v.finalVersion ? {
          png1x: v.finalVersion.png1xUrl,
          png2x: v.finalVersion.png2xUrl,
          png3x: v.finalVersion.png3xUrl,
          jpg1x: v.finalVersion.jpg1xUrl,
          svg: v.finalVersion.svgUrl,
          pdf: v.finalVersion.pdfUrl,
        } : null,
      }))
    )

    return {
      projectId,
      projectName: project.name,
      variants: variantList.filter((v) => v.downloads),
      message: 'All final outputs ready for download.',
    }
  },
}
