import { NextResponse } from 'next/server'
import { checkInquiryRateLimit, sendWholesaleInvoiceEmailServer } from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown'
  return req.headers.get('x-real-ip') || 'unknown'
}

interface InvoiceRequestBody {
  recipientEmail?: string
  customerName?: string
  companyName?: string
  notes?: string
  items?: { productId: string; variant?: string; quantity: number }[]
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req)
    if (!checkInquiryRateLimit(`inv:${ip}`, 10, 60_000)) {
      return NextResponse.json(
        { error: 'Too many invoice requests. Please wait a minute before trying again.' },
        { status: 429 },
      )
    }

    const body = (await req.json()) as InvoiceRequestBody
    const email = (body.recipientEmail || '').trim()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid recipient email address.' },
        { status: 400 },
      )
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one product before emailing an invoice.' },
        { status: 400 },
      )
    }

    const result = await sendWholesaleInvoiceEmailServer({
      recipientEmail: email,
      customerName: body.customerName,
      companyName: body.companyName,
      notes: body.notes,
      items: body.items,
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json(
      {
        ok: true,
        reference: result.invoice.reference,
        invoice: result.invoice,
        delivery: result.delivery,
      },
      {
        headers: {
          'X-Robots-Tag': 'noindex, nofollow',
        },
      },
    )
  } catch {
    return NextResponse.json({ error: 'Failed to generate and email invoice.' }, { status: 400 })
  }
}
