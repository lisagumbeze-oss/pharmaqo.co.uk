import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import {
  checkInquiryRateLimit,
  listNewsletterSubscribersServer,
  notifyNewsletterParties,
  sanitizePlainText,
  subscribeNewsletterServer,
} from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown'
  return req.headers.get('x-real-ip') || 'unknown'
}

export async function GET() {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
  }
  try {
    return NextResponse.json(
      { subscribers: await listNewsletterSubscribersServer() },
      { headers: NO_STORE_HEADERS },
    )
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load subscribers.'
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>

    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      return NextResponse.json({ ok: true, id: 'ignored' })
    }

    const ip = getClientIp(req)
    if (!checkInquiryRateLimit(`newsletter:${ip}`, 6, 60_000)) {
      return NextResponse.json(
        { error: 'Too many signup attempts. Please wait a minute and try again.' },
        { status: 429 },
      )
    }

    const email = sanitizePlainText(body.email, 160).toLowerCase()
    const source = sanitizePlainText(body.source, 60) || 'homepage'

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }

    const { subscriber, alreadySubscribed, total } = await subscribeNewsletterServer(email, source)

    const notified = alreadySubscribed ? null : await notifyNewsletterParties(subscriber, total)

    return NextResponse.json({
      ok: true,
      subscriber,
      alreadySubscribed,
      totalSubscribers: total,
      notified,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to subscribe right now.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
