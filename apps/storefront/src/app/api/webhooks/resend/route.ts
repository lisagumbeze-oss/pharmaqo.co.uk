import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { updateEmailDeliveryFromWebhookServer } from '@/lib/order-updates'

export const dynamic = 'force-dynamic'

function verifyResendWebhookSignature(rawBody: string, req: Request): boolean {
  const secret = (process.env.RESEND_WEBHOOK_SECRET || '').trim()
  if (!secret) return true // Allow when webhook secret is not yet configured

  const svixId = req.headers.get('svix-id') || ''
  const svixTimestamp = req.headers.get('svix-timestamp') || ''
  const svixSignature = req.headers.get('svix-signature') || ''
  if (!svixId || !svixTimestamp || !svixSignature) return false

  const cleanedSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret
  const secretBytes = Buffer.from(cleanedSecret, 'base64')
  const signedPayload = `${svixId}.${svixTimestamp}.${rawBody}`
  const expected = crypto.createHmac('sha256', secretBytes).update(signedPayload).digest('base64')

  const signatures = svixSignature.split(' ').map((s) => s.replace(/^v1,/, ''))
  return signatures.some((sig) => sig === expected)
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text()
    if (!verifyResendWebhookSignature(rawBody, req)) {
      return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 })
    }

    const event = JSON.parse(rawBody) as {
      type?: string
      data?: {
        email_id?: string
        bounce?: { message?: string }
      }
    }

    const emailId = event.data?.email_id
    if (
      emailId &&
      (event.type === 'email.delivered' ||
        event.type === 'email.bounced' ||
        event.type === 'email.complained')
    ) {
      await updateEmailDeliveryFromWebhookServer({
        resendEmailId: emailId,
        eventType: event.type,
        bounceReason: event.data?.bounce?.message,
      })
    }

    return NextResponse.json({ received: true })
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 })
  }
}
