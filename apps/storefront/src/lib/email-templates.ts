import type { WholesaleConfig } from '@pharmaqo/config'
import { brand } from './brand'
import { getCountryName, getShippingDetails } from './countries'
import { getBrandLogoUrl, getPublicSiteUrl } from './email-service'
import { formatWholesalePrice } from './wholesale'
import { formatInvoiceCurrency, type WholesaleInvoiceData } from './wholesale-invoice'
import type {
  ContactMessageRecord,
  NewsletterSubscriberRecord,
  OrderStatus,
  WholesaleInquiryRecord,
  WholesaleOrderRecord,
} from './wholesale-server'

export interface RenderedEmailTemplate {
  subject: string
  html: string
  text: string
}

export const FONT_STACK =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
export const DISPLAY_FONT_STACK =
  "'Barlow Condensed', 'Arial Narrow', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif"

export function escapeHtml(value: unknown): string {
  const str = typeof value === 'string' ? value : String(value ?? '')
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatUkDateTime(isoString: string): string {
  try {
    return new Date(isoString).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/London',
    })
  } catch {
    return isoString
  }
}

function getWhatsAppHref(_whatsappNumber: string | undefined, _prefillText: string): string | null {
  const siteUrl = getPublicSiteUrl()
  return `${siteUrl}/contact/whatsapp?loc=email`
}

interface LayoutOptions {
  preheader: string
  badgeText: string
  badgeVariant?: 'customer' | 'admin' | 'warning'
  title: string
  subtitle: string
  bodyHtml: string
  footerNote?: string
}

export function renderEmailLayout(options: LayoutOptions): string {
  const siteUrl = getPublicSiteUrl()
  const logoUrl = getBrandLogoUrl()

  const badgeStyles =
    options.badgeVariant === 'admin'
      ? 'background-color:#240B2A;color:#D98CE6;border:1px solid #D98CE6;'
      : options.badgeVariant === 'warning'
        ? 'background-color:#FEF3C7;color:#92400E;border:1px solid #F59E0B;'
        : 'background-color:#F5EAF8;color:#5D0261;border:1px solid #D98CE6;'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>${escapeHtml(options.title)} — ${escapeHtml(brand.name)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Inter:wght@400;600;700&display=swap');
  </style>
</head>
<body style="margin:0;padding:0;background-color:${brand.colors.paper};color:${brand.colors.ink};font-family:${FONT_STACK};-webkit-font-smoothing:antialiased;">
  <!-- Hidden inbox preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:transparent;">
    ${escapeHtml(options.preheader)}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.colors.paper};width:100%;">
    <tr>
      <td align="center" style="padding:28px 14px 36px 14px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${brand.colors.surface};border:1px solid ${brand.colors.border};border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(14,17,22,0.06);">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height:4px;background-color:${brand.colors.accent};font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Dark Brand Header -->
          <tr>
            <td style="background-color:${brand.colors.ink};padding:26px 28px 28px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <a href="${escapeHtml(siteUrl)}" target="_blank" style="display:inline-block;background-color:#FFFFFF;border-radius:10px;padding:7px 12px;text-decoration:none;">
                      <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(brand.name)}" width="138" height="46" style="display:block;height:34px;width:auto;border:0;outline:none;text-decoration:none;" />
                    </a>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:6px 12px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;${badgeStyles}">
                      ${escapeHtml(options.badgeText)}
                    </span>
                  </td>
                </tr>
              </table>

              <h1 style="margin:22px 0 6px 0;font-family:${DISPLAY_FONT_STACK};font-size:30px;line-height:1.1;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;color:#FFFFFF;">
                ${escapeHtml(options.title)}
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.55;color:#C9CDD2;">
                ${escapeHtml(options.subtitle)}
              </p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding:28px 28px 24px 28px;background-color:${brand.colors.surface};">
              ${options.bodyHtml}
            </td>
          </tr>

          <!-- Branded Footer -->
          <tr>
            <td style="background-color:${brand.colors.ink};padding:24px 28px;color:#A0A8B4;border-top:1px solid #2B3440;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding-bottom:14px;border-bottom:1px solid #2B3440;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="left" valign="middle">
                          <span style="font-family:${DISPLAY_FONT_STACK};font-size:16px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FFFFFF;">
                            ${escapeHtml(brand.legalName)}
                          </span>
                          <br />
                          <span style="font-size:12px;color:${brand.colors.accentOnDark};">
                            ${escapeHtml(brand.tagline)}
                          </span>
                        </td>
                        <td align="right" valign="middle" style="font-size:12px;line-height:1.6;">
                          <a href="mailto:${escapeHtml(brand.support.email)}" style="color:#D98CE6;text-decoration:none;font-weight:600;">${escapeHtml(brand.support.email)}</a>
                          <br />
                          <a href="${escapeHtml(siteUrl)}/contact/whatsapp?loc=email" target="_blank" style="color:#C9CDD2;text-decoration:underline;">WhatsApp</a>
                          &nbsp;·&nbsp;
                          <a href="${escapeHtml(siteUrl)}/contact/telegram?loc=email" target="_blank" style="color:#C9CDD2;text-decoration:underline;">Telegram</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:14px;font-size:11px;line-height:1.6;color:#8D96A3;">
                    Registered Office: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ ·
                    <a href="${escapeHtml(siteUrl)}/shop" style="color:#C9CDD2;text-decoration:underline;">Shop</a> ·
                    <a href="${escapeHtml(siteUrl)}/wholesale" style="color:#C9CDD2;text-decoration:underline;">Wholesale</a> ·
                    <a href="${escapeHtml(siteUrl)}/lab-test" style="color:#C9CDD2;text-decoration:underline;">Lab Reports</a> ·
                    <a href="${escapeHtml(siteUrl)}/shipping" style="color:#C9CDD2;text-decoration:underline;">Shipping</a>
                    ${
                      options.footerNote
                        ? `<br /><span style="color:#C9CDD2;">${escapeHtml(options.footerNote)}</span>`
                        : ''
                    }
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function renderKeyValueCard(rows: { label: string; valueHtml: string }[]): string {
  const rowHtml = rows
    .map(
      (r, idx) => `
      <tr>
        <td style="padding:10px 14px;font-size:12px;font-weight:600;color:${brand.colors.muted};width:38%;vertical-align:top;${idx < rows.length - 1 ? `border-bottom:1px solid ${brand.colors.border};` : ''}">
          ${escapeHtml(r.label)}
        </td>
        <td style="padding:10px 14px;font-size:13px;font-weight:600;color:${brand.colors.ink};text-align:right;vertical-align:top;${idx < rows.length - 1 ? `border-bottom:1px solid ${brand.colors.border};` : ''}">
          ${r.valueHtml}
        </td>
      </tr>`,
    )
    .join('')

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:12px;margin-bottom:20px;">
    ${rowHtml}
  </table>`
}

export function renderButton(
  label: string,
  href: string,
  variant: 'accent' | 'dark' | 'outline' = 'accent',
): string {
  const style =
    variant === 'accent'
      ? `background-color:${brand.colors.accent};color:${brand.colors.accentForeground};border:1px solid ${brand.colors.accent};`
      : variant === 'dark'
        ? `background-color:${brand.colors.ink};color:#FFFFFF;border:1px solid ${brand.colors.ink};`
        : `background-color:#FFFFFF;color:${brand.colors.ink};border:1px solid ${brand.colors.ink};`

  return `<a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:12px 22px;border-radius:8px;font-family:${DISPLAY_FONT_STACK};font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;${style}">${escapeHtml(label)}</a>`
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; badgeBg: string; badgeText: string }
> = {
  pending_payment: {
    label: 'Pending Payment',
    description:
      'Your stock has been reserved. Complete payment via WhatsApp / email coordination so we can dispatch your parcel.',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
  },
  paid: {
    label: 'Payment Confirmed',
    description:
      'We have confirmed your payment and queued your order with our UK fulfillment team for packing.',
    badgeBg: '#F5EAF8',
    badgeText: '#5D0261',
  },
  processing: {
    label: 'Processing & Packing',
    description:
      'Your items are being picked, batch-verified, and prepared in discreet tracked packaging.',
    badgeBg: '#F5EAF8',
    badgeText: '#5D0261',
  },
  shipped: {
    label: 'Dispatched / Shipped',
    description:
      'Your parcel has left our UK fulfillment facility. Reply to this email or message WhatsApp if you need courier updates.',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
  },
  cancelled: {
    label: 'Cancelled',
    description:
      'This order has been marked as cancelled. Contact our UK support desk if this was unexpected.',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
  },
}

