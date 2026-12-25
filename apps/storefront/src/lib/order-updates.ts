import crypto from 'node:crypto'
import { brand } from './brand'
import { getPublicSiteUrl, sendResendEmail, type EmailAttachmentPayload } from './email-service'
import {
  buildOrderLineItemsHtml,
  DISPLAY_FONT_STACK,
  escapeHtml,
  FONT_STACK,
  formatOrderLinesText,
  renderButton,
  renderEmailLayout,
  type RenderedEmailTemplate,
} from './email-templates'
import { products, getProductByHandle } from './data'
import { getPgPool, ensureStoreTables } from './store-db'
import { formatWholesalePrice } from './wholesale'
import { buildWholesaleInvoiceData, buildWholesaleInvoicePdfBytes } from './wholesale-invoice'
import {
  getOrderByIdServer,
  getWholesaleSettingsServer,
  saveOrderRecordServer,
  updateOrderServer,
  type OrderStatus,
  type WholesaleOrderRecord,
} from './wholesale-server'

export type OrderUpdateType = 'payment' | 'tracking' | 'message' | 'request'

export type OrderUpdateSubtype =
  | 'payment_instructions'
  | 'payment_reminder'
  | 'payment_received'
  | 'shipped'
  | 'out_for_delivery'
  | 'pickup_ready'
  | 'delivery_delay'
  | 'delivered'
  | 'custom_message'
  | 'info_request'

export interface CarrierConfig {
  id: string
  name: string
  trackingUrlPattern?: string
}

export const CONFIGURED_CARRIERS: CarrierConfig[] = [
  {
    id: 'royal_mail',
    name: 'Royal Mail Tracked 48',
    trackingUrlPattern: 'https://www.royalmail.com/track-your-item#/tracking-results/{tracking}',
  },
  {
    id: 'dpd_uk',
    name: 'DPD Next Day',
    trackingUrlPattern: 'https://track.dpd.co.uk/parcels/{tracking}',
  },
  {
    id: 'dpd_eu',
    name: 'DPD Europe',
    trackingUrlPattern: 'https://www.dpd.com/gb/en/receiving/track/?parcelNumber={tracking}',
  },
  {
    id: 'dhl_express',
    name: 'DHL Express',
    trackingUrlPattern: 'https://www.dhl.com/gb-en/home/tracking.html?tracking-id={tracking}',
  },
  {
    id: 'international_tracked',
    name: 'International Tracked',
    trackingUrlPattern: 'https://www.royalmail.com/track-your-item#/tracking-results/{tracking}',
  },
  { id: 'other', name: 'Other Carrier' },
]

export function buildCarrierTrackingUrl(carrierIdOrName: string, trackingNumber: string): string {
  const cleanTracking = trackingNumber.trim()
  if (!cleanTracking) return ''
  const carrier = CONFIGURED_CARRIERS.find(
    (c) => c.id === carrierIdOrName || c.name.toLowerCase() === carrierIdOrName.toLowerCase(),
  )
  if (!carrier?.trackingUrlPattern) return ''
  return carrier.trackingUrlPattern.replace('{tracking}', encodeURIComponent(cleanTracking))
}

export interface OrderUpdateAttachmentInput {
  filename: string
  mimeType: string
  base64Content: string
}

export interface OrderUpdateAttachmentMeta {
  filename: string
  mimeType: string
  sizeBytes: number
}

export interface OrderUpdateFields {
  // Payment fields
  paymentMethod?: string
  bankName?: string
  accountName?: string
  accountNumber?: string
  sortCodeOrIban?: string
  paymentReference?: string
  dueDate?: string
  instructions?: string
  proofMethod?: string

  // Tracking fields
  carrier?: string
  trackingNumber?: string
  trackingUrl?: string
  shippedDate?: string
  estimatedDelivery?: string
  shippedItemKeys?: string[]
  pickupLocation?: string
  pickupHours?: string
  delayReason?: string

  // Custom message fields
  headline?: string
  richBodyHtml?: string
  ctaLabel?: string
  ctaUrl?: string

  // Request info fields
  neededItem?: string
  question?: string
  deadline?: string
}

export interface OrderUpdateDraftInput {
  orderId: string
  updateId: string
  type: OrderUpdateType
  subtype: OrderUpdateSubtype
  subject?: string
  note?: string
  fields: OrderUpdateFields
  linkedStatus?: OrderStatus | null
  copyToAdmin?: boolean
  attachOrderInvoicePdf?: boolean
  attachments?: OrderUpdateAttachmentInput[]
  allowPaidOverride?: boolean
  allowDuplicateOverride?: boolean
}

export interface OrderUpdateRecord {
  id: string
  orderId: string
  adminUserEmail: string
  type: OrderUpdateType
  subtype: OrderUpdateSubtype
  structuredFields: OrderUpdateFields
  note: string
  subject: string
  recipient: string
  attachments: OrderUpdateAttachmentMeta[]
  linkedStatusChange: OrderStatus | null
  copyToAdmin: boolean
  renderedHtmlHash: string
  renderedHtml: string
  renderedText: string
  status: 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed' | 'skipped'
  resendEmailId: string | null
  lastError: string | null
  isTest?: boolean
  createdAt: string
}

