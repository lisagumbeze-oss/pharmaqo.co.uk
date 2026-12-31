import crypto from 'node:crypto'
import { brand } from '@/lib/brand'
import { categories, getProductByHandle, products, type Product } from '@/lib/data'
import {
  formatWholesalePrice,
  getProductLineTotal,
  getStorefrontWholesaleConfig,
  priceStorefrontCart,
  resolveVariantBasePriceMinor,
} from '@/lib/wholesale'
import {
  contactChannelsConfig,
  type ContactChannel,
  type ContactContextType,
} from '@/lib/contact-channels'

const SITE_URL = brand.url.replace(/\/+$/, '')

/**
 * Normalize & validate WhatsApp number from server environment variable.
 * Strips spaces, dashes, brackets, and `+`. Must be 8-15 digits with no leading zero.
 */
export function getServerWhatsAppNumber(): string | null {
  const raw = (process.env.WHATSAPP_NUMBER || '').trim()
  if (!raw) return null
  const digits = raw.replace(/[\s\-()+]/g, '')
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null
  return digits
}

/**
 * Normalize & validate Telegram public username from server environment variable.
 * Strips leading `@` or `t.me/` prefix. Must be 5-32 chars, letters/digits/underscores, starting with a letter.
 */
export function getServerTelegramUsername(): string | null {
  const raw = (process.env.TELEGRAM_USERNAME || '').trim()
  if (!raw) return null
  const cleaned = raw
    .replace(/^https?:\/\/(www\.)?t\.me\//i, '')
    .replace(/^t\.me\//i, '')
    .replace(/^@+/, '')
    .replace(/\/.*$/, '')
    .trim()
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(cleaned)) return null
  return cleaned
}

function getOrderTokenSecret(): string {
  return (
    process.env.CONTACT_ORDER_TOKEN_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    'pharmaqo-contact-order-token-fallback-key'
  )
}

const ORDER_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days

/**
 * Sign an expiring HMAC token for an order reference so order contact links
 * never accept arbitrary untrusted order numbers via query params.
 */
export function signOrderContactToken(orderReference: string): string {
  const cleanRef = orderReference.trim().slice(0, 64)
  const exp = Date.now() + ORDER_TOKEN_TTL_MS
  const payload = Buffer.from(JSON.stringify({ r: cleanRef, e: exp })).toString('base64url')
  const sig = crypto.createHmac('sha256', getOrderTokenSecret()).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifyOrderContactToken(token: string | null): string | null {
  if (!token || !token.includes('.')) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const expected = crypto
    .createHmac('sha256', getOrderTokenSecret())
    .update(payload)
    .digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      r?: unknown
      e?: unknown
    }
    if (typeof parsed.r !== 'string' || typeof parsed.e !== 'number') return null
    if (Date.now() > parsed.e) return null
    return parsed.r.trim().slice(0, 64)
  } catch {
    return null
  }
}

function findProductByIdentifier(idOrHandle: string | null): Product | null {
  if (!idOrHandle) return null
  const clean = idOrHandle.trim()
  if (!clean) return null
  return (
    getProductByHandle(clean) || products.find((p) => p.id === clean || p.handle === clean) || null
  )
}