export function buildOrderLineItemsHtml(
  order: WholesaleOrderRecord,
  config: WholesaleConfig,
): string {
  const shipping = getShippingDetails(order.country)
  const deliveryInfo = shipping.methods[order.deliveryMethod]
  const totalUnits = order.lines.reduce((sum, l) => sum + l.quantity, 0)

  const itemRows = order.lines
    .map(
      (line) => `
      <tr>
        <td style="padding:12px 10px;border-bottom:1px solid ${brand.colors.border};vertical-align:top;">
          <div style="font-size:13px;font-weight:700;color:${brand.colors.ink};line-height:1.35;">
            ${escapeHtml(line.productName)}
          </div>
          <div style="font-size:11px;color:${brand.colors.muted};margin-top:3px;">
            ${escapeHtml(line.variant)} &middot; ${line.quantity} &times; ${escapeHtml(formatWholesalePrice(line.unitPriceMinor, config))}
            ${
              line.tierSnapshot.effectiveDiscountPercent > 0
                ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;background-color:#F5EAF8;color:#5D0261;font-weight:700;font-size:10px;">${escapeHtml(line.tierSnapshot.tierLabel)} (-${line.tierSnapshot.effectiveDiscountPercent}%)</span>`
                : ''
            }
          </div>
        </td>
        <td align="right" style="padding:12px 10px;border-bottom:1px solid ${brand.colors.border};vertical-align:top;font-size:13px;font-weight:700;color:${brand.colors.ink};white-space:nowrap;">
          ${escapeHtml(formatWholesalePrice(line.lineTotalMinor, config))}
        </td>
      </tr>`,
    )
    .join('')

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${brand.colors.border};border-radius:12px;overflow:hidden;margin-bottom:18px;">
    <tr style="background-color:${brand.colors.ink};">
      <td style="padding:10px 12px;font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FFFFFF;">
        Order Items (${totalUnits} units)
      </td>
      <td align="right" style="padding:10px 12px;font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#D98CE6;">
        Line Total
      </td>
    </tr>
    ${itemRows}
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:12px;padding:6px 14px;margin-bottom:20px;">
    ${
      order.savingsMinor > 0
        ? `
        <tr>
          <td style="padding:8px 0;font-size:12px;color:${brand.colors.muted};">Retail Value</td>
          <td align="right" style="padding:8px 0;font-size:12px;color:${brand.colors.muted};text-decoration:line-through;">${escapeHtml(formatWholesalePrice(order.retailSubtotalMinor, config))}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:12px;font-weight:700;color:#5D0261;">Wholesale Tier Savings</td>
          <td align="right" style="padding:6px 0;font-size:12px;font-weight:700;color:#5D0261;">-${escapeHtml(formatWholesalePrice(order.savingsMinor, config))}</td>
        </tr>`
        : ''
    }
    <tr>
      <td style="padding:8px 0;font-size:12px;color:${brand.colors.muted};">Subtotal</td>
      <td align="right" style="padding:8px 0;font-size:12px;font-weight:700;color:${brand.colors.ink};">${escapeHtml(formatWholesalePrice(order.subtotalMinor, config))}</td>
    </tr>
    ${
      (order.promoDiscountMinor || 0) > 0
        ? `
        <tr>
          <td style="padding:6px 0;font-size:12px;font-weight:700;color:#0B6B5B;">${escapeHtml(order.promoLabel || 'Seasonal Offer')}</td>
          <td align="right" style="padding:6px 0;font-size:12px;font-weight:700;color:#0B6B5B;">-${escapeHtml(formatWholesalePrice(order.promoDiscountMinor || 0, config))}</td>
        </tr>`
        : ''
    }
    ${
      order.cryptoDiscountMinor > 0
        ? `
        <tr>
          <td style="padding:6px 0;font-size:12px;font-weight:700;color:#5D0261;">Cryptocurrency Discount (5% off)</td>
          <td align="right" style="padding:6px 0;font-size:12px;font-weight:700;color:#5D0261;">-${escapeHtml(formatWholesalePrice(order.cryptoDiscountMinor, config))}</td>
        </tr>`
        : ''
    }
    <tr>
      <td style="padding:6px 0;font-size:12px;color:${brand.colors.muted};">Delivery (${escapeHtml(deliveryInfo.name)})</td>
      <td align="right" style="padding:6px 0;font-size:12px;font-weight:700;color:${brand.colors.ink};">${escapeHtml(formatWholesalePrice(order.deliveryCostMinor, config))}</td>
    </tr>
    <tr>
      <td style="padding:6px 0 10px 0;font-size:12px;color:${brand.colors.muted};border-bottom:1px solid ${brand.colors.border};">VAT (20%)</td>
      <td align="right" style="padding:6px 0 10px 0;font-size:12px;font-weight:600;color:${brand.colors.ink};border-bottom:1px solid ${brand.colors.border};">${escapeHtml(formatWholesalePrice(order.vatMinor, config))}</td>
    </tr>
    <tr>
      <td style="padding:12px 0 8px 0;font-family:${DISPLAY_FONT_STACK};font-size:16px;font-weight:700;text-transform:uppercase;color:${brand.colors.ink};">Order Total</td>
      <td align="right" style="padding:12px 0 8px 0;font-family:${DISPLAY_FONT_STACK};font-size:22px;font-weight:700;color:${brand.colors.ink};">${escapeHtml(formatWholesalePrice(order.totalMinor, config))}</td>
    </tr>
  </table>`
}

