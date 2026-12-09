import { brand } from './brand'

export interface EmailAttachmentPayload {
  filename: string
  content?: string
  path?: string
  content_id?: string
}

export interface EmailSendPayload {
  to: string | string[]
  subject: string
  html: string
  text: string
  replyTo?: string
  tags?: { name: string; value: string }[]
  attachments?: EmailAttachmentPayload[]
}

export interface EmailDeliveryResult {
  sent: boolean
  channel: 'resend' | 'skipped' | 'error'
  id?: string
  error?: string
}

export interface DualEmailDeliveryResult {
  customer: EmailDeliveryResult
  admin: EmailDeliveryResult
  webhookSent: boolean
}

export function getPublicSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '')
  if (raw && /^https?:\/\//i.test(raw) && !/localhost|127\.0\.0\.1/i.test(raw)) {
    return raw
  }
  return brand.url
}

export function getBrandLogoUrl(): string {
  return `${getPublicSiteUrl()}/images/logo.png`
}

export function getResendFromAddress(): string {
  const rawEmail = (process.env.RESEND_FROM_EMAIL || brand.support.email).trim()
  const fromName = (process.env.RESEND_FROM_NAME || brand.name).trim()
  if (!rawEmail) {
    return `${fromName} <onboarding@resend.dev>`
  }
  if (rawEmail.includes('<') && rawEmail.includes('>')) {
    return rawEmail
  }
  return fromName ? `${fromName} <${rawEmail}>` : rawEmail
}

export function getAdminNotificationEmail(overrideEmail?: string): string {
  const candidates = [
    overrideEmail,
    process.env.WHOLESALE_NOTIFY_EMAIL,
    process.env.ADMIN_EMAIL,
    brand.support.email,
  ]
  for (const candidate of candidates) {
    const clean = (candidate || '').trim()
    if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return clean
    }
  }
  return brand.support.email
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

export async function sendResendEmail(payload: EmailSendPayload): Promise<EmailDeliveryResult> {
  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  const recipients = (Array.isArray(payload.to) ? payload.to : [payload.to])
    .map((addr) => sanitizeHeaderValue(addr))
    .filter((addr) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr))

  if (!resendKey) {
    return {
      sent: false,
      channel: 'skipped',
      error: 'RESEND_API_KEY is not configured.',
    }
  }

  if (recipients.length === 0) {
    return {
      sent: false,
      channel: 'skipped',
      error: 'No valid recipient email address provided.',
    }
  }

  try {
    const replyTo = payload.replyTo ? sanitizeHeaderValue(payload.replyTo) : ''
    const defaultReplyTo = sanitizeHeaderValue(process.env.RESEND_REPLY_TO || brand.support.email)
    const effectiveReplyTo = replyTo || defaultReplyTo

    const sendOnce = async () =>
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: getResendFromAddress(),
          to: recipients,
          ...(effectiveReplyTo ? { reply_to: effectiveReplyTo } : {}),
          subject: sanitizeHeaderValue(payload.subject),
          html: payload.html,
          text: payload.text,
          ...(payload.tags && payload.tags.length > 0 ? { tags: payload.tags } : {}),
          ...(payload.attachments && payload.attachments.length > 0
            ? { attachments: payload.attachments }
            : {}),
        }),
      })

    let res = await sendOnce()
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 650))
      res = await sendOnce()
    }

    const responseText = await res.text()
    let parsed: { id?: string; message?: string } = {}
    try {
      parsed = JSON.parse(responseText) as { id?: string; message?: string }
    } catch {
      // Non-JSON response body
    }

    if (!res.ok) {
      const errorMsg = parsed.message || responseText || `Resend HTTP ${res.status}`
      console.error(
        `[email] Resend failed (${res.status}) for ${recipients.join(',')}: ${errorMsg}`,
      )
      return {
        sent: false,
        channel: 'error',
        error: errorMsg,
      }
    }

    return {
      sent: true,
      channel: 'resend',
      id: parsed.id,
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown network error sending email'
    console.error(`[email] Network error sending to ${recipients.join(',')}: ${errorMsg}`)
    return {
      sent: false,
      channel: 'error',
      error: errorMsg,
    }
  }
}

export async function postWebhookEvent(
  eventType: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  const webhookUrl = (process.env.WHOLESALE_WEBHOOK_URL || '').trim()
  if (!webhookUrl) return false
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: eventType, ...data }),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function sendDualNotifications(options: {
  customer?: EmailSendPayload
  admin?: EmailSendPayload
  webhookEvent?: { type: string; data: Record<string, unknown> }
}): Promise<DualEmailDeliveryResult> {
  const [customerResult, adminResult, webhookSent] = await Promise.all([
    options.customer
      ? sendResendEmail(options.customer)
      : Promise.resolve<EmailDeliveryResult>({ sent: false, channel: 'skipped' }),
    options.admin
      ? sendResendEmail(options.admin)
      : Promise.resolve<EmailDeliveryResult>({ sent: false, channel: 'skipped' }),
    options.webhookEvent
      ? postWebhookEvent(options.webhookEvent.type, options.webhookEvent.data)
      : Promise.resolve(false),
  ])

  return {
    customer: customerResult,
    admin: adminResult,
    webhookSent,
  }
}
