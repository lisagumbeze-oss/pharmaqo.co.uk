'use client'

export type WholesaleAnalyticsEvent =
  | 'wholesale_page_view'
  | 'bulk_tier_reached'
  | 'bulk_add_to_cart'
  | 'wholesale_inquiry_submit'
  | 'wholesale_nav_click'

export function trackWholesaleEvent(
  event: WholesaleAnalyticsEvent,
  params: Record<string, string | number | boolean | undefined> = {},
): void {
  if (typeof window === 'undefined') return

  const payload = {
    event,
    ...params,
    timestamp: new Date().toISOString(),
  }

  const win = window as unknown as {
    dataLayer?: Record<string, unknown>[]
    gtag?: (cmd: string, name: string, args: Record<string, unknown>) => void
  }

  if (Array.isArray(win.dataLayer)) {
    win.dataLayer.push(payload)
  }

  if (typeof win.gtag === 'function') {
    win.gtag('event', event, params)
  }

  window.dispatchEvent(new CustomEvent('pharmaqo:analytics', { detail: payload }))
}