function buildOrderAddressHtml(order: WholesaleOrderRecord): string {
  const countryName = getCountryName(order.country)
  const shipping = getShippingDetails(order.country)
  const delivery = shipping.methods[order.deliveryMethod]

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${brand.colors.border};border-radius:12px;margin-bottom:22px;">
    <tr>
      <td style="padding:14px 16px;">
        <div style="font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5D0261;margin-bottom:8px;">
          Customer &amp; Delivery Destination
        </div>
        <div style="font-size:13px;line-height:1.6;color:${brand.colors.ink};">
          <strong>${escapeHtml(order.customerName)}</strong><br />
          ${escapeHtml(order.addressLine1)}<br />
          ${escapeHtml(order.city)}, ${escapeHtml(order.postcode)}<br />
          <strong>${escapeHtml(countryName)}</strong><br />
          <span style="color:${brand.colors.muted};">Email:</span> <a href="mailto:${escapeHtml(order.customerEmail)}" style="color:#5D0261;text-decoration:none;font-weight:600;">${escapeHtml(order.customerEmail)}</a>
          ${order.customerPhone ? `<br /><span style="color:${brand.colors.muted};">Phone:</span> ${escapeHtml(order.customerPhone)}` : ''}
          <br /><span style="color:${brand.colors.muted};">Courier Estimate:</span> ${escapeHtml(delivery.name)} (${escapeHtml(delivery.eta)})
        </div>
      </td>
    </tr>
  </table>`
}

export function formatOrderLinesText(order: WholesaleOrderRecord, config: WholesaleConfig): string {
  return order.lines
    .map(
      (l) =>
        `- ${l.quantity}x ${l.productName} (${l.variant}) @ ${formatWholesalePrice(l.unitPriceMinor, config)} = ${formatWholesalePrice(l.lineTotalMinor, config)}`,
    )
    .join('\n')
}

export function buildOrderCustomerEmail(
  order: WholesaleOrderRecord,
  config: WholesaleConfig,
): RenderedEmailTemplate {
  const totalFormatted = formatWholesalePrice(order.totalMinor, config)
  const paymentLabel =
    order.paymentMethod === 'crypto' ? 'Cryptocurrency (5% Off)' : 'Bank Transfer'
  const countryName = getCountryName(order.country)
  const siteUrl = getPublicSiteUrl()
  const waHref = getWhatsAppHref(
    config.whatsappNumber,
    `Hello Pharmaqo, I placed order ${order.reference} via ${order.paymentMethod === 'crypto' ? 'Cryptocurrency' : 'Bank Transfer'} (${totalFormatted}). Please share payment details.`,
  )

  const paymentInstructions =
    order.paymentMethod === 'crypto'
      ? `Save 5% confirmed (-${formatWholesalePrice(order.cryptoDiscountMinor, config)}). Message us via WhatsApp or reply to this email quoting ${order.reference} to receive BTC / USDT / USDC wallet details.`
      : `Kindly message us via WhatsApp or reply to this email quoting ${order.reference} to receive our Bank Transfer payment details.`

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
      Hi <strong>${escapeHtml(order.customerName)}</strong>, thank you for ordering with <strong>${escapeHtml(brand.name)}</strong>. Your server-verified order summary is below.
    </p>

    ${renderKeyValueCard([
      {
        label: 'Order Reference',
        valueHtml: `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;">${escapeHtml(order.reference)}</span>`,
      },
      { label: 'Date Placed', valueHtml: escapeHtml(formatUkDateTime(order.createdAt)) },
      { label: 'Payment Method', valueHtml: escapeHtml(paymentLabel) },
      { label: 'Order Status', valueHtml: `<span style="color:#92400E;">Pending Payment</span>` },
    ])}

    <!-- Payment Instructions Box -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5EAF8;border:1px solid #5D0261;border-left:4px solid #5D0261;border-radius:10px;margin-bottom:22px;">
      <tr>
        <td style="padding:16px 18px;">
          <div style="font-family:${DISPLAY_FONT_STACK};font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#5D0261;margin-bottom:6px;">
            ${order.paymentMethod === 'crypto' ? 'Cryptocurrency Payment Instructions' : 'Bank Transfer Instructions'}
          </div>
          <p style="margin:0;font-size:13px;line-height:1.55;color:${brand.colors.ink};">
            ${escapeHtml(paymentInstructions)}
          </p>
        </td>
      </tr>
    </table>

    ${buildOrderLineItemsHtml(order, config)}
    ${buildOrderAddressHtml(order)}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:4px;">
      <tr>
        ${
          waHref
            ? `<td style="padding-right:10px;padding-bottom:8px;">${renderButton('Complete Payment on WhatsApp →', waHref, 'accent')}</td>`
            : ''
        }
        <td style="padding-bottom:8px;">${renderButton('Verify Lab Batches', `${siteUrl}/lab-test`, 'outline')}</td>
      </tr>
    </table>`

  const text = [
    `PHARMAQO — ORDER CONFIRMATION (${order.reference})`,
    `==============================================`,
    `Hi ${order.customerName}, thank you for your order.`,
    `Order Reference: ${order.reference}`,
    `Placed: ${formatUkDateTime(order.createdAt)}`,
    `Payment Method: ${paymentLabel}`,
    `Status: Pending Payment`,
    ``,
    `PAYMENT INSTRUCTIONS:`,
    paymentInstructions,
    waHref ? `WhatsApp: ${waHref}` : '',
    ``,
    `ITEMS:`,
    formatOrderLinesText(order, config),
    ``,
    `Subtotal: ${formatWholesalePrice(order.subtotalMinor, config)}`,
    (order.promoDiscountMinor || 0) > 0
      ? `${order.promoLabel || 'Seasonal Offer'}: -${formatWholesalePrice(order.promoDiscountMinor || 0, config)}`
      : '',
    order.cryptoDiscountMinor > 0
      ? `Crypto 5% Discount: -${formatWholesalePrice(order.cryptoDiscountMinor, config)}`
      : '',
    `Delivery: ${formatWholesalePrice(order.deliveryCostMinor, config)}`,
    `VAT (20%): ${formatWholesalePrice(order.vatMinor, config)}`,
    `TOTAL: ${totalFormatted}`,
    ``,
    `SHIPPING TO:`,
    `${order.customerName}`,
    `${order.addressLine1}, ${order.city}, ${order.postcode}, ${countryName}`,
    order.customerPhone ? `Phone: ${order.customerPhone}` : '',
    ``,
    `Need help? Reply to ${brand.support.email}${waHref ? ` or WhatsApp: ${waHref}` : '.'}`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    subject: `Order Confirmed ${order.reference} — ${totalFormatted} | ${brand.name}`,
    html: renderEmailLayout({
      preheader: `Order ${order.reference} confirmed (${totalFormatted}). View your items & payment instructions.`,
      badgeText: 'Customer Copy',
      badgeVariant: 'customer',
      title: 'Order Confirmation',
      subtitle: `Thank you for ordering with ${brand.name}. Quote reference ${order.reference} for support.`,
      bodyHtml,
      footerNote: '30-day return guarantee on unopened products in original sealed packaging.',
    }),
    text,
  }
}

export function buildOrderAdminEmail(
  order: WholesaleOrderRecord,
  config: WholesaleConfig,
): RenderedEmailTemplate {
  const totalFormatted = formatWholesalePrice(order.totalMinor, config)
  const totalUnits = order.lines.reduce((sum, l) => sum + l.quantity, 0)
  const countryName = getCountryName(order.country)
  const siteUrl = getPublicSiteUrl()

  const kpiHtml = `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:20px;">
    <tr>
      <td width="33%" style="padding:12px;background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:10px 0 0 10px;text-align:center;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:${brand.colors.muted};letter-spacing:0.06em;">Order Total</div>
        <div style="font-family:${DISPLAY_FONT_STACK};font-size:22px;font-weight:700;color:${brand.colors.ink};margin-top:4px;">${escapeHtml(totalFormatted)}</div>
      </td>
      <td width="33%" style="padding:12px;background-color:${brand.colors.paper};border-top:1px solid ${brand.colors.border};border-bottom:1px solid ${brand.colors.border};text-align:center;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:${brand.colors.muted};letter-spacing:0.06em;">Units</div>
        <div style="font-family:${DISPLAY_FONT_STACK};font-size:22px;font-weight:700;color:#5D0261;margin-top:4px;">${totalUnits}</div>
      </td>
      <td width="34%" style="padding:12px;background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:0 10px 10px 0;text-align:center;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:${brand.colors.muted};letter-spacing:0.06em;">Payment</div>
        <div style="font-family:${DISPLAY_FONT_STACK};font-size:18px;font-weight:700;color:${brand.colors.ink};margin-top:6px;">${order.paymentMethod === 'crypto' ? 'CRYPTO (-5%)' : 'BANK TRANSFER'}</div>
      </td>
    </tr>
  </table>`

  const bodyHtml = `
    ${kpiHtml}
    ${buildOrderAddressHtml(order)}
    ${buildOrderLineItemsHtml(order, config)}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="padding-right:10px;padding-bottom:8px;">
          ${renderButton('Open Orders in Admin →', `${siteUrl}/admin?tab=orders`, 'dark')}
        </td>
        <td style="padding-bottom:8px;">
          ${renderButton(
            'Reply to Customer',
            `mailto:${order.customerEmail}?subject=${encodeURIComponent(`Pharmaqo Order ${order.reference} — Payment & Dispatch Details`)}`,
            'accent',
          )}
        </td>
      </tr>
    </table>`

  const text = [
    `[ADMIN ALERT] NEW STOREFRONT ORDER — ${order.reference}`,
    `=====================================================`,
    `Total: ${totalFormatted} (${totalUnits} units)`,
    `Payment: ${order.paymentMethod === 'crypto' ? 'Cryptocurrency (5% discount applied)' : 'Bank Transfer'}`,
    `Customer: ${order.customerName} <${order.customerEmail}>`,
    order.customerPhone ? `Phone: ${order.customerPhone}` : '',
    `Address: ${order.addressLine1}, ${order.city}, ${order.postcode}, ${countryName}`,
    `Placed: ${formatUkDateTime(order.createdAt)}`,
    ``,
    `ITEMS:`,
    formatOrderLinesText(order, config),
    ``,
    `Subtotal: ${formatWholesalePrice(order.subtotalMinor, config)}`,
    order.savingsMinor > 0
      ? `Wholesale Tier Savings: -${formatWholesalePrice(order.savingsMinor, config)}`
      : '',
    (order.promoDiscountMinor || 0) > 0
      ? `${order.promoLabel || 'Seasonal Offer'}: -${formatWholesalePrice(order.promoDiscountMinor || 0, config)}`
      : '',
    order.cryptoDiscountMinor > 0
      ? `Crypto 5% Discount: -${formatWholesalePrice(order.cryptoDiscountMinor, config)}`
      : '',
    `Shipping: ${formatWholesalePrice(order.deliveryCostMinor, config)}`,
    `VAT (20%): ${formatWholesalePrice(order.vatMinor, config)}`,
    `TOTAL: ${totalFormatted}`,
    ``,
    `Manage in Admin: ${siteUrl}/admin?tab=orders`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    subject: `[New Order] ${order.reference} · ${totalFormatted} · ${order.customerName}`,
    html: renderEmailLayout({
      preheader: `New ${totalFormatted} order (${totalUnits} units) from ${order.customerName} (${countryName}).`,
      badgeText: 'Admin Copy',
      badgeVariant: 'admin',
      title: `New Order ${order.reference}`,
      subtitle: `${totalFormatted} via ${order.paymentMethod === 'crypto' ? 'Cryptocurrency' : 'Bank Transfer'} · ${countryName}`,
      bodyHtml,
    }),
    text,
  }
}

export function buildOrderStatusCustomerEmail(
  order: WholesaleOrderRecord,
  config: WholesaleConfig,
): RenderedEmailTemplate {
  const status = order.status || 'pending_payment'
  const meta = ORDER_STATUS_META[status]
  const totalFormatted = formatWholesalePrice(order.totalMinor, config)
  const siteUrl = getPublicSiteUrl()

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
      Hi <strong>${escapeHtml(order.customerName)}</strong>, there has been an update to your Pharmaqo order <strong>${escapeHtml(order.reference)}</strong>.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${meta.badgeBg};border:1px solid ${brand.colors.border};border-radius:12px;margin-bottom:20px;">
      <tr>
        <td style="padding:18px;">
          <div style="font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${meta.badgeText};">
            Current Status: ${escapeHtml(meta.label)}
          </div>
          <p style="margin:6px 0 0 0;font-size:13px;line-height:1.55;color:${brand.colors.ink};">
            ${escapeHtml(meta.description)}
          </p>
        </td>
      </tr>
    </table>

    ${buildOrderLineItemsHtml(order, config)}
    ${renderButton('Visit Storefront', `${siteUrl}/shop`, 'dark')}`

  const text = [
    `PHARMAQO — ORDER STATUS UPDATE (${order.reference})`,
    `Status: ${meta.label}`,
    meta.description,
    ``,
    `Order Total: ${totalFormatted}`,
    formatOrderLinesText(order, config),
    ``,
    `Support: ${brand.support.email} | WhatsApp: ${siteUrl}/contact/whatsapp?loc=email | Telegram: ${siteUrl}/contact/telegram?loc=email`,
  ].join('\n')

  return {
    subject: `Order ${order.reference} Update: ${meta.label} | ${brand.name}`,
    html: renderEmailLayout({
      preheader: `Your Pharmaqo order ${order.reference} is now marked as ${meta.label}.`,
      badgeText: meta.label,
      badgeVariant: status === 'cancelled' ? 'warning' : 'customer',
      title: `Order ${meta.label}`,
      subtitle: `Update for order reference ${order.reference}`,
      bodyHtml,
    }),
    text,
  }
}