function sanitizeVariant(raw: string | null): string {
  if (!raw) return ''
  return raw
    .replace(/[\r\n<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

function sanitizeQuantity(raw: string | null): number {
  if (!raw) return 1
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(9999, n)
}

function sanitizeRelativePath(raw: string | null): string {
  if (!raw) return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
  return trimmed.replace(/[\r\n]/g, '').slice(0, 180)
}

function sanitizeTitle(raw: string | null, fallbackPath: string): string {
  if (raw) {
    const cleaned = raw
      .replace(/[\r\n<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90)
    if (cleaned) return cleaned
  }
  if (fallbackPath === '/') return `${brand.name} Storefront`
  const slug = fallbackPath.replace(/^\/+/, '').replace(/\/+$/, '').replace(/-/g, ' ')
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : brand.name
}

interface ParsedItemParam {
  product: Product
  qty: number
  variant: string
}

function parseServerItems(rawItems: string | null): ParsedItemParam[] {
  if (!rawItems) return []
  const chunks = rawItems.split('|').slice(0, 10)
  const resolved: ParsedItemParam[] = []
  for (const chunk of chunks) {
    const [idPart, qtyPart, variantPart] = chunk.split(':')
    const product = findProductByIdentifier(idPart || null)
    if (!product) continue
    const qty = sanitizeQuantity(qtyPart || '1')
    const variant = sanitizeVariant(variantPart || null) || 'Standard'
    resolved.push({ product, qty, variant })
  }
  return resolved
}

function buildCanonicalWithUtm(path: string, channel: ContactChannel, campaign: string): string {
  const cleanPath = path === '/' ? '' : path.startsWith('/') ? path : `/${path}`
  return `${SITE_URL}${cleanPath}?utm_source=${channel}&utm_medium=chat&utm_campaign=${campaign}`
}

function truncateMessageForUrl(message: string, maxEncodedLength = 980): string {
  if (encodeURIComponent(message).length <= maxEncodedLength) {
    return message
  }
  let truncated = message
  while (truncated.length > 40 && encodeURIComponent(`${truncated}…`).length > maxEncodedLength) {
    truncated = truncated.slice(0, Math.floor(truncated.length * 0.85))
  }
  return `${truncated.trimEnd()}…`
}

/**
 * Build the prefilled message completely server-side from trusted catalog data.
 * Never trusts client-supplied prices or product titles.
 */
export function buildContactMessageServer(
  channel: ContactChannel,
  searchParams: URLSearchParams,
): { message: string; context: ContactContextType; productId?: string } {
  const config = getStorefrontWholesaleConfig()
  const rawCtx = (searchParams.get('ctx') || '').toLowerCase()
  const productParam = searchParams.get('p')
  const product = findProductByIdentifier(productParam)

  // 1. Order context (requires valid signed token; otherwise falls back safely)
  if (rawCtx === 'order') {
    const verifiedOrderRef = verifyOrderContactToken(searchParams.get('ot'))
    if (verifiedOrderRef) {
      return {
        context: 'order',
        message: truncateMessageForUrl(
          `Hello ${brand.name}, I have a question about my order #${verifiedOrderRef}.`,
        ),
      }
    }
    // Tampered or expired token: safe general fallback
    return {
      context: 'general',
      message: truncateMessageForUrl(
        `Hello ${brand.name}, I have a question regarding an order on ${brand.domain}.`,
      ),
    }
  }

  // 2. Product context (product page, shop cards, related products)
  if (product) {
    const variant = sanitizeVariant(searchParams.get('v'))
    const qty = sanitizeQuantity(searchParams.get('q'))
    const baseMinor = resolveVariantBasePriceMinor(product, variant || 'Standard')
    const line = getProductLineTotal({ ...product, price: baseMinor }, qty, config)
    const priceFormatted = formatWholesalePrice(line.unitPriceMinor, config)
    const productUrl = buildCanonicalWithUtm(
      `/product/${product.handle}`,
      channel,
      'product_enquiry',
    )

    const lines: string[] = [`Hello ${brand.name}, I'm interested in this product:`, product.name]
    if (variant && variant !== 'Standard') {
      lines.push(`Variant: ${variant}`)
    }
    if (qty > 1) {
      lines.push(`Quantity: ${qty}`)
    }
    if (contactChannelsConfig.showPriceInMessage) {
      lines.push(
        qty > 1
          ? `Price: ${priceFormatted} / unit (${formatWholesalePrice(line.lineTotalMinor, config)} total)`
          : `Price: ${priceFormatted}`,
      )
    }
    lines.push(`SKU: ${product.id}`)
    lines.push(productUrl)
    lines.push('Is it available?')

    return {
      context: 'product',
      productId: product.id,
      message: truncateMessageForUrl(lines.join('\n')),
    }
  }

  // 3. Cart context
  if (rawCtx === 'cart') {
    const parsedItems = parseServerItems(searchParams.get('items'))
    const totalItemsParam = Number.parseInt(searchParams.get('totalItems') || '0', 10)
    if (parsedItems.length > 0) {
      const pricedCart = priceStorefrontCart(
        parsedItems.map((it) => ({
          productId: it.product.id,
          variantKey: it.variant,
          quantity: it.qty,
          variantPriceMinor: resolveVariantBasePriceMinor(it.product, it.variant),
        })),
        config,
      )
      const itemLines = parsedItems.map(
        (it) =>
          `• ${it.product.name}${it.variant !== 'Standard' ? ` (${it.variant})` : ''} × ${it.qty}`,
      )
      if (Number.isFinite(totalItemsParam) && totalItemsParam > parsedItems.length) {
        itemLines.push(`• + ${totalItemsParam - parsedItems.length} more item(s)`)
      }
      const lines = [
        `Hello ${brand.name}, I need help with my cart:`,
        ...itemLines,
        `Cart subtotal: ${formatWholesalePrice(pricedCart.subtotalMinor, config)}`,
      ]
      return {
        context: 'cart',
        message: truncateMessageForUrl(lines.join('\n')),
      }
    }
    return {
      context: 'cart',
      message: truncateMessageForUrl(
        `Hello ${brand.name}, I need help with my basket on ${brand.domain}.`,
      ),
    }
  }

  // 4. Wholesale / Bulk context
  if (rawCtx === 'wholesale') {
    const parsedItems = parseServerItems(searchParams.get('items'))
    const invoiceRef = (searchParams.get('inv') || '').replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 40)
    const catSlug = (searchParams.get('cat') || '').trim().toLowerCase()
    const matchedCat = categories.find((c) => c.slug === catSlug)

    if (invoiceRef) {
      return {
        context: 'wholesale',
        message: truncateMessageForUrl(
          `Hello ${brand.name}, I have a question regarding wholesale invoice #${invoiceRef} on ${brand.domain}.`,
        ),
      }
    }

    if (parsedItems.length > 0) {
      const pricedCart = priceStorefrontCart(
        parsedItems.map((it) => ({
          productId: it.product.id,
          variantKey: it.variant,
          quantity: it.qty,
          variantPriceMinor: resolveVariantBasePriceMinor(it.product, it.variant),
        })),
        config,
      )
      const itemLines = parsedItems.map(
        (it) =>
          `• ${it.product.name}${it.variant !== 'Standard' ? ` (${it.variant})` : ''} × ${it.qty}`,
      )
      const lines = [
        `Hello ${brand.name}, I'd like a wholesale quote for my selection:`,
        ...itemLines,
        `Estimated subtotal: ${formatWholesalePrice(pricedCart.subtotalMinor, config)} (${pricedCart.totalUnits} units)`,
        buildCanonicalWithUtm('/wholesale', channel, 'wholesale_enquiry'),
      ]
      return {
        context: 'wholesale',
        message: truncateMessageForUrl(lines.join('\n')),
      }
    }

    const catPart = matchedCat ? ` for ${matchedCat.name}` : ''
    return {
      context: 'wholesale',
      message: truncateMessageForUrl(
        `Hello ${brand.name}, I'd like to ask about bulk and wholesale pricing${catPart}.\n${buildCanonicalWithUtm('/wholesale', channel, 'wholesale_enquiry')}`,
      ),
    }
  }

  // 5. General / Contact / Home / 404 / Other pages (safe fallback)
  const pagePath = sanitizeRelativePath(searchParams.get('page'))
  const pageTitle = sanitizeTitle(searchParams.get('title'), pagePath)
  const pageUrl = buildCanonicalWithUtm(pagePath, channel, 'general_enquiry')
  return {
    context: 'general',
    message: truncateMessageForUrl(
      `Hello ${brand.name}, I have a question regarding ${pageTitle}:\n${pageUrl}`,
    ),
  }
}

/**
 * Simple in-memory per-IP sliding window rate limiter for `/contact/[channel]`.
 */
const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQUESTS = 30
const rateBuckets = new Map<string, number[]>()

export function checkContactRateLimit(ipKey: string): boolean {
  const now = Date.now()
  const cutoff = now - RATE_WINDOW_MS
  const existing = rateBuckets.get(ipKey) || []
  const recent = existing.filter((ts) => ts > cutoff)

  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ipKey, recent)
    return false
  }

  recent.push(now)
  rateBuckets.set(ipKey, recent)

  // Periodically prune stale buckets to prevent unbounded memory growth
  if (rateBuckets.size > 1000) {
    for (const [key, timestamps] of rateBuckets.entries()) {
      const last = timestamps[timestamps.length - 1]
      if (last === undefined || last < cutoff) {
        rateBuckets.delete(key)
      }
    }
  }

  return true
}

/**
 * Aggregate in-memory counter (no PII, no phone/username stored).
 */
const clickCounters = new Map<string, number>()

export function recordAggregateContactClick(channel: ContactChannel, location: string): void {
  const safeLoc = location.replace(/[^a-z0-9_]/gi, '').slice(0, 32) || 'unknown'
  const key = `${channel}:${safeLoc}`
  clickCounters.set(key, (clickCounters.get(key) || 0) + 1)
}
