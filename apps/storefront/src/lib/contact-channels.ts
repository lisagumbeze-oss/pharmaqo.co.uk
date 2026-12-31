import rawConfig from '../../contact-channels.config.json'

export type ContactChannel = 'whatsapp' | 'telegram'
export type ContactIconStyle = 'brand' | 'mono' | 'themed'
export type ContactContextType = 'product' | 'cart' | 'wholesale' | 'order' | 'general'
export type ContactLocation =
  | 'product_page'
  | 'shop_card'
  | 'dock'
  | 'cart'
  | 'contact_page'
  | 'wholesale'
  | 'order'
  | 'footer'
  | 'not_found'
  | 'empty_search'
  | 'crypto_guide'
  | 'email'

export interface ContactChannelsConfig {
  enabled: boolean
  linkMode: 'server' | 'direct'
  whatsapp: { enabled: boolean }
  telegram: { enabled: boolean }
  dock: {
    side: 'left' | 'right'
    backToTop: boolean
    showAfterScrollPx: number
  }
  iconStyle: ContactIconStyle
  showPriceInMessage: boolean
  messageTemplates: Record<ContactContextType, Record<string, string>>
  excludePages: string[]
  telegramClipboardFallback: boolean
}

export const contactChannelsConfig = rawConfig as ContactChannelsConfig

export function isChannelEnabled(channel: ContactChannel): boolean {
  if (!contactChannelsConfig.enabled) return false
  return Boolean(contactChannelsConfig[channel]?.enabled)
}

export function getEnabledChannels(): ContactChannel[] {
  const list: ContactChannel[] = []
  if (isChannelEnabled('whatsapp')) list.push('whatsapp')
  if (isChannelEnabled('telegram')) list.push('telegram')
  return list
}

export function isExcludedContactPath(pathname: string): boolean {
  if (!pathname) return false
  return contactChannelsConfig.excludePages.some((prefix) => {
    const clean = prefix.trim()
    if (!clean) return false
    return pathname === clean || pathname.startsWith(`${clean}/`)
  })
}

export interface ContactHrefParams {
  ctx?: ContactContextType
  /** Product id or handle */
  productId?: string
  /** Selected variant label (e.g. "Standard", "1 kg · Subscribe & Save") */
  variant?: string
  /** Quantity */
  qty?: number
  /** Compact cart/wholesale items list: [{ id, qty, variant? }] */
  items?: { id: string; qty: number; variant?: string }[]
  /** Optional wholesale category slug */
  category?: string
  /** Optional invoice reference */
  invoiceRef?: string
  /** Signed expiring order token (never a plain order number) */
  orderToken?: string
  /** Relative page path (e.g. "/contact") */
  page?: string
  /** Page title */
  title?: string
  /** Placement location for aggregate server analytics */
  location?: ContactLocation
}

/**
 * Serialize up to 10 items into a compact query parameter: `id:qty:variant|id:qty:variant`
 * Note: server always re-resolves product names and prices from the catalog.
 */
export function serializeContactItems(
  items: { id: string; qty: number; variant?: string }[],
): string {
  return items
    .filter((it) => it.id && it.qty > 0)
    .slice(0, 12)
    .map((it) => {
      const safeId = it.id.replace(/[|:]/g, '').slice(0, 80)
      const safeQty = Math.max(1, Math.min(9999, Math.floor(it.qty)))
      const safeVar = (it.variant || '').replace(/[|:]/g, '').slice(0, 40)
      return safeVar && safeVar !== 'Standard'
        ? `${safeId}:${safeQty}:${safeVar}`
        : `${safeId}:${safeQty}`
    })
    .join('|')
}

/**
 * Build a server-mode redirect href (e.g. `/contact/whatsapp?p=...&v=...&q=...`).
 * Never contains the WhatsApp number or Telegram username.
 */
export function buildContactHref(channel: ContactChannel, params: ContactHrefParams = {}): string {
  const qs = new URLSearchParams()

  if (params.ctx && params.ctx !== 'general') {
    qs.set('ctx', params.ctx)
  }
  if (params.productId) {
    qs.set('p', params.productId)
  }
  if (params.variant && params.variant !== 'Standard') {
    qs.set('v', params.variant)
  }
  if (typeof params.qty === 'number' && params.qty > 1) {
    qs.set('q', String(Math.floor(params.qty)))
  }
  if (params.items && params.items.length > 0) {
    const serialized = serializeContactItems(params.items)
    if (serialized) {
      qs.set('items', serialized)
    }
    if (params.items.length > 10) {
      qs.set('totalItems', String(params.items.length))
    }
  }
  if (params.category) {
    qs.set('cat', params.category)
  }
  if (params.invoiceRef) {
    qs.set('inv', params.invoiceRef)
  }
  if (params.orderToken) {
    qs.set('ot', params.orderToken)
  }
  if (params.page && params.page.startsWith('/')) {
    qs.set('page', params.page)
  }
  if (params.title) {
    qs.set('title', params.title.slice(0, 100))
  }
  if (params.location) {
    qs.set('loc', params.location)
  }

  const query = qs.toString()
  return query ? `/contact/${channel}?${query}` : `/contact/${channel}`
}

/**
 * Custom event dispatched by ProductView / WholesaleBuilder so the floating dock
 * stays live-synced with the shopper's active product, variant, quantity, or bulk selection.
 */
export const DOCK_CONTEXT_EVENT = 'pharmaqo:dock-context'
export const OVERLAY_STATE_EVENT = 'pharmaqo:overlay-state'

export function dispatchDockContext(payload: ContactHrefParams | null): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(DOCK_CONTEXT_EVENT, { detail: payload }))
}

export function dispatchOverlayState(open: boolean): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OVERLAY_STATE_EVENT, { detail: { open } }))
}