export function buildWholesaleInquiryCustomerEmail(
  inquiry: WholesaleInquiryRecord,
  config: WholesaleConfig,
): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()
  const waHref = getWhatsAppHref(
    config.whatsappNumber,
    `Hello Pharmaqo Wholesale team, I submitted bulk inquiry ${inquiry.id} for ${inquiry.estimatedQuantity} units${inquiry.productInterest ? ` (${inquiry.productInterest})` : ''}.`,
  )

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
      Hi <strong>${escapeHtml(inquiry.name)}</strong>, we have logged your wholesale trade inquiry. Our UK wholesale desk will reply within <strong>24 business hours</strong> with tiered pricing, lead times, and allocation availability.
    </p>

    ${renderKeyValueCard([
      {
        label: 'Inquiry Reference',
        valueHtml: `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(inquiry.id)}</span>`,
      },
      {
        label: 'Estimated Quantity',
        valueHtml: `${inquiry.estimatedQuantity.toLocaleString('en-GB')} units`,
      },
      {
        label: 'Product Interest',
        valueHtml: escapeHtml(inquiry.productInterest || 'General Catalog'),
      },
      { label: 'Phone', valueHtml: escapeHtml(inquiry.phone || 'Not provided') },
      { label: 'Submitted At', valueHtml: escapeHtml(formatUkDateTime(inquiry.createdAt)) },
    ])}

    <div style="background-color:${brand.colors.paper};border-left:4px solid ${brand.colors.accent};border-radius:8px;padding:14px 16px;margin-bottom:22px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#5D0261;margin-bottom:4px;">
        Your Requirements
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:${brand.colors.ink};white-space:pre-wrap;">${escapeHtml(inquiry.message)}</p>
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        ${
          waHref
            ? `<td style="padding-right:10px;padding-bottom:8px;">${renderButton('Fast-Track on WhatsApp →', waHref, 'accent')}</td>`
            : ''
        }
        <td style="padding-bottom:8px;">${renderButton('Open Bulk Builder', `${siteUrl}/wholesale`, 'dark')}</td>
      </tr>
    </table>`

  const text = [
    `PHARMAQO WHOLESALE — INQUIRY RECEIVED (${inquiry.id})`,
    `===================================================`,
    `Hi ${inquiry.name},`,
    `Thank you for contacting our UK Wholesale Trade Desk. We will reply within 24 business hours.`,
    ``,
    `Reference: ${inquiry.id}`,
    `Estimated Quantity: ${inquiry.estimatedQuantity} units`,
    `Product Interest: ${inquiry.productInterest || 'General Catalog'}`,
    `Phone: ${inquiry.phone || 'Not provided'}`,
    ``,
    `Message:`,
    inquiry.message,
    ``,
    waHref ? `Chat on WhatsApp: ${waHref}` : '',
    `Bulk Order Builder: ${siteUrl}/wholesale`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    subject: `Wholesale Inquiry Received (${inquiry.id}) — ${brand.name}`,
    html: renderEmailLayout({
      preheader: `Reference ${inquiry.id} received for ${inquiry.estimatedQuantity} units. Our UK trade desk will reply shortly.`,
      badgeText: 'Customer Copy',
      badgeVariant: 'customer',
      title: 'Wholesale Inquiry Received',
      subtitle: 'Direct UK Bulk Fulfillment & Trade Desk',
      bodyHtml,
    }),
    text,
  }
}

export function buildWholesaleInquiryAdminEmail(
  inquiry: WholesaleInquiryRecord,
): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()

  const bodyHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5EAF8;border:1px solid #5D0261;border-radius:12px;margin-bottom:20px;">
      <tr>
        <td style="padding:16px 18px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#5D0261;">
            Estimated Order Volume
          </div>
          <div style="font-family:${DISPLAY_FONT_STACK};font-size:28px;font-weight:700;color:${brand.colors.ink};margin-top:2px;">
            ${inquiry.estimatedQuantity.toLocaleString('en-GB')} Units
          </div>
        </td>
      </tr>
    </table>

    ${renderKeyValueCard([
      {
        label: 'Inquiry ID',
        valueHtml: `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(inquiry.id)}</span>`,
      },
      { label: 'Contact Name', valueHtml: escapeHtml(inquiry.name) },
      {
        label: 'Email',
        valueHtml: `<a href="mailto:${escapeHtml(inquiry.email)}" style="color:#5D0261;text-decoration:none;">${escapeHtml(inquiry.email)}</a>`,
      },
      { label: 'Phone', valueHtml: escapeHtml(inquiry.phone || 'Not provided') },
      {
        label: 'Product Interest',
        valueHtml: escapeHtml(inquiry.productInterest || 'Not specified'),
      },
      { label: 'Submitted', valueHtml: escapeHtml(formatUkDateTime(inquiry.createdAt)) },
    ])}

    <div style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:10px;padding:16px;margin-bottom:22px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${brand.colors.muted};margin-bottom:6px;">
        Customer Message
      </div>
      <p style="margin:0;font-size:13px;line-height:1.65;color:${brand.colors.ink};white-space:pre-wrap;">${escapeHtml(inquiry.message)}</p>
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="padding-right:10px;padding-bottom:8px;">
          ${renderButton(
            `Reply to ${inquiry.name}`,
            `mailto:${inquiry.email}?subject=${encodeURIComponent(`Re: Pharmaqo Wholesale Quote (${inquiry.estimatedQuantity} units · ${inquiry.id})`)}`,
            'accent',
          )}
        </td>
        <td style="padding-bottom:8px;">
          ${renderButton('View in Admin →', `${siteUrl}/admin?tab=inquiries`, 'dark')}
        </td>
      </tr>
    </table>`

  const text = [
    `[ADMIN ALERT] NEW WHOLESALE INQUIRY (${inquiry.id})`,
    `====================================================`,
    `Name: ${inquiry.name}`,
    `Email: ${inquiry.email}`,
    `Phone: ${inquiry.phone || 'Not provided'}`,
    `Estimated Quantity: ${inquiry.estimatedQuantity} units`,
    `Product Interest: ${inquiry.productInterest || 'Not specified'}`,
    `Submitted: ${formatUkDateTime(inquiry.createdAt)}`,
    ``,
    `Message:`,
    inquiry.message,
    ``,
    `Open Admin: ${siteUrl}/admin?tab=inquiries`,
  ].join('\n')

  return {
    subject: `[Wholesale Lead] ${inquiry.estimatedQuantity} units — ${inquiry.name} (${inquiry.id})`,
    html: renderEmailLayout({
      preheader: `Bulk trade inquiry from ${inquiry.name} for ${inquiry.estimatedQuantity} units.`,
      badgeText: 'Admin Copy',
      badgeVariant: 'admin',
      title: 'New Wholesale Inquiry',
      subtitle: `${inquiry.name} requested pricing for ${inquiry.estimatedQuantity.toLocaleString('en-GB')} units`,
      bodyHtml,
    }),
    text,
  }
}

