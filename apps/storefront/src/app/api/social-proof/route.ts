import { NextResponse } from 'next/server'
import { brand } from '@/lib/brand'
import { checkInquiryRateLimit, getPublicSocialProofFeedServer } from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown'
  return req.headers.get('x-real-ip') || 'unknown'
}

export async function GET(req: Request) {
  const ip = getClientIp(req)
  if (!checkInquiryRateLimit(`sp:${ip}`, 60, 60_000)) {
    return NextResponse.json({ enabled: false, notices: [] }, { status: 429 })
  }

  const origin = req.headers.get('origin')
  const allowedOrigins = new Set([
    brand.url,
    'https://www.pharmaqo.co.uk',
    'http://localhost:3000',
    'http://localhost:4153',
  ])

  const headers: Record<string, string> = {
    'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
  }
  if (origin && allowedOrigins.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Vary'] = 'Origin'
  }

  try {
    const feed = await getPublicSocialProofFeedServer()
    return NextResponse.json(feed, { headers })
  } catch {
    return NextResponse.json({ enabled: false, mode: 'disabled', notices: [] }, { status: 200 })
  }
}
