import { projects } from '../../db'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  projectId: z.string(),
})

export const getDesignContextTool: ToolDefinition = {
  name: 'get_design_context',
  description: 'Returns extracted design content for Claude to review: colors, fonts, text segments, and images.',
  inputSchema: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'The project ID',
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
    
    if (project.status !== 'READY' && project.status !== 'CONFIRMED' && project.status !== 'GENERATING') {
      throw new Error('Project design has not been imported yet. Run import_figma_design first.')
    }

    const textNodes = (project.textNodes as Array<{ id: string; name: string; text: string; fontSize?: number }>) || []
    
    // Analyze and categorize text nodes
    const segments = {
      headline: textNodes.find(t => 
        t.name.toLowerCase().includes('headline') || 
        t.name.toLowerCase().includes('title') ||
        t.name.toLowerCase().includes('heading') ||
        (t.fontSize && t.fontSize > 24)
      ),
      body: textNodes.find(t => 
        t.name.toLowerCase().includes('body') || 
        t.name.toLowerCase().includes('description') ||
        t.name.toLowerCase().includes('content') ||
        (t.fontSize && t.fontSize >= 12 && t.fontSize <= 20)
      ),
      subhead: textNodes.find(t => 
        t.name.toLowerCase().includes('subhead') || 
        t.name.toLowerCase().includes('subtitle') ||
        (t.fontSize && t.fontSize > 18 && t.fontSize <= 24)
      ),
      cta: textNodes.find(t => 
        t.name.toLowerCase().includes('cta') || 
        t.name.toLowerCase().includes('button') ||
        t.name.toLowerCase().includes('action')
      ),
    }

    const colors = (project.colors as string[]) || []
    const fonts = (project.fonts as string[]) || []

    return {
      projectId,
      name: project.name,
      contentSegments: {
        headline: segments.headline || textNodes[0] || null,
        body: segments.body || textNodes[1] || null,
        subhead: segments.subhead || textNodes[2] || null,
        cta: segments.cta || null,
        allTextNodes: textNodes.slice(0, 20),
      },
      colors,
      fonts,
      assetUrls: {
        // Placeholder for when we add image extraction
        primaryImage: null,
        logo: null,
      },
      analysisNotes: [
        `Found ${textNodes.length} text elements`,
        `Color palette: ${colors.length} colors`,
        `Fonts used: ${fonts.join(', ')}`,
        segments.headline ? `Likely headline: "${segments.headline.text?.substring(0, 50)}..."` : 'No clear headline found',
        segments.body ? `Likely body: "${segments.body.text?.substring(0, 50)}..."` : 'No clear body text found',
      ],
      nextStep: 'Run confirm_segments to map content segments, then list_presets to see available output formats.',
    }
  },
}