export function buildContactCustomerEmail(record: ContactMessageRecord): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()
  const waHref = getWhatsAppHref(
    brand.support.whatsapp,
    `Hello Pharmaqo Support, following up on my support message ${record.reference}.`,
  )

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
      Hi <strong>${escapeHtml(record.name)}</strong>, thank you for contacting <strong>${escapeHtml(brand.name)}</strong> UK Support. Your enquiry has been received and our team will respond within <strong>24 business hours</strong>.
    </p>

    ${renderKeyValueCard([
      {
        label: 'Ticket Reference',
        valueHtml: `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(record.reference)}</span>`,
      },
      { label: 'Subject / Batch Ref', valueHtml: escapeHtml(record.subject || 'General Enquiry') },
      { label: 'Submitted At', valueHtml: escapeHtml(formatUkDateTime(record.createdAt)) },
    ])}

    <div style="background-color:${brand.colors.paper};border-left:4px solid ${brand.colors.accent};border-radius:8px;padding:14px 16px;margin-bottom:22px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#5D0261;margin-bottom:4px;">
        Your Message Copy
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:${brand.colors.ink};white-space:pre-wrap;">${escapeHtml(record.message)}</p>
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        ${
          waHref
            ? `<td style="padding-right:10px;padding-bottom:8px;">${renderButton('Message on WhatsApp →', waHref, 'accent')}</td>`
            : ''
        }
        <td style="padding-bottom:8px;">${renderButton('View Lab Reports', `${siteUrl}/lab-test`, 'outline')}</td>
      </tr>
    </table>`

  const text = [
    `PHARMAQO SUPPORT — MESSAGE RECEIVED (${record.reference})`,
    `======================================================`,
    `Hi ${record.name},`,
    `Thank you for contacting Pharmaqo UK Support. We will respond within 24 business hours.`,
    ``,
    `Ticket Reference: ${record.reference}`,
    `Subject / Batch: ${record.subject || 'General Enquiry'}`,
    `Submitted: ${formatUkDateTime(record.createdAt)}`,
    ``,
    `Your Message:`,
    record.message,
    ``,
    `Support Email: ${brand.support.email}`,
    waHref ? `WhatsApp: ${waHref}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return {
    subject: `Support Message Received (${record.reference}) | ${brand.name}`,
    html: renderEmailLayout({
      preheader: `Ticket ${record.reference} created. Our UK support desk will reply within 24 business hours.`,
      badgeText: 'Customer Copy',
      badgeVariant: 'customer',
      title: 'Message Received',
      subtitle: `Reference ${record.reference} · UK Customer & Batch Support`,
      bodyHtml,
    }),
    text,
  }
}

