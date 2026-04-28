import { teams, projects, generateId } from '../../db'
import type { Team, Project } from '../../store'
import { ToolDefinition } from './base'
import { z } from 'zod'

const inputSchema = z.object({
  figmaUrl: z.string().url(),
  name: z.string().optional(),
})

function extractFigmaFileKey(url: string): string | null {
  const match = url.match(/(?:file|design)\/([a-zA-Z0-9]+)/)
  return match?.[1] ?? null
}

export const createProjectTool: ToolDefinition = {
  name: 'create_project',
  description: 'Creates a new project from a Figma URL. User pastes Figma URL and optionally provides a name.',
  inputSchema: {
    type: 'object',
    properties: {
      figmaUrl: { type: 'string', description: 'The Figma file or design URL' },
      name: { type: 'string', description: 'Optional project name' },
    },
    required: ['figmaUrl'],
  },
  async execute(args) {
    const { figmaUrl, name } = inputSchema.parse(args)

    const figmaFileKey = extractFigmaFileKey(figmaUrl)
    if (!figmaFileKey) {
      throw new Error('Invalid Figma URL. Could not extract file key.')
    }

    // Get or create default team
    let team = Array.from(teams.values())[0]
    if (!team) {
      const now = new Date()
      team = { id: generateId(), name: 'Default Team', createdAt: now, updatedAt: now }
      teams.set(team.id, team)
    }

    const now = new Date()
    const project: Project = {
      id: generateId(),
      teamId: team.id,
      name: name || 'Untitled Project',
      figmaUrl,
      figmaFileKey,
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    }
    projects.set(project.id, project)

    return {
      projectId: project.id,
      name: project.name,
      figmaUrl: project.figmaUrl,
      status: project.status,
      message: `Project created. Next, run import_figma_design to extract design data.`,
    }
  },
}
