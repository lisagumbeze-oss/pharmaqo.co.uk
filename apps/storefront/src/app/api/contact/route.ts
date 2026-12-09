import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import {
  checkInquiryRateLimit,
  createContactMessageServer,
  listContactMessagesServer,
  notifyContactParties,
  sanitizePlainText,
  updateContactMessageStatusServer,
  type ContactMessageRecord,
} from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

const VALID_CONTACT_STATUSES = new Set<ContactMessageRecord['status']>(['new', 'replied', 'closed'])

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
      { messages: await listContactMessagesServer() },
      { headers: NO_STORE_HEADERS },
    )
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load messages.'
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await req.json()) as { id?: string; status?: ContactMessageRecord['status'] }
    if (!body.id || !body.status || !VALID_CONTACT_STATUSES.has(body.status)) {
      return NextResponse.json(
        { error: 'Valid message id and status are required.' },
        { status: 400 },
      )
    }
    const updated = await updateContactMessageStatusServer(body.id, body.status)
    if (!updated) {
      return NextResponse.json({ error: 'Contact message not found.' }, { status: 404 })
    }
    return NextResponse.json({ message: updated })
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>

    // Honeypot spam trap
    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      return NextResponse.json({ ok: true, id: 'ignored' })
    }

    const ip = getClientIp(req)
    if (!checkInquiryRateLimit(`contact:${ip}`, 6, 60_000)) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a minute before sending another message.' },
        { status: 429 },
      )
    }

    const name = sanitizePlainText(body.name, 120)
    const email = sanitizePlainText(body.email, 160)
    const subject = sanitizePlainText(body.subject, 200)
    const message = sanitizePlainText(body.message, 3000)

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 })
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
    }
    if (!message || message.length < 5) {
      return NextResponse.json(
        { error: 'Please enter a brief message so our team can help you.' },
        { status: 400 },
      )
    }

    const record = await createContactMessageServer({
      name,
      email,
      subject,
      message,
    })

    const notified = await notifyContactParties(record)

    return NextResponse.json({
      ok: true,
      contactMessage: record,
      notified,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to send contact message.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