export function buildContactAdminEmail(record: ContactMessageRecord): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()

  const bodyHtml = `
    ${renderKeyValueCard([
      {
        label: 'Ticket Reference',
        valueHtml: `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(record.reference)}</span>`,
      },
      { label: 'Sender Name', valueHtml: escapeHtml(record.name) },
      {
        label: 'Sender Email',
        valueHtml: `<a href="mailto:${escapeHtml(record.email)}" style="color:#5D0261;text-decoration:none;">${escapeHtml(record.email)}</a>`,
      },
      { label: 'Subject / Batch Ref', valueHtml: escapeHtml(record.subject || 'General Enquiry') },
      { label: 'Received At', valueHtml: escapeHtml(formatUkDateTime(record.createdAt)) },
    ])}

    <div style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:10px;padding:16px;margin-bottom:22px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${brand.colors.muted};margin-bottom:6px;">
        Message Content
      </div>
      <p style="margin:0;font-size:13px;line-height:1.65;color:${brand.colors.ink};white-space:pre-wrap;">${escapeHtml(record.message)}</p>
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="padding-right:10px;padding-bottom:8px;">
          ${renderButton(
            `Reply to ${record.name}`,
            `mailto:${record.email}?subject=${encodeURIComponent(`Re: ${record.subject || 'Pharmaqo Support'} (${record.reference})`)}`,
            'accent',
          )}
        </td>
        <td style="padding-bottom:8px;">
          ${renderButton('Open Messages in Admin →', `${siteUrl}/admin?tab=messages`, 'dark')}
        </td>
      </tr>
    </table>`

  const text = [
    `[ADMIN ALERT] NEW CONTACT SUPPORT MESSAGE (${record.reference})`,
    `=============================================================`,
    `From: ${record.name} <${record.email}>`,
    `Subject / Batch: ${record.subject || 'General Enquiry'}`,
    `Received: ${formatUkDateTime(record.createdAt)}`,
    ``,
    `Message:`,
    record.message,
    ``,
    `Manage in Admin: ${siteUrl}/admin?tab=messages`,
  ].join('\n')

  return {
    subject: `[Contact] ${record.subject || 'Support Message'} — ${record.name} (${record.reference})`,
    html: renderEmailLayout({
      preheader: `New support message from ${record.name}: ${record.subject || record.message.slice(0, 60)}`,
      badgeText: 'Admin Copy',
      badgeVariant: 'admin',
      title: 'New Contact Message',
      subtitle: `${record.name} (${record.email}) submitted a support enquiry`,
      bodyHtml,
    }),
    text,
  }
}

export function buildNewsletterCustomerEmail(
  subscriber: NewsletterSubscriberRecord,
): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:${brand.colors.ink};">
      Welcome to <strong>${escapeHtml(brand.name)} Training &amp; Nutrition Notes</strong>. You are now subscribed with <strong>${escapeHtml(subscriber.email)}</strong>.
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:${brand.colors.muted};">
      We send concise updates covering independent UK batch lab certificates, formulation briefs, stock replenishment notices, and volume-tier releases. No spam — unsubscribe anytime by replying to this email.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5EAF8;border:1px solid #5D0261;border-radius:12px;margin-bottom:22px;">
      <tr>
        <td style="padding:18px;">
          <div style="font-family:${DISPLAY_FONT_STACK};font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5D0261;margin-bottom:8px;">
            Quick Storefront Access
          </div>
          <div style="font-size:13px;line-height:1.75;color:${brand.colors.ink};">
            &bull; <strong>96 Formulations:</strong> Shop verified UK inventory with fast tracked delivery<br />
            &bull; <strong>Wholesale Tiers:</strong> Automatic 10–30% bulk discounts from 6+ units<br />
            &bull; <strong>Lab Verified:</strong> Inspect certificate scans &amp; batch HPLC reports online
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="padding-right:10px;padding-bottom:8px;">
          ${renderButton('Browse Full Catalog', `${siteUrl}/shop`, 'accent')}
        </td>
        <td style="padding-bottom:8px;">
          ${renderButton('View Lab Reports', `${siteUrl}/lab-test`, 'dark')}
        </td>
      </tr>
    </table>`

  const text = [
    `WELCOME TO PHARMAQO TRAINING & NUTRITION NOTES`,
    `================================================`,
    `You are now subscribed with ${subscriber.email}.`,
    `Expect concise emails covering independent UK lab reports, stock updates, and wholesale tier drops.`,
    ``,
    `Browse Shop: ${siteUrl}/shop`,
    `Wholesale & Bulk: ${siteUrl}/wholesale`,
    `Lab Reports: ${siteUrl}/lab-test`,
    ``,
    `To unsubscribe anytime, reply to ${brand.support.email}.`,
  ].join('\n')

  return {
    subject: `Welcome to ${brand.name} Training & Nutrition Notes`,
    html: renderEmailLayout({
      preheader: `You're subscribed to Pharmaqo Training & Nutrition Notes. Explore our lab-tested catalog.`,
      badgeText: 'Subscriber Copy',
      badgeVariant: 'customer',
      title: 'Welcome to Pharmaqo Notes',
      subtitle: 'Performance Fuel. Science Led. Independent Lab Updates & Stock Alerts.',
      bodyHtml,
      footerNote: `Subscribed email: ${subscriber.email}. Reply anytime to unsubscribe.`,
    }),
    text,
  }
}

