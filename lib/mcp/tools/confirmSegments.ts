import { projects } from '../../db'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  projectId: z.string(),
  segments: z.object({
    headline: z.string().optional(),
    body: z.string().optional(),
    subhead: z.string().optional(),
    logo: z.string().optional(),
    primaryImage: z.string().optional(),
  }),
})

export const confirmSegmentsTool: ToolDefinition = {
  name: 'confirm_segments',
  description: 'Confirms the content segment mapping (headline, body, logo, image) for the design.',
  inputSchema: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'The project ID',
      },
      segments: {
        type: 'object',
        properties: {
          headline: { type: 'string', description: 'The headline text' },
          body: { type: 'string', description: 'The body text' },
          subhead: { type: 'string', description: 'The subhead text (optional)' },
          logo: { type: 'string', description: 'Logo URL or text (optional)' },
          primaryImage: { type: 'string', description: 'Primary image URL (optional)' },
        },
      },
    },
    required: ['projectId', 'segments'],
  },
  async execute(args) {
    const { projectId, segments } = inputSchema.parse(args)
    
    const project = projects.get(projectId)
    
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }

    project.segments = segments
    project.status = 'CONFIRMED'

    const segmentSummary = {
      headline: segments.headline ? `"${segments.headline.substring(0, 60)}${segments.headline.length > 60 ? '...' : ''}"` : 'Not set',
      body: segments.body ? `"${segments.body.substring(0, 60)}${segments.body.length > 60 ? '...' : ''}"` : 'Not set',
      subhead: segments.subhead ? `"${segments.subhead.substring(0, 60)}${segments.subhead.length > 60 ? '...' : ''}"` : 'Not set',
      logo: segments.logo || 'Not set',
      primaryImage: segments.primaryImage || 'Not set',
    }

    return {
      confirmed: true,
      projectId,
      segmentSummary,
      message: 'Segments confirmed. Next, run list_presets to see available output formats.',
    }
  },
}
