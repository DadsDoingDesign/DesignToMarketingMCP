import { variants, versions } from '../../db'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  variantId: z.string(),
  versionId: z.string(),
})

export const markFinalTool: ToolDefinition = {
  name: 'mark_final',
  description: 'Marks a specific version as the final output for a variant.',
  inputSchema: {
    type: 'object',
    properties: {
      variantId: {
        type: 'string',
        description: 'The variant ID',
      },
      versionId: {
        type: 'string',
        description: 'The version ID to mark as final',
      },
    },
    required: ['variantId', 'versionId'],
  },
  async execute(args) {
    const { variantId, versionId } = inputSchema.parse(args)
    
    const variant = variants.get(variantId)
    
    if (!variant) {
      throw new Error(`Variant not found: ${variantId}`)
    }

    const version = versions.get(versionId)
    
    if (!version || version.variantId !== variantId) {
      throw new Error(`Version not found or does not belong to this variant`)
    }

    // Mark as final
    variant.finalVersionId = versionId

    return {
      variantId,
      finalVersionId: versionId,
      renderUrl: version.renderUrl,
      message: 'Version marked as final. Run complete_project when all variants are finalized.',
    }
  },
}