export function buildNewsletterAdminEmail(
  subscriber: NewsletterSubscriberRecord,
  totalSubscribers: number,
): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()

  const bodyHtml = `
    ${renderKeyValueCard([
      {
        label: 'Subscriber Email',
        valueHtml: `<a href="mailto:${escapeHtml(subscriber.email)}" style="color:#5D0261;text-decoration:none;">${escapeHtml(subscriber.email)}</a>`,
      },
      { label: 'Source', valueHtml: escapeHtml(subscriber.source || 'homepage') },
      { label: 'Total Subscribers', valueHtml: `${totalSubscribers}` },
      { label: 'Subscribed At', valueHtml: escapeHtml(formatUkDateTime(subscriber.createdAt)) },
    ])}

    ${renderButton('View Subscribers in Admin →', `${siteUrl}/admin?tab=messages`, 'dark')}`

  const text = [
    `[ADMIN ALERT] NEW NEWSLETTER SUBSCRIBER`,
    `=======================================`,
    `Email: ${subscriber.email}`,
    `Source: ${subscriber.source || 'homepage'}`,
    `Total Subscribers: ${totalSubscribers}`,
    `Subscribed At: ${formatUkDateTime(subscriber.createdAt)}`,
    ``,
    `Admin Dashboard: ${siteUrl}/admin?tab=messages`,
  ].join('\n')

  return {
    subject: `[Newsletter] New subscriber: ${subscriber.email} (${totalSubscribers} total)`,
    html: renderEmailLayout({
      preheader: `${subscriber.email} joined Pharmaqo Training & Nutrition Notes (${totalSubscribers} total).`,
      badgeText: 'Admin Copy',
      badgeVariant: 'admin',
      title: 'New Newsletter Signup',
      subtitle: `${subscriber.email} joined the storefront mailing list`,
      bodyHtml,
    }),
    text,
  }
}

function buildInvoiceLineItemsHtml(invoice: WholesaleInvoiceData): string {
  const rows = invoice.lines
    .map((line) => {
      return `
      <tr>
        <td style="padding:12px 10px;border-bottom:1px solid ${brand.colors.border};vertical-align:top;">
          <div style="font-size:13px;font-weight:700;color:${brand.colors.ink};line-height:1.35;">
            ${escapeHtml(line.productName)}
          </div>
          <div style="font-size:11px;color:#5D0261;font-weight:600;margin-top:2px;">
            Size / Pack: ${escapeHtml(line.variant)} &middot; Qty: ${line.quantity} &times; ${escapeHtml(formatInvoiceCurrency(line.unitPriceMinor, invoice))}
            ${
              line.discountPercent > 0
                ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;background-color:#F5EAF8;color:#5D0261;font-weight:700;font-size:10px;">${escapeHtml(line.tierLabel)} (-${line.discountPercent}%)</span>`
                : ''
            }
          </div>
          <div style="font-size:11px;color:${brand.colors.muted};margin-top:3px;">
            SKU: ${escapeHtml(line.handle)} &middot; Category: ${escapeHtml(line.category)}
          </div>
        </td>
        <td align="right" style="padding:12px 10px;border-bottom:1px solid ${brand.colors.border};vertical-align:top;font-size:13px;font-weight:700;color:${brand.colors.ink};white-space:nowrap;">
          ${escapeHtml(formatInvoiceCurrency(line.lineTotalMinor, invoice))}
        </td>
      </tr>`
    })
    .join('')

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${brand.colors.border};border-radius:12px;overflow:hidden;margin-bottom:18px;">
    <tr style="background-color:${brand.colors.ink};">
      <td style="padding:10px 12px;font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FFFFFF;">
        Selected Items (${invoice.skuCount} SKUs · ${invoice.totalUnits} Units)
      </td>
      <td align="right" style="padding:10px 12px;font-family:${DISPLAY_FONT_STACK};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#D98CE6;">
        Line Total
      </td>
    </tr>
    ${rows}
  </table>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.colors.paper};border:1px solid ${brand.colors.border};border-radius:12px;padding:6px 14px;margin-bottom:20px;">
    <tr>
      <td style="padding:8px 0;font-size:12px;color:${brand.colors.muted};">Retail Value (excl. VAT)</td>
      <td align="right" style="padding:8px 0;font-size:12px;color:${brand.colors.muted};text-decoration:line-through;">${escapeHtml(formatInvoiceCurrency(invoice.retailTotalMinor, invoice))}</td>
    </tr>
    ${
      invoice.savingsMinor > 0
        ? `
    <tr>
      <td style="padding:6px 0;font-size:12px;font-weight:700;color:#5D0261;">Wholesale Tier Savings</td>
      <td align="right" style="padding:6px 0;font-size:12px;font-weight:700;color:#5D0261;">-${escapeHtml(formatInvoiceCurrency(invoice.savingsMinor, invoice))}</td>
    </tr>`
        : ''
    }
    <tr>
      <td style="padding:8px 0;font-size:12px;color:${brand.colors.muted};">Order Subtotal (excl. VAT)</td>
      <td align="right" style="padding:8px 0;font-size:12px;font-weight:700;color:${brand.colors.ink};">${escapeHtml(formatInvoiceCurrency(invoice.subtotalMinor, invoice))}</td>
    </tr>
    <tr>
      <td style="padding:6px 0 10px 0;font-size:12px;color:${brand.colors.muted};border-bottom:1px solid ${brand.colors.border};">UK VAT (20%)</td>
      <td align="right" style="padding:6px 0 10px 0;font-size:12px;font-weight:600;color:${brand.colors.ink};border-bottom:1px solid ${brand.colors.border};">${escapeHtml(formatInvoiceCurrency(invoice.vatMinor, invoice))}</td>
    </tr>
    <tr>
      <td style="padding:12px 0 6px 0;font-family:${DISPLAY_FONT_STACK};font-size:16px;font-weight:700;text-transform:uppercase;color:${brand.colors.ink};">Estimated Total (incl. VAT)</td>
      <td align="right" style="padding:12px 0 6px 0;font-family:${DISPLAY_FONT_STACK};font-size:22px;font-weight:700;color:${brand.colors.ink};">${escapeHtml(formatInvoiceCurrency(invoice.totalWithVatMinor, invoice))}</td>
    </tr>
    <tr>
      <td colspan="2" style="padding:4px 0 6px 0;font-size:11px;color:${brand.colors.muted};">
        Delivery (UK Royal Mail £15 / DPD £30 / Europe £25–£45) calculated at checkout. Pay via Cryptocurrency for an extra 5% off subtotal (${escapeHtml(formatInvoiceCurrency(invoice.cryptoTotalWithVatMinor, invoice))} est. incl. VAT).
      </td>
    </tr>
  </table>`
}

function formatInvoiceLinesText(invoice: WholesaleInvoiceData): string {
  return invoice.lines
    .map((line, idx) => {
      const meta = [
        `Size/Pack: ${line.variant}`,
        `Category: ${line.category}`,
        `SKU: ${line.handle}`,
      ].join(' | ')
      return `${idx + 1}. ${line.productName} (${meta})\n   Qty: ${line.quantity} x ${formatInvoiceCurrency(line.unitPriceMinor, invoice)} (${line.tierLabel}, -${line.discountPercent}%) = ${formatInvoiceCurrency(line.lineTotalMinor, invoice)}`
    })
    .join('\n')
}

export function buildWholesaleInvoiceCustomerEmail(
  invoice: WholesaleInvoiceData,
  config: WholesaleConfig,
): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()
  const totalFormatted = formatInvoiceCurrency(invoice.totalWithVatMinor, invoice)
  const greetingName = invoice.customerName || invoice.companyName || 'there'
  const waHref = getWhatsAppHref(
    config.whatsappNumber,
    `Hello Pharmaqo, I'm reviewing Wholesale Pro-Forma Invoice ${invoice.reference} (${totalFormatted} incl. VAT, ${invoice.totalUnits} units). Could you assist me?`,
  )

  const buyerMetaRows = [
    { label: 'Invoice Reference', valueHtml: escapeHtml(invoice.reference) },
    { label: 'Issued (UK)', valueHtml: escapeHtml(formatUkDateTime(invoice.issuedAtIso)) },
    ...(invoice.companyName
      ? [{ label: 'Company / Organisation', valueHtml: escapeHtml(invoice.companyName) }]
      : []),
    ...(invoice.customerName
      ? [{ label: 'Prepared For', valueHtml: escapeHtml(invoice.customerName) }]
      : []),
    {
      label: 'PDF Attachment',
      valueHtml: escapeHtml(`Pharmaqo-Wholesale-Invoice-${invoice.reference}.pdf`),
    },
  ]

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:${brand.colors.ink};">
      Hi ${escapeHtml(greetingName)}, please find your itemized <strong>Pharmaqo Wholesale Pro-Forma Invoice</strong> attached as a PDF and summarized below. All pricing, tier discounts, pack sizes, and 20% UK VAT are calculated directly from our live catalog.
    </p>

    ${renderKeyValueCard(buyerMetaRows)}

    ${
      invoice.notes
        ? `<div style="margin-bottom:18px;padding:12px 14px;border-radius:10px;border:1px solid ${brand.colors.border};background-color:${brand.colors.paper};font-size:12px;color:${brand.colors.ink};"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</div>`
        : ''
    }

    ${buildInvoiceLineItemsHtml(invoice)}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;">
      <tr>
        <td style="padding-right:10px;padding-bottom:8px;">
          ${renderButton('Continue to Bulk Builder / Checkout →', `${siteUrl}/wholesale#bulk-order-builder`, 'accent')}
        </td>
        ${
          waHref
            ? `<td style="padding-bottom:8px;">${renderButton('Discuss on WhatsApp', waHref, 'dark')}</td>`
            : ''
        }
      </tr>
    </table>`

  const text = [
    `PHARMAQO WHOLESALE PRO-FORMA INVOICE — ${invoice.reference}`,
    `==========================================================`,
    `Issued: ${formatUkDateTime(invoice.issuedAtIso)}`,
    invoice.companyName ? `Company: ${invoice.companyName}` : '',
    invoice.customerName ? `Prepared For: ${invoice.customerName}` : '',
    `Attached PDF: Pharmaqo-Wholesale-Invoice-${invoice.reference}.pdf`,
    invoice.notes ? `Notes: ${invoice.notes}` : '',
    ``,
    `SELECTED PRODUCTS (${invoice.skuCount} SKUs, ${invoice.totalUnits} units):`,
    formatInvoiceLinesText(invoice),
    ``,
    `Retail Value (excl. VAT): ${formatInvoiceCurrency(invoice.retailTotalMinor, invoice)}`,
    `Wholesale Tier Savings: -${formatInvoiceCurrency(invoice.savingsMinor, invoice)}`,
    `Subtotal (excl. VAT): ${formatInvoiceCurrency(invoice.subtotalMinor, invoice)}`,
    `UK VAT (20%): ${formatInvoiceCurrency(invoice.vatMinor, invoice)}`,
    `ESTIMATED TOTAL (INCL. VAT): ${totalFormatted}`,
    `Est. Total with 5% Crypto Discount: ${formatInvoiceCurrency(invoice.cryptoTotalWithVatMinor, invoice)}`,
    ``,
    `Continue on Storefront: ${siteUrl}/wholesale#bulk-order-builder`,
    waHref ? `WhatsApp Support: ${waHref}` : `Email Support: ${brand.support.email}`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    subject: `Pharmaqo Wholesale Invoice ${invoice.reference} — ${totalFormatted} (${invoice.totalUnits} units)`,
    html: renderEmailLayout({
      preheader: `Your Pharmaqo wholesale pro-forma invoice ${invoice.reference} (${totalFormatted} incl. VAT) is attached.`,
      badgeText: 'Pro-Forma Invoice',
      badgeVariant: 'customer',
      title: `Invoice ${invoice.reference}`,
      subtitle: `${invoice.skuCount} selected products · ${invoice.totalUnits} units · ${totalFormatted} incl. VAT`,
      bodyHtml,
      footerNote: `Pro-forma invoice ${invoice.reference} issued by ${brand.legalName} (VAT GB389201842).`,
    }),
    text,
  }
}