export interface EmailTimelineEntry {
  id: string
  source: 'manual' | 'automatic'
  type: string
  subtype: string
  subject: string
  recipient: string
  adminUserEmail?: string
  status: string
  resendEmailId?: string | null
  lastError?: string | null
  attachments?: OrderUpdateAttachmentMeta[]
  linkedStatusChange?: OrderStatus | null
  renderedHtml?: string
  renderedText?: string
  createdAt: string
}

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_TOTAL_ATTACHMENT_BYTES = 10 * 1024 * 1024 // 10 MB
const MAX_SENDS_PER_ORDER_PER_HOUR = 10
const MAX_SENDS_PER_ADMIN_PER_HOUR = 60

const orderRateBuckets = new Map<string, number[]>()
const adminRateBuckets = new Map<string, number[]>()
const sentUpdateIds = new Set<string>()
const fileUpdatesFallback: OrderUpdateRecord[] = []
const fileEmailLogsFallback: EmailTimelineEntry[] = []

function getPreviewSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    'pharmaqo-order-update-preview-fallback'
  )
}

export function sanitizeFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 ._-]/g, '_').trim()
  return cleaned.slice(0, 120) || 'attachment.pdf'
}

export function validateHttpsUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'https:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function sanitizeRichTextHtml(rawHtml: string): string {
  const input = String(rawHtml || '').slice(0, 8000)
  // Strip dangerous tags and their contents first
  let clean = input
    .replace(
      /<(script|style|iframe|object|embed|form|input|textarea|select)\b[^>]*>[\s\S]*?<\/\1>/gi,
      '',
    )
    .replace(/<(script|style|iframe|object|embed|form|input|textarea|select)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')

  // Allowlist safe tags only: p, br, strong, b, em, i, ul, ol, li, a
  clean = clean.replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?>/g, (full, tagName: string, attrs = '') => {
    const tag = tagName.toLowerCase()
    const isClosing = full.startsWith('</')
    if (tag === 'br') return '<br />'
    if (['p', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li'].includes(tag)) {
      return isClosing ? `</${tag}>` : `<${tag}>`
    }
    if (tag === 'a') {
      if (isClosing) return '</a>'
      const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
      const href = validateHttpsUrl(hrefMatch?.[1] || hrefMatch?.[2] || '')
      if (!href) return ''
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:${brand.colors.accent};text-decoration:underline;">`
    }
    return ''
  })

  return clean.trim() || '<p>Please review the update below regarding your order.</p>'
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function validateAttachmentMagicBytes(
  att: OrderUpdateAttachmentInput,
):
  | { ok: true; payload: EmailAttachmentPayload; meta: OrderUpdateAttachmentMeta }
  | { ok: false; error: string } {
  const cleanName = sanitizeFilename(att.filename)
  const buf = Buffer.from(att.base64Content || '', 'base64')
  if (buf.length === 0) {
    return { ok: false, error: `Attachment "${cleanName}" is empty.` }
  }
  if (buf.length > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: `Attachment "${cleanName}" exceeds the 5 MB per-file limit.` }
  }

  const isPdf = buf.subarray(0, 5).toString('ascii') === '%PDF-'
  const isPng =
    buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff

  if (!isPdf && !isPng && !isJpg) {
    return {
      ok: false,
      error: `Attachment "${cleanName}" failed magic-byte validation. Only genuine PDF, PNG, and JPG files are allowed.`,
    }
  }

  const detectedMime = isPdf ? 'application/pdf' : isPng ? 'image/png' : 'image/jpeg'
  return {
    ok: true,
    payload: {
      filename: cleanName,
      content: buf.toString('base64'),
    },
    meta: {
      filename: cleanName,
      mimeType: detectedMime,
      sizeBytes: buf.length,
    },
  }
}

export function getDefaultSubjectForUpdate(type: OrderUpdateType, orderReference: string): string {
  switch (type) {
    case 'payment':
      return `Payment details for your order ${orderReference}`
    case 'tracking':
      return `Your order ${orderReference} has shipped: tracking inside`
    case 'request':
      return `Action needed: please confirm your details for order ${orderReference}`
    case 'message':
    default:
      return `An update on your order ${orderReference}`
  }
}

