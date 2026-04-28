import sharp from 'sharp'
import { writeFileSync } from 'fs'

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
  <rect width="400" height="400" fill="#1A1A2E"/>
  <text x="200" y="200" font-family="sans-serif" font-size="40" fill="white" text-anchor="middle">Hello Test</text>
</svg>`

const buf = Buffer.from(svg)

try {
  const png = await sharp(buf).flatten({ background: '#1A1A2E' }).png().toBuffer()
  writeFileSync('/tmp/test-sharp.png', png)
  console.log('✅ Sharp OK — PNG size:', png.length, 'bytes')
} catch (e) {
  console.error('❌ Sharp error:', e)

  // Try without flatten
  try {
    const png2 = await sharp(buf).png().toBuffer()
    writeFileSync('/tmp/test-sharp2.png', png2)
    console.log('✅ Sharp (no flatten) OK — PNG size:', png2.length)
  } catch (e2) {
    console.error('❌ Sharp (no flatten) error:', e2)
  }
}
