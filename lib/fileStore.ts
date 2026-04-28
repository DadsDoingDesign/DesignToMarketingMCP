// Local file storage for assets
import { promises as fs } from 'fs'
import { join } from 'path'

const ASSETS_DIR = join(process.cwd(), 'public', 'assets')

// Ensure assets directory exists
async function ensureDir(dir: string) {
  try {
    await fs.mkdir(dir, { recursive: true })
  } catch {
    // Directory already exists
  }
}

// Save buffer to local file and return URL
export async function saveFile(
  buffer: Buffer | string,
  filename: string,
  contentType: string
): Promise<string> {
  await ensureDir(ASSETS_DIR)
  
  const filepath = join(ASSETS_DIR, filename)
  await ensureDir(join(filepath, '..'))
  
  if (typeof buffer === 'string') {
    await fs.writeFile(filepath, buffer, 'utf-8')
  } else {
    await fs.writeFile(filepath, buffer)
  }
  
  // Return public URL
  return `/assets/${filename}`
}

// Read file from local storage
export async function readFile(filename: string): Promise<Buffer> {
  const filepath = join(ASSETS_DIR, filename)
  return fs.readFile(filepath)
}

// Check if file exists
export async function fileExists(filename: string): Promise<boolean> {
  try {
    await fs.access(join(ASSETS_DIR, filename))
    return true
  } catch {
    return false
  }
}