export async function renderOrderUpdateEmail(params: {
  order: WholesaleOrderRecord
  input: OrderUpdateDraftInput
}): Promise<{
  template: RenderedEmailTemplate
  renderedHtmlHash: string
  warnings: string[]
  blocks: string[]
  sanitizedFields: OrderUpdateFields
}> {
  const { order, input } = params
  const config = await getWholesaleSettingsServer()
  const siteUrl = getPublicSiteUrl()
  const warnings: string[] = []
  const blocks: string[] = []

  const note = String(input.note || '')
    .trim()
    .slice(0, 1000)
  const subject =
    (input.subject || '').trim().slice(0, 160) ||
    getDefaultSubjectForUpdate(input.type, order.reference)
  const totalFormatted = formatWholesalePrice(order.totalMinor, config)
  const fields: OrderUpdateFields = { ...(input.fields || {}) }

  // Business-rule warnings and blocks
  if (order.emailBounced) {
    blocks.push(
      `Recipient email (${order.customerEmail}) previously hard-bounced${order.emailBounceReason ? `: ${order.emailBounceReason}` : ''}. Contact the customer via phone or WhatsApp instead.`,
    )
  }
  if (input.type === 'payment' && order.status === 'paid' && !input.allowPaidOverride) {
    warnings.push('This order is already marked as Paid. Confirm before sending payment details.')
  }
  if (
    input.type === 'tracking' &&
    (order.status === 'cancelled' || order.status === 'pending_payment')
  ) {
    warnings.push(
      `Order status is currently "${order.status}". Verify payment/order state before sending tracking details.`,
    )
  }

  // Bank-detail validation & mismatch warning
  if (input.type === 'payment') {
    if (fields.accountNumber && !/^\d{6,18}$/.test(fields.accountNumber.replace(/\s+/g, ''))) {
      blocks.push('Account number must contain 6 to 18 digits only.')
    }
    const lastBank = order.paymentInstructionsSent?.accountNumber
    if (
      lastBank &&
      fields.accountNumber &&
      fields.accountNumber.replace(/\s+/g, '') !== lastBank.replace(/\s+/g, '')
    ) {
      warnings.push('Details differ from the last payment details sent for this order.')
    }
  }

  let bodyInnerHtml = ''
  let bodyInnerText = ''
  let badgeText = 'Order Update'
  let titleText = `Order ${order.reference}`
  let subtitleText = `Update from ${brand.name}`

  if (input.type === 'payment') {
    badgeText =
      input.subtype === 'payment_received'
        ? 'Payment Received'
        : input.subtype === 'payment_reminder'
          ? 'Payment Reminder'
          : 'Payment Details'
    titleText = badgeText
    subtitleText = `Order ${order.reference} · Amount Due: ${totalFormatted}`
    const payRef = (fields.paymentReference || order.reference).trim()
    fields.paymentReference = payRef

    const rows = [
      ['Order Reference', order.reference],
      ['Amount Due (Server Verified)', totalFormatted],
      [
        'Payment Method',
        fields.paymentMethod ||
          (order.paymentMethod === 'crypto' ? 'Cryptocurrency' : 'Bank Transfer'),
      ],
      ...(fields.bankName ? [['Bank / Provider', fields.bankName]] : []),
      ...(fields.accountName ? [['Account Name', fields.accountName]] : []),
      ...(fields.accountNumber ? [['Account Number', fields.accountNumber]] : []),
      ...(fields.sortCodeOrIban ? [['Sort Code / IBAN', fields.sortCodeOrIban]] : []),
      ['Payment Reference to Quote', payRef],
      ...(fields.dueDate ? [['Due Date', fields.dueDate]] : []),
    ]

    bodyInnerHtml = `
      <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
        Hi <strong>${escapeHtml(order.customerName)}</strong>, here are the ${escapeHtml(badgeText.toLowerCase())} for your Pharmaqo order <strong>${escapeHtml(order.reference)}</strong>.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:12px;margin-bottom:18px;">
        ${rows
          .map(
            ([label, val], idx) => `
          <tr>
            <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#5B6470;${idx < rows.length - 1 ? `border-bottom:1px solid ${brand.colors.border};` : ''}">${escapeHtml(label)}</td>
            <td style="padding:10px 14px;font-size:13px;font-weight:700;color:${brand.colors.ink};text-align:right;${idx < rows.length - 1 ? `border-bottom:1px solid ${brand.colors.border};` : ''}">${escapeHtml(val)}</td>
          </tr>`,
          )
          .join('')}
      </table>
      ${
        fields.instructions
          ? `<div style="padding:14px 16px;background-color:#F5EAF8;border:1px solid #D98CE6;border-radius:10px;font-size:13px;line-height:1.55;color:${brand.colors.ink};margin-bottom:18px;"><strong>Payment Instructions:</strong><br />${escapeHtml(fields.instructions).replace(/\n/g, '<br />')}</div>`
          : ''
      }
      ${
        fields.proofMethod
          ? `<p style="margin:0 0 16px 0;font-size:12px;color:#5B6470;"><strong>Proof of payment:</strong> ${escapeHtml(fields.proofMethod)}</p>`
          : ''
      }
    `
    bodyInnerText = [
      `Hi ${order.customerName},`,
      `Here are the ${badgeText.toLowerCase()} for order ${order.reference}:`,
      ...rows.map(([l, v]) => `- ${l}: ${v}`),
      ...(fields.instructions ? [`Instructions: ${fields.instructions}`] : []),
      ...(fields.proofMethod ? [`Proof of payment: ${fields.proofMethod}`] : []),
    ].join('\n')
  } else if (input.type === 'tracking') {
    badgeText =
      input.subtype === 'delivery_delay'
        ? 'Delivery Delay'
        : input.subtype === 'pickup_ready'
          ? 'Ready for Pickup'
          : input.subtype === 'out_for_delivery'
            ? 'Out for Delivery'
            : input.subtype === 'delivered'
              ? 'Delivered'
              : 'Tracking & Dispatch'
    titleText = badgeText
    subtitleText = `Order ${order.reference} · ${fields.carrier || 'Tracked Courier'}`

    const autoUrl =
      validateHttpsUrl(fields.trackingUrl) ||
      buildCarrierTrackingUrl(fields.carrier || '', fields.trackingNumber || '')
    fields.trackingUrl = autoUrl || ''

    const shippedKeys = new Set(fields.shippedItemKeys || [])
    const hasPartial = shippedKeys.size > 0 && shippedKeys.size < order.lines.length
    const shippedList = hasPartial
      ? order.lines.filter((l) => shippedKeys.has(`${l.productId}::${l.variant}`))
      : order.lines
    const remainingList = hasPartial
      ? order.lines.filter((l) => !shippedKeys.has(`${l.productId}::${l.variant}`))
      : []

    const rows = [
      ['Order Reference', order.reference],
      ['Carrier', fields.carrier || 'Tracked Courier'],
      ...(fields.trackingNumber ? [['Tracking Number', fields.trackingNumber]] : []),
      ...(fields.shippedDate ? [['Shipped Date', fields.shippedDate]] : []),
      ...(fields.estimatedDelivery ? [['Estimated Delivery', fields.estimatedDelivery]] : []),
      ...(fields.pickupLocation ? [['Pickup Location', fields.pickupLocation]] : []),
      ...(fields.pickupHours ? [['Pickup Hours', fields.pickupHours]] : []),
      [
        'Delivery Address',
        `${order.addressLine1}, ${order.city}, ${order.postcode}, ${order.country}`,
      ],
    ]

    bodyInnerHtml = `
      <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
        Hi <strong>${escapeHtml(order.customerName)}</strong>, here is a delivery update for your order <strong>${escapeHtml(order.reference)}</strong>.
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:12px;margin-bottom:18px;">
        ${rows
          .map(
            ([label, val], idx) => `
          <tr>
            <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#5B6470;${idx < rows.length - 1 ? `border-bottom:1px solid ${brand.colors.border};` : ''}">${escapeHtml(label)}</td>
            <td style="padding:10px 14px;font-size:13px;font-weight:700;color:${brand.colors.ink};text-align:right;${idx < rows.length - 1 ? `border-bottom:1px solid ${brand.colors.border};` : ''}">${escapeHtml(val)}</td>
          </tr>`,
          )
          .join('')}
      </table>
      ${
        fields.delayReason
          ? `<div style="padding:12px 14px;background-color:#FEF3C7;border:1px solid #F59E0B;border-radius:10px;font-size:13px;color:#92400E;margin-bottom:16px;"><strong>Delay Note:</strong> ${escapeHtml(fields.delayReason)}</div>`
          : ''
      }
      ${
        hasPartial
          ? `<div style="margin-bottom:16px;font-size:13px;color:${brand.colors.ink};">
              <p style="margin:0 0 6px 0;font-weight:700;">Items in this shipment:</p>
              <ul style="margin:0 0 10px 18px;padding:0;">${shippedList.map((l) => `<li>${escapeHtml(l.productName)} (${escapeHtml(l.variant)}) × ${l.quantity}</li>`).join('')}</ul>
              <p style="margin:0 0 6px 0;font-weight:700;color:#5B6470;">Still to come:</p>
              <ul style="margin:0 0 0 18px;padding:0;color:#5B6470;">${remainingList.map((l) => `<li>${escapeHtml(l.productName)} (${escapeHtml(l.variant)}) × ${l.quantity}</li>`).join('')}</ul>
            </div>`
          : ''
      }
      ${autoUrl ? `<div style="margin-bottom:18px;">${renderButton('Track Your Parcel', autoUrl, 'accent')}</div>` : ''}
    `
    bodyInnerText = [
      `Hi ${order.customerName},`,
      `Delivery update for order ${order.reference}:`,
      ...rows.map(([l, v]) => `- ${l}: ${v}`),
      ...(fields.delayReason ? [`Delay Note: ${fields.delayReason}`] : []),
      ...(autoUrl ? [`Track parcel: ${autoUrl}`] : []),
    ].join('\n')
  } else if (input.type === 'request') {
    badgeText = 'Action Needed'
    titleText = 'Information Needed'
    subtitleText = `Order ${order.reference} · Please reply to confirm`
    const needed = fields.neededItem || 'Order details confirmation'
    const question =
      fields.question || 'Please confirm the requested details so we can proceed with your order.'

    bodyInnerHtml = `
      <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
        Hi <strong>${escapeHtml(order.customerName)}</strong>, we need a quick confirmation regarding your order <strong>${escapeHtml(order.reference)}</strong>.
      </p>
      <div style="padding:16px;background-color:#FEF3C7;border:1px solid #F59E0B;border-radius:12px;margin-bottom:18px;">
        <div style="font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#92400E;">
          Requested: ${escapeHtml(needed)}
        </div>
        <p style="margin:8px 0 0 0;font-size:13px;line-height:1.6;color:${brand.colors.ink};">
          ${escapeHtml(question).replace(/\n/g, '<br />')}
        </p>
        ${fields.deadline ? `<p style="margin:10px 0 0 0;font-size:12px;font-weight:700;color:#92400E;">Please respond by: ${escapeHtml(fields.deadline)}</p>` : ''}
      </div>
      <p style="margin:0 0 14px 0;font-size:13px;color:${brand.colors.ink};">
        Simply <strong>reply to this email</strong> with your confirmation.
      </p>
      <p style="margin:0 0 16px 0;font-size:11px;color:#5B6470;">
        Security notice: We will never ask for your password, PIN, or full payment card numbers.
      </p>
    `
    bodyInnerText = [
      `Hi ${order.customerName},`,
      `Action needed for order ${order.reference} (${needed}):`,
      question,
      ...(fields.deadline ? [`Response deadline: ${fields.deadline}`] : []),
      `Please reply directly to this email with your confirmation.`,
      `Security notice: We will never ask for your password, PIN, or full card numbers.`,
    ].join('\n')
  } else {
    badgeText = 'Order Update'
    titleText = (fields.headline || `Update on Order ${order.reference}`).trim().slice(0, 140)
    subtitleText = `Message from ${brand.name} Support`
    const sanitizedBody = sanitizeRichTextHtml(fields.richBodyHtml || '')
    fields.richBodyHtml = sanitizedBody
    const validCtaUrl = validateHttpsUrl(fields.ctaUrl)

    bodyInnerHtml = `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
        Hi <strong>${escapeHtml(order.customerName)}</strong>,
      </p>
      <div style="font-size:14px;line-height:1.65;color:${brand.colors.ink};margin-bottom:18px;">
        ${sanitizedBody}
      </div>
      ${validCtaUrl && fields.ctaLabel ? `<div style="margin-bottom:18px;">${renderButton(fields.ctaLabel, validCtaUrl, 'accent')}</div>` : ''}
    `
    bodyInnerText = [
      `Hi ${order.customerName},`,
      '',
      stripHtmlToText(sanitizedBody),
      ...(validCtaUrl && fields.ctaLabel ? ['', `${fields.ctaLabel}: ${validCtaUrl}`] : []),
    ].join('\n')
  }

  const noteHtml = note
    ? `<div style="padding:14px 16px;background-color:${brand.colors.paper};border-left:4px solid ${brand.colors.accent};border-radius:8px;margin-bottom:18px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:${brand.colors.accent};margin-bottom:4px;">Personal Note from Our Team</div>
        <p style="margin:0;font-size:13px;line-height:1.55;color:${brand.colors.ink};">${escapeHtml(note).replace(/\n/g, '<br />')}</p>
      </div>`
    : ''

  const hasAttachments =
    Boolean(input.attachOrderInvoicePdf) ||
    (Array.isArray(input.attachments) && input.attachments.length > 0)

  const attachmentNoteHtml = hasAttachments
    ? `<p style="margin:0 0 16px 0;font-size:12px;font-weight:600;color:${brand.colors.accent};">
        ${input.attachOrderInvoicePdf ? 'Your order invoice PDF is attached to this email.' : 'Requested document(s) are attached to this email.'}
      </p>`
    : ''

  const fullBodyHtml = `
    ${bodyInnerHtml}
    ${noteHtml}
    ${attachmentNoteHtml}
    ${buildOrderLineItemsHtml(order, config)}
    ${renderButton('Visit Storefront', `${siteUrl}/shop`, 'dark')}
  `

  const html = renderEmailLayout({
    preheader: `${badgeText} for order ${order.reference} (${totalFormatted}).`,
    badgeText,
    badgeVariant: input.type === 'request' ? 'warning' : 'customer',
    title: titleText,
    subtitle: subtitleText,
    bodyHtml: fullBodyHtml,
  })

  const text = [
    bodyInnerText,
    ...(note ? ['', `Personal Note: ${note}`] : []),
    ...(hasAttachments ? ['', 'Attachment included with this email.'] : []),
    '',
    `Order ${order.reference} Total: ${totalFormatted}`,
    formatOrderLinesText(order, config),
    '',
    `Support: ${brand.support.email} | Storefront: ${siteUrl}`,
  ].join('\n')

  const renderedHtmlHash = crypto.createHash('sha256').update(html, 'utf8').digest('hex')

  return {
    template: { subject, html, text },
    renderedHtmlHash,
    warnings,
    blocks,
    sanitizedFields: fields,
  }
}

