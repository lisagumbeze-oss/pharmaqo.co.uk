import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import {
  checkInquiryRateLimit,
  createWholesaleInquiryServer,
  getWholesaleSettingsServer,
  listWholesaleInquiriesServer,
  notifyOwnerOfInquiry,
  sanitizePlainText,
  updateInquiryStatusServer,
  type WholesaleInquiryRecord,
} from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

const VALID_INQUIRY_STATUSES = new Set<WholesaleInquiryRecord['status']>([
  'new',
  'contacted',
  'quoted',
  'closed',
])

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
    const inquiries = await listWholesaleInquiriesServer()
    return NextResponse.json({ inquiries }, { headers: NO_STORE_HEADERS })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load inquiries.'
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await req.json()) as { id?: string; status?: WholesaleInquiryRecord['status'] }
    if (!body.id || !body.status || !VALID_INQUIRY_STATUSES.has(body.status)) {
      return NextResponse.json(
        { error: 'Valid inquiry id and status are required.' },
        { status: 400 },
      )
    }
    const updated = await updateInquiryStatusServer(body.id, body.status)
    if (!updated) {
      return NextResponse.json({ error: 'Inquiry not found.' }, { status: 404 })
    }
    return NextResponse.json({ inquiry: updated })
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>

    // Honeypot spam trap: bots filling hidden company_website get silent 200 without storing
    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      return NextResponse.json({ ok: true, id: 'ignored' })
    }

    const ip = getClientIp(req)
    if (!checkInquiryRateLimit(ip, 5, 60_000)) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a minute before submitting again.' },
        { status: 429 },
      )
    }

    const name = sanitizePlainText(body.name, 120)
    const email = sanitizePlainText(body.email, 160)
    const phone = sanitizePlainText(body.phone, 40)
    const productInterest = sanitizePlainText(body.productInterest, 200)
    const message = sanitizePlainText(body.message, 2000)
    const estimatedQuantityRaw = Number(body.estimatedQuantity)
    const estimatedQuantity = Number.isFinite(estimatedQuantityRaw)
      ? Math.max(1, Math.min(1000000, Math.floor(estimatedQuantityRaw)))
      : 500

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 })
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }
    if (!message || message.length < 5) {
      return NextResponse.json(
        { error: 'Please provide brief details about your bulk order inquiry.' },
        { status: 400 },
      )
    }

    const record = await createWholesaleInquiryServer({
      name,
      email,
      phone,
      productInterest,
      estimatedQuantity,
      message,
    })

    const settings = await getWholesaleSettingsServer()
    const notifyResult = await notifyOwnerOfInquiry(record, settings.notificationEmail)

    return NextResponse.json({
      ok: true,
      inquiry: record,
      notified: notifyResult,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to submit wholesale inquiry.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