export function buildWholesaleInvoiceAdminEmail(
  invoice: WholesaleInvoiceData,
): RenderedEmailTemplate {
  const siteUrl = getPublicSiteUrl()
  const totalFormatted = formatInvoiceCurrency(invoice.totalWithVatMinor, invoice)

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:${brand.colors.ink};">
      A customer generated and emailed a <strong>Wholesale Pro-Forma Invoice</strong> from the Bulk Order Builder. Full PDF attached for reference.
    </p>

    ${renderKeyValueCard([
      { label: 'Invoice Ref', valueHtml: escapeHtml(invoice.reference) },
      {
        label: 'Recipient Email',
        valueHtml: `<a href="mailto:${escapeHtml(invoice.customerEmail || '')}" style="color:#5D0261;text-decoration:none;">${escapeHtml(invoice.customerEmail || '—')}</a>`,
      },
      {
        label: 'Buyer / Company',
        valueHtml: escapeHtml(
          [invoice.companyName, invoice.customerName].filter(Boolean).join(' — ') ||
            'Not specified',
        ),
      },
      {
        label: 'Selected Volume',
        valueHtml: `${invoice.skuCount} SKUs · ${invoice.totalUnits} units`,
      },
      { label: 'Estimated Total (incl. VAT)', valueHtml: escapeHtml(totalFormatted) },
    ])}

    ${buildInvoiceLineItemsHtml(invoice)}

    ${renderButton('Open Admin Dashboard →', `${siteUrl}/admin?tab=inquiries`, 'dark')}`

  const text = [
    `[ADMIN ALERT] WHOLESALE INVOICE EMAILED — ${invoice.reference}`,
    `Recipient: ${invoice.customerEmail || '—'}`,
    `Buyer/Company: ${[invoice.companyName, invoice.customerName].filter(Boolean).join(' — ') || 'Not specified'}`,
    `Volume: ${invoice.skuCount} SKUs / ${invoice.totalUnits} units`,
    `Total (incl. VAT): ${totalFormatted}`,
    ``,
    formatInvoiceLinesText(invoice),
    ``,
    `Admin Dashboard: ${siteUrl}/admin?tab=inquiries`,
  ].join('\n')

  return {
    subject: `[Wholesale Invoice] ${invoice.reference} · ${totalFormatted} · ${invoice.customerEmail || 'Buyer'}`,
    html: renderEmailLayout({
      preheader: `Wholesale invoice ${invoice.reference} (${totalFormatted}) emailed to ${invoice.customerEmail || 'buyer'}.`,
      badgeText: 'Admin Copy',
      badgeVariant: 'admin',
      title: `Wholesale Invoice ${invoice.reference}`,
      subtitle: `${invoice.totalUnits} units · ${totalFormatted} · ${invoice.customerEmail || ''}`,
      bodyHtml,
    }),
    text,
  }
}