export function createPreviewToken(params: {
  orderId: string
  adminEmail: string
  renderedHtmlHash: string
}): string {
  const payload = {
    orderId: params.orderId,
    adminEmail: params.adminEmail.toLowerCase(),
    renderedHtmlHash: params.renderedHtmlHash,
    exp: Date.now() + 30 * 60 * 1000,
  }
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', getPreviewSecret()).update(b64).digest('hex')
  return `${b64}.${sig}`
}

export function verifyPreviewToken(
  token: string,
  expected: { orderId: string; adminEmail: string; renderedHtmlHash: string },
): boolean {
  const parts = String(token || '').split('.')
  if (parts.length !== 2) return false
  const [b64, sig] = parts
  if (!b64 || !sig) return false
  const expectedSig = crypto.createHmac('sha256', getPreviewSecret()).update(b64).digest('hex')
  if (sig !== expectedSig) return false
  try {
    const decoded = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as {
      orderId: string
      adminEmail: string
      renderedHtmlHash: string
      exp: number
    }
    if (decoded.exp < Date.now()) return false
    return (
      decoded.orderId === expected.orderId &&
      decoded.adminEmail === expected.adminEmail.toLowerCase() &&
      decoded.renderedHtmlHash === expected.renderedHtmlHash
    )
  } catch {
    return false
  }
}

