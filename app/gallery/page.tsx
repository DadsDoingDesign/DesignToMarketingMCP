import { readdirSync, existsSync, statSync } from 'fs'
import { join } from 'path'
import sharp from 'sharp'

export const dynamic = 'force-dynamic'

// Map pixel dimensions to a human-readable format name
const DIMENSION_NAMES: Record<string, string> = {
  '1080x1080': 'Instagram Post',
  '1080x1920': 'Instagram Story',
  '1200x675':  'Twitter / X Post',
  '1200x627':  'LinkedIn Post',
  '1200x630':  'Facebook Post',
  '600x200':   'Email Header',
  '1920x600':  'Web Hero',
  '300x250':   'Display Ad — Medium Rectangle',
  '728x90':    'Display Ad — Leaderboard',
  '970x250':   'Display Ad — Billboard',
  '160x600':   'Display Ad — Skyscraper',
}

const FORMAT_LABELS: Record<string, string> = {
  png1x: 'PNG 1×',
  png2x: 'PNG 2×',
  png3x: 'PNG 3×',
  jpg1x: 'JPG 1×',
  jpg2x: 'JPG 2×',
  'source.svg': 'SVG',
}

function formatTimestamp(date: Date): string {
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

interface VariantCard {
  variantId: string
  previewUrl: string | null
  title: string
  createdAt: string
  finals: { label: string; url: string }[]
}

interface ProjectGroup {
  projectId: string
  variants: VariantCard[]
}

async function readAssetsFromDisk(): Promise<ProjectGroup[]> {
  const finalsRoot = join(process.cwd(), 'public', 'assets', 'finals')
  const variantsRoot = join(process.cwd(), 'public', 'assets', 'variants')
  const groups: ProjectGroup[] = []

  if (!existsSync(finalsRoot)) return groups

  for (const projectId of readdirSync(finalsRoot)) {
    const projectPath = join(finalsRoot, projectId)
    const variantDirs = readdirSync(projectPath)
    const variantCards: VariantCard[] = []

    for (const variantId of variantDirs) {
      const finalDir = join(projectPath, variantId)
      const files = readdirSync(finalDir)

      // Pick the largest png1x as the canonical preview (most recent / highest quality)
      const png1xFiles = files
        .filter(f => f.startsWith('png1x'))
        .map(f => ({ f, size: statSync(join(finalDir, f)).size }))
        .sort((a, b) => b.size - a.size)

      const bestPng1x = png1xFiles[0]?.f ?? null
      const previewFallbackDir = join(variantsRoot, variantId)
      let previewUrl: string | null = null
      let createdAt = 'Unknown'
      let title = 'Unknown Format'

      if (bestPng1x) {
        const absPath = join(finalDir, bestPng1x)
        previewUrl = `/assets/finals/${projectId}/${variantId}/${bestPng1x}`
        createdAt = formatTimestamp(statSync(absPath).mtime)

        // Read actual image dimensions to name the format
        try {
          const meta = await sharp(absPath).metadata()
          const key = `${meta.width}x${meta.height}`
          title = DIMENSION_NAMES[key] ?? `${meta.width} × ${meta.height}`
        } catch {
          title = bestPng1x.replace(/-[a-f0-9-]{36}\.png$/, '')
        }
      } else if (existsSync(previewFallbackDir)) {
        const pf = readdirSync(previewFallbackDir).find(f => f.endsWith('.png'))
        if (pf) {
          previewUrl = `/assets/variants/${variantId}/${pf}`
          createdAt = formatTimestamp(statSync(join(previewFallbackDir, pf)).mtime)
        }
      }

      // Build download list — deduplicate by format prefix, keep largest file per prefix
      const prefixes = ['png1x', 'png2x', 'png3x', 'jpg1x', 'jpg2x']
      const finals: { label: string; url: string }[] = []

      for (const prefix of prefixes) {
        const candidates = files
          .filter(f => f.startsWith(prefix))
          .map(f => ({ f, size: statSync(join(finalDir, f)).size }))
          .sort((a, b) => b.size - a.size)
        if (candidates[0]) {
          finals.push({
            label: prefix,
            url: `/assets/finals/${projectId}/${variantId}/${candidates[0].f}`,
          })
        }
      }

      const svgFile = files
        .filter(f => f.startsWith('source') && f.endsWith('.svg'))
        .map(f => ({ f, size: statSync(join(finalDir, f)).size }))
        .sort((a, b) => b.size - a.size)[0]?.f
      if (svgFile) {
        finals.push({ label: 'source.svg', url: `/assets/finals/${projectId}/${variantId}/${svgFile}` })
      }

      variantCards.push({ variantId, previewUrl, title, createdAt, finals })
    }

    if (variantCards.length > 0) groups.push({ projectId, variants: variantCards })
  }

  return groups
}

export default async function GalleryPage() {
  const groups = await readAssetsFromDisk()
  const total = groups.reduce((n, g) => n + g.variants.length, 0)

  if (total === 0) {
    return (
      <main className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-400 text-lg mb-2">No assets found on disk.</p>
          <p className="text-gray-600 text-sm">Run the pipeline to generate assets.</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gray-950 py-12 px-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-1">Design to Marketing</h1>
        <p className="text-gray-400 mb-10 text-sm">{total} exported assets</p>

        {groups.map(({ projectId, variants }) => (
          <section key={projectId} className="mb-16">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {variants.map((v) => (
                <div key={v.variantId} className="bg-gray-900 rounded-xl overflow-hidden border border-gray-800 hover:border-gray-700 transition-colors">
                  <div className="bg-gray-800 flex items-center justify-center overflow-hidden" style={{ height: '220px' }}>
                    {v.previewUrl
                      ? <img src={v.previewUrl} alt={v.title} className="max-h-full max-w-full object-contain" />
                      : <span className="text-gray-600 text-sm">No preview</span>
                    }
                  </div>
                  <div className="p-4">
                    <p className="text-white font-semibold text-sm">{v.title}</p>
                    <p className="text-gray-500 text-xs mt-0.5 mb-3">{v.createdAt}</p>
                    <div className="flex flex-wrap gap-2">
                      {v.finals.map(f => {
                        const display = FORMAT_LABELS[f.label] ?? f.label
                        return (
                          <a
                            key={f.url}
                            href={f.url}
                            download
                            className="text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white px-2 py-1 rounded transition-colors"
                          >
                            ↓ {display}
                          </a>
                        )
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}
