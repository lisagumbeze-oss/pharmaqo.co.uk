'use client'

export type WholesaleAnalyticsEvent =
  | 'wholesale_page_view'
  | 'bulk_tier_reached'
  | 'bulk_add_to_cart'
  | 'wholesale_inquiry_submit'
  | 'wholesale_nav_click'
  | 'social_proof_view'
  | 'social_proof_click'
  | 'social_proof_dismiss'
  | 'social_proof_opt_out'
  | 'social_proof_purchase_attributed'
  | 'promo_view'
  | 'promo_click'
  | 'select_promotion'
  | 'offer_applied'
  | 'free_shipping_threshold_reached'
  | 'promo_add_to_cart'
  | 'promo_purchase'
  | 'promo_signup'
  | 'contact_click'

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

const AI_REFERRER_SOURCES: { match: RegExp; source: string }[] = [
  { match: /(^|\.)chatgpt\.com$/i, source: 'chatgpt' },
  { match: /(^|\.)perplexity\.ai$/i, source: 'perplexity' },
  { match: /(^|\.)gemini\.google\.com$/i, source: 'gemini' },
  { match: /(^|\.)copilot\.microsoft\.com$/i, source: 'copilot' },
  { match: /(^|\.)claude\.ai$/i, source: 'claude' },
]

export function detectAiReferrer(referrerUrl: string): string | null {
  if (!referrerUrl) return null
  try {
    const host = new URL(referrerUrl).hostname
    const found = AI_REFERRER_SOURCES.find((r) => r.match.test(host))
    return found ? found.source : null
  } catch {
    return null
  }
}

export function trackAiReferralIfPresent(): void {
  if (typeof window === 'undefined' || !document.referrer) return
  const aiSource = detectAiReferrer(document.referrer)
  if (!aiSource) return

  const win = window as unknown as {
    dataLayer?: Record<string, unknown>[]
    gtag?: (cmd: string, name: string, args: Record<string, unknown>) => void
  }
  const params = {
    ai_source: aiSource,
    landing_path: window.location.pathname,
    referrer: document.referrer,
  }
  if (Array.isArray(win.dataLayer)) {
    win.dataLayer.push({ event: 'ai_search_referral', ...params })
  }
  if (typeof win.gtag === 'function') {
    win.gtag('event', 'ai_search_referral', params)
  }
}