function checkRateLimitBucket(
  map: Map<string, number[]>,
  key: string,
  maxPerHour: number,
): boolean {
  const now = Date.now()
  const cutoff = now - 60 * 60 * 1000
  const recent = (map.get(key) || []).filter((ts) => ts > cutoff)
  if (recent.length >= maxPerHour) {
    map.set(key, recent)
    return false
  }
  recent.push(now)
  map.set(key, recent)
  return true
}

export async function listOrderUpdatesTimelineServer(
  orderId: string,
): Promise<EmailTimelineEntry[]> {
  const pool = getPgPool()
  if (pool) {
    await ensureStoreTables(pool)
    const [updRes, logRes] = await Promise.all([
      pool.query<{ payload: OrderUpdateRecord }>(
        `SELECT payload FROM storefront_order_updates WHERE order_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [orderId],
      ),
      pool.query<{ payload: EmailTimelineEntry }>(
        `SELECT payload FROM storefront_email_logs WHERE order_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [orderId],
      ),
    ])
    const manualItems: EmailTimelineEntry[] = updRes.rows.map((r) => ({
      id: r.payload.id,
      source: 'manual',
      type: r.payload.type,
      subtype: r.payload.subtype,
      subject: r.payload.subject,
      recipient: r.payload.recipient,
      adminUserEmail: r.payload.adminUserEmail,
      status: r.payload.status,
      resendEmailId: r.payload.resendEmailId,
      lastError: r.payload.lastError,
      attachments: r.payload.attachments,
      linkedStatusChange: r.payload.linkedStatusChange,
      renderedHtml: r.payload.renderedHtml,
      renderedText: r.payload.renderedText,
      createdAt: r.payload.createdAt,
    }))
    const autoItems: EmailTimelineEntry[] = logRes.rows
      .map((r) => r.payload)
      .filter((entry) => entry && entry.source !== 'manual')

    return [...manualItems, ...autoItems].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  }

  return [
    ...fileUpdatesFallback
      .filter((u) => u.orderId === orderId)
      .map((u) => ({
        id: u.id,
        source: 'manual' as const,
        type: u.type,
        subtype: u.subtype,
        subject: u.subject,
        recipient: u.recipient,
        adminUserEmail: u.adminUserEmail,
        status: u.status,
        resendEmailId: u.resendEmailId,
        lastError: u.lastError,
        attachments: u.attachments,
        linkedStatusChange: u.linkedStatusChange,
        renderedHtml: u.renderedHtml,
        renderedText: u.renderedText,
        createdAt: u.createdAt,
      })),
    ...fileEmailLogsFallback.filter((e) => e.id.startsWith(orderId)),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

async function buildOrderInvoiceAttachment(
  order: WholesaleOrderRecord,
): Promise<{ payload: EmailAttachmentPayload; meta: OrderUpdateAttachmentMeta } | null> {
  const config = await getWholesaleSettingsServer()
  const items = order.lines
    .map((line) => {
      const prod =
        getProductByHandle(line.productId) || products.find((p) => p.id === line.productId)
      if (!prod) return null
      return { product: prod, variant: line.variant, quantity: line.quantity }
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

  if (items.length === 0) return null
  const invoice = buildWholesaleInvoiceData({
    items,
    config,
    reference: order.reference,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
  })
  const bytes = buildWholesaleInvoicePdfBytes(invoice)
  const filename = `Pharmaqo-Order-Invoice-${order.reference}.pdf`
  return {
    payload: { filename, content: Buffer.from(bytes).toString('base64') },
    meta: { filename, mimeType: 'application/pdf', sizeBytes: bytes.byteLength },
  }
}

export async function sendOrderUpdateServer(params: {
  orderId: string
  adminEmail: string
  previewId: string
  input: OrderUpdateDraftInput
  isTestSend?: boolean
}): Promise<
  | {
      ok: true
      record: OrderUpdateRecord
      updatedOrder: WholesaleOrderRecord
      copyResult?: { sent: boolean; error?: string }
    }
  | { ok: false; error: string; statusCode?: number }
> {
  const order = await getOrderByIdServer(params.orderId)
  if (!order) {
    return { ok: false, error: 'Order not found.', statusCode: 404 }
  }

  if (!params.isTestSend && params.input.updateId && sentUpdateIds.has(params.input.updateId)) {
    return {
      ok: false,
      error: 'Duplicate send blocked (this update was already submitted).',
      statusCode: 409,
    }
  }

  if (!checkRateLimitBucket(orderRateBuckets, order.id, MAX_SENDS_PER_ORDER_PER_HOUR)) {
    return {
      ok: false,
      error: `Rate limit reached: max ${MAX_SENDS_PER_ORDER_PER_HOUR} updates per order per hour.`,
      statusCode: 429,
    }
  }
  if (!checkRateLimitBucket(adminRateBuckets, params.adminEmail, MAX_SENDS_PER_ADMIN_PER_HOUR)) {
    return {
      ok: false,
      error: `Rate limit reached: max ${MAX_SENDS_PER_ADMIN_PER_HOUR} updates per admin per hour.`,
      statusCode: 429,
    }
  }

  const rendered = await renderOrderUpdateEmail({ order, input: params.input })
  if (rendered.blocks.length > 0 && !params.isTestSend) {
    return { ok: false, error: rendered.blocks.join(' '), statusCode: 400 }
  }

  if (
    !verifyPreviewToken(params.previewId, {
      orderId: order.id,
      adminEmail: params.adminEmail,
      renderedHtmlHash: rendered.renderedHtmlHash,
    })
  ) {
    return {
      ok: false,
      error:
        'Preview expired or payload changed after preview. Please preview again before sending.',
      statusCode: 400,
    }
  }

  // Validate attachments
  const attachmentPayloads: EmailAttachmentPayload[] = []
  const attachmentMetas: OrderUpdateAttachmentMeta[] = []
  let totalBytes = 0

  if (params.input.attachOrderInvoicePdf) {
    const invAtt = await buildOrderInvoiceAttachment(order)
    if (invAtt) {
      totalBytes += invAtt.meta.sizeBytes
      attachmentPayloads.push(invAtt.payload)
      attachmentMetas.push(invAtt.meta)
    }
  }

  for (const rawAtt of params.input.attachments || []) {
    const checked = validateAttachmentMagicBytes(rawAtt)
    if (!checked.ok) {
      return { ok: false, error: checked.error, statusCode: 400 }
    }
    totalBytes += checked.meta.sizeBytes
    if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      return { ok: false, error: 'Total attachments exceed the 10 MB limit.', statusCode: 400 }
    }
    attachmentPayloads.push(checked.payload)
    attachmentMetas.push(checked.meta)
  }

  const stagingOverride =
    process.env.NODE_ENV !== 'production' ? (process.env.EMAIL_TEST_RECIPIENT || '').trim() : ''
  const targetRecipient = params.isTestSend
    ? params.adminEmail
    : stagingOverride || order.customerEmail
  const effectiveSubject = params.isTestSend
    ? `[TEST] ${rendered.template.subject}`
    : rendered.template.subject

  // Linked status update (atomic transition before send, suppressing duplicate automatic email)
  let updatedOrder = order
  const linkedStatus = !params.isTestSend ? params.input.linkedStatus || null : null
  if (linkedStatus && linkedStatus !== (order.status || 'pending_payment')) {
    const statusRes = await updateOrderServer(order.id, { status: linkedStatus })
    if (!statusRes.ok) {
      return { ok: false, error: statusRes.error, statusCode: 400 }
    }
    updatedOrder = statusRes.order
  }

  const sendResult = await sendResendEmail({
    to: targetRecipient,
    replyTo: brand.support.email,
    subject: effectiveSubject,
    html: rendered.template.html,
    text: rendered.template.text,
    tags: [
      { name: 'category', value: `order_update_${params.input.type}` },
      { name: 'order_reference', value: order.reference },
    ],
    attachments: attachmentPayloads,
  })

  if (!params.isTestSend && params.input.updateId && sendResult.sent) {
    sentUpdateIds.add(params.input.updateId)
  }

  // Write structured data back onto the order
  if (!params.isTestSend && sendResult.sent) {
    if (params.input.type === 'tracking') {
      updatedOrder = {
        ...updatedOrder,
        shipment: {
          carrier: rendered.sanitizedFields.carrier || 'Tracked Courier',
          trackingNumber: rendered.sanitizedFields.trackingNumber || '',
          trackingUrl: rendered.sanitizedFields.trackingUrl || undefined,
          shippedDate: rendered.sanitizedFields.shippedDate || undefined,
          estimatedDelivery: rendered.sanitizedFields.estimatedDelivery || undefined,
          shippedItemKeys: rendered.sanitizedFields.shippedItemKeys,
          pickupLocation: rendered.sanitizedFields.pickupLocation || undefined,
          pickupHours: rendered.sanitizedFields.pickupHours || undefined,
          delayReason: rendered.sanitizedFields.delayReason || undefined,
          updatedAt: new Date().toISOString(),
        },
      }
      await saveOrderRecordServer(updatedOrder)
    } else if (params.input.type === 'payment') {
      updatedOrder = {
        ...updatedOrder,
        paymentInstructionsSent: {
          paymentMethod: rendered.sanitizedFields.paymentMethod || order.paymentMethod,
          bankName: rendered.sanitizedFields.bankName,
          accountName: rendered.sanitizedFields.accountName,
          accountNumber: rendered.sanitizedFields.accountNumber,
          sortCodeOrIban: rendered.sanitizedFields.sortCodeOrIban,
          paymentReference: rendered.sanitizedFields.paymentReference || order.reference,
          dueDate: rendered.sanitizedFields.dueDate,
          instructions: rendered.sanitizedFields.instructions,
          sentAt: new Date().toISOString(),
        },
      }
      await saveOrderRecordServer(updatedOrder)
    }
  }

  const record: OrderUpdateRecord = {
    id: `ou_${crypto.randomBytes(8).toString('hex')}`,
    orderId: order.id,
    adminUserEmail: params.adminEmail,
    type: params.input.type,
    subtype: params.input.subtype,
    structuredFields: rendered.sanitizedFields,
    note: String(params.input.note || '')
      .trim()
      .slice(0, 1000),
    subject: effectiveSubject,
    recipient: targetRecipient,
    attachments: attachmentMetas,
    linkedStatusChange: linkedStatus,
    copyToAdmin: Boolean(params.input.copyToAdmin),
    renderedHtmlHash: rendered.renderedHtmlHash,
    renderedHtml: rendered.template.html,
    renderedText: rendered.template.text,
    status: sendResult.sent ? 'sent' : sendResult.channel === 'skipped' ? 'skipped' : 'failed',
    resendEmailId: sendResult.id || null,
    lastError: sendResult.error || null,
    isTest: Boolean(params.isTestSend),
    createdAt: new Date().toISOString(),
  }

  const pool = getPgPool()
  if (pool) {
    await ensureStoreTables(pool)
    await pool.query(
      `INSERT INTO storefront_order_updates (id, order_id, type, status, resend_email_id, created_at, payload)
       VALUES ($1, $2, $3, $4, $5, NOW(), $6::jsonb)`,
      [
        record.id,
        order.id,
        record.type,
        record.status,
        record.resendEmailId,
        JSON.stringify(record),
      ],
    )

    // Record uniqueEventKey in storefront_email_logs if status was linked so automatic status email is never duplicated
    if (linkedStatus && sendResult.sent) {
      const uniqueEventKey = `${order.id}:${linkedStatus}:customer`
      await pool.query(
        `INSERT INTO storefront_email_logs (id, order_id, unique_event_key, status, resend_email_id, created_at, payload)
         VALUES ($1, $2, $3, $4, $5, NOW(), $6::jsonb)
         ON CONFLICT (unique_event_key) DO NOTHING`,
        [
          `eml_${crypto.randomBytes(8).toString('hex')}`,
          order.id,
          uniqueEventKey,
          'sent',
          record.resendEmailId,
          JSON.stringify({
            source: 'manual',
            type: record.type,
            subtype: record.subtype,
            subject: record.subject,
            recipient: record.recipient,
            status: 'sent',
            resendEmailId: record.resendEmailId,
            createdAt: record.createdAt,
          }),
        ],
      )
    }
  } else {
    fileUpdatesFallback.unshift(record)
  }

  // Optional separate admin copy (never CC/BCC on customer email)
  let copyResult: { sent: boolean; error?: string } | undefined
  if (!params.isTestSend && params.input.copyToAdmin && sendResult.sent) {
    const copyRes = await sendResendEmail({
      to: params.adminEmail,
      subject: `[Copy] ${effectiveSubject}`,
      html: rendered.template.html,
      text: rendered.template.text,
      tags: [{ name: 'category', value: 'order_update_admin_copy' }],
    })
    copyResult = { sent: copyRes.sent, error: copyRes.error }
  }

  return { ok: true, record, updatedOrder, copyResult }
}

export async function updateEmailDeliveryFromWebhookServer(params: {
  resendEmailId: string
  eventType: 'email.delivered' | 'email.bounced' | 'email.complained'
  bounceReason?: string
}): Promise<void> {
  const nextStatus =
    params.eventType === 'email.delivered'
      ? 'delivered'
      : params.eventType === 'email.bounced'
        ? 'bounced'
        : 'complained'

  const pool = getPgPool()
  if (!pool) return
  await ensureStoreTables(pool)

  const updRes = await pool.query<{ id: string; order_id: string; payload: OrderUpdateRecord }>(
    `SELECT id, order_id, payload FROM storefront_order_updates WHERE resend_email_id = $1`,
    [params.resendEmailId],
  )
  for (const row of updRes.rows) {
    const nextPayload: OrderUpdateRecord = {
      ...row.payload,
      status: nextStatus,
      ...(params.bounceReason ? { lastError: params.bounceReason } : {}),
    }
    await pool.query(
      `UPDATE storefront_order_updates SET status = $2, payload = $3::jsonb WHERE id = $1`,
      [row.id, nextStatus, JSON.stringify(nextPayload)],
    )
    if (nextStatus === 'bounced' && row.order_id) {
      const ord = await getOrderByIdServer(row.order_id)
      if (ord) {
        await saveOrderRecordServer({
          ...ord,
          emailBounced: true,
          emailBounceReason: params.bounceReason || 'Hard bounce reported by Resend',
        })
      }
    }
  }

  await pool.query(`UPDATE storefront_email_logs SET status = $2 WHERE resend_email_id = $1`, [
    params.resendEmailId,
    nextStatus,
  ])
}
