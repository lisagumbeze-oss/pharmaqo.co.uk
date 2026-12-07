import { NextResponse } from 'next/server'
import {
  checkInquiryRateLimit,
  createWholesaleInquiryServer,
  getWholesaleSettingsServer,
  listWholesaleInquiriesServer,
  notifyOwnerOfInquiry,
  sanitizePlainText,
} from '@/lib/wholesale-server'

function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown'
  return req.headers.get('x-real-ip') || 'unknown'
}

export async function GET() {
  const inquiries = listWholesaleInquiriesServer()
  return NextResponse.json({ inquiries })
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

    const record = createWholesaleInquiryServer({
      name,
      email,
      phone,
      productInterest,
      estimatedQuantity,
      message,
    })

    const settings = getWholesaleSettingsServer()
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
