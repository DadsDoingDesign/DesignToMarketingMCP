import { variants } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const variant = variants.get(id)

  if (!variant || !variant.generatedSvg) {
    return NextResponse.json({ error: 'Variant or SVG not found' }, { status: 404 })
  }

  try {
    const svgBuffer = Buffer.from(variant.generatedSvg, 'utf-8')
    const pngBuffer = await sharp(svgBuffer)
      .resize(variant.width, variant.height, { fit: 'contain' })
      .png()
      .toBuffer()

    return new NextResponse(new Uint8Array(pngBuffer), {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  } catch (error) {
    console.error('Render error:', error)
    return NextResponse.json({ error: 'Failed to render SVG' }, { status: 500 })
  }
}
