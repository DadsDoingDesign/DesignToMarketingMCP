// In-memory data store for local testing
// All data is lost on server restart - perfect for testing

export interface Team {
  id: string
  name: string
  createdAt: Date
  updatedAt: Date
}

export interface Project {
  id: string
  teamId: string
  name: string
  figmaUrl: string
  figmaFileKey?: string
  figmaContext?: string
  status: 'DRAFT' | 'IMPORTING' | 'READY' | 'CONFIRMED' | 'GENERATING' | 'COMPLETE' | 'ERROR'
  colors?: unknown
  fonts?: unknown
  textNodes?: unknown
  segments?: unknown
  createdAt: Date
  updatedAt: Date
}

export interface ExportBatch {
  id: string
  projectId: string
  name?: string
  createdAt: Date
  updatedAt: Date
}

export interface ContentRecord {
  id: string
  batchId: string
  headline?: string
  body?: string
  subhead?: string
  logoUrl?: string
  primaryImageUrl?: string
  createdAt: Date
  updatedAt: Date
}

export interface ExportPreset {
  id: string
  isSystem: boolean
  category: 'SOCIAL' | 'DIGITAL' | 'PRINT'
  name: string
  width: number
  height: number
  unit: string
  dpi?: number
  createdAt: Date
  updatedAt: Date
}

export interface Variant {
  id: string
  batchId: string
  name: string
  presetId: string
  width: number
  height: number
  unit: string
  generatedSvg?: string
  renderUrl?: string
  finalVersionId?: string
  createdAt: Date
  updatedAt: Date
}

export interface Version {
  id: string
  variantId: string
  svgSnapshot: string
  contentSnapshot?: unknown
  editorName?: string
  editorEmail?: string
  note?: string
  renderUrl?: string
  png1xUrl?: string
  png2xUrl?: string
  png3xUrl?: string
  jpg1xUrl?: string
  jpg2xUrl?: string
  svgUrl?: string
  pdfUrl?: string
  createdAt: Date
}

// In-memory stores
export const teams = new Map<string, Team>()
export const projects = new Map<string, Project>()
export const batches = new Map<string, ExportBatch>()
export const contentRecords = new Map<string, ContentRecord>()
export const presets = new Map<string, ExportPreset>()
export const variants = new Map<string, Variant>()
export const versions = new Map<string, Version>()

// Helper functions
export function generateId(): string {
  return crypto.randomUUID()
}

export function getProjectWithRelations(projectId: string) {
  const project = projects.get(projectId)
  if (!project) return null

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

  return { ...project, exportBatches: projectBatches }
}

export function getVariantWithRelations(variantId: string) {
  const variant = variants.get(variantId)
  if (!variant) return null

  const preset = presets.get(variant.presetId)
  const variantVersions = Array.from(versions.values())
    .filter(v => v.variantId === variantId)
  const finalVersion = variant.finalVersionId ? versions.get(variant.finalVersionId) : null

  return {
    ...variant,
    preset,
    versions: variantVersions,
    finalVersion,
  }
}

// Initialize built-in presets
export function initializePresets() {
  if (presets.size > 0) return

  const builtInPresets: Omit<ExportPreset, 'id' | 'createdAt' | 'updatedAt'>[] = [
    // Social
    { isSystem: true, category: 'SOCIAL', name: 'Instagram Post', width: 1080, height: 1080, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'SOCIAL', name: 'Instagram Story', width: 1080, height: 1920, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'SOCIAL', name: 'Twitter/X Post', width: 1200, height: 675, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'SOCIAL', name: 'LinkedIn Post', width: 1200, height: 627, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'SOCIAL', name: 'Facebook Post', width: 1200, height: 630, unit: 'px', dpi: 72 },
    // Digital
    { isSystem: true, category: 'DIGITAL', name: 'Email Header', width: 600, height: 200, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'DIGITAL', name: 'Web Hero', width: 1920, height: 600, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'DIGITAL', name: 'Display Ad - Medium Rectangle', width: 300, height: 250, unit: 'px', dpi: 72 },
    { isSystem: true, category: 'DIGITAL', name: 'Display Ad - Leaderboard', width: 728, height: 90, unit: 'px', dpi: 72 },
    // Print
    { isSystem: true, category: 'PRINT', name: 'Business Card', width: 3.5, height: 2, unit: 'in', dpi: 300 },
    { isSystem: true, category: 'PRINT', name: 'Flyer (US Letter)', width: 8.5, height: 11, unit: 'in', dpi: 300 },
    { isSystem: true, category: 'PRINT', name: 'Poster (A3)', width: 11.7, height: 16.5, unit: 'in', dpi: 300 },
  ]

  const now = new Date()
  for (const preset of builtInPresets) {
    const id = generateId()
    presets.set(id, { ...preset, id, createdAt: now, updatedAt: now })
  }
}

// Initialize on load
initializePresets()
