'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { PublicSocialProofNotice, SocialProofFeedResult } from '@/lib/social-proof'
import { trackWholesaleEvent } from '@/lib/analytics'

const SESSION_OFF_KEY = 'pq_social_proof_off'
const SESSION_SHOWN_COUNT_KEY = 'pq_social_proof_count'
const SESSION_SEEN_IDS_KEY = 'pq_social_proof_seen'
const SESSION_CLICK_KEY = 'pq_social_proof_click'

let cachedFeed: SocialProofFeedResult | null = null

const DEFAULT_EXCLUDED_PREFIXES = [
  '/cart',
  '/checkout',
  '/admin',
  '/privacy',
  '/terms',
  '/404',
  '/not-found',
]

function isExcludedPath(pathname: string, configuredExcludes: string[]): boolean {
  const combined = [...DEFAULT_EXCLUDED_PREFIXES, ...configuredExcludes]
  return combined.some((prefix) => {
    const clean = prefix.trim()
    if (!clean) return false
    return pathname === clean || pathname.startsWith(`${clean}/`)
  })
}

function buildCopy(notice: PublicSocialProofNotice): {
  headline: string
  subline: string
  ariaLabel: string
} {
  if (notice.type === 'purchase') {
    const loc = notice.locationLabel || 'United Kingdom'
    let headline = `Someone in ${loc} bought ${notice.productName}`
    if (notice.productKind === 'wholesale') {
      headline = notice.quantityLabel
        ? `A buyer in ${loc} placed a bulk order (${notice.quantityLabel}) for ${notice.productName}`
        : `A buyer in ${loc} placed a bulk order for ${notice.productName}`
    } else if (notice.productKind === 'promo' && notice.promoName) {
      headline = `Someone in ${loc} bought ${notice.productName} (${notice.promoName})`
    }
    const timePart = notice.timeBucket ? `${notice.timeBucket} · ` : ''
    const subline = `${timePart}Verified purchase${notice.isPreview ? ' · Preview data' : ''}`
    return {
      headline,
      subline,
      ariaLabel: `${headline}${notice.timeBucket ? `, ${notice.timeBucket}` : ''}. View product`,
    }
  }

  if (notice.type === 'aggregate') {
    return {
      headline: notice.productName,
      subline: 'Verified UK/EU dispatch summary',
      ariaLabel: `${notice.productName}. View shipping details`,
    }
  }

  if (notice.type === 'bestseller') {
    return {
      headline: `Bestseller this month: ${notice.productName}`,
      subline: 'Top ordered Pharmaqo formula',
      ariaLabel: `Bestseller this month: ${notice.productName}. View product`,
    }
  }

  if (notice.type === 'new_arrival') {
    return {
      headline: `New in PHARMAGRADE: ${notice.productName}`,
      subline: 'Complete cycle stack · GBP pricing',
      ariaLabel: `New in PHARMAGRADE: ${notice.productName}. View product`,
    }
  }

  if (notice.type === 'low_stock') {
    return {
      headline: `${notice.productName} · ${notice.quantityLabel || 'Low stock'}`,
      subline: 'Limited UK stock remaining',
      ariaLabel: `${notice.productName}, ${notice.quantityLabel || 'low stock'}. View product`,
    }
  }

  return {
    headline: notice.productName,
    subline: 'Tracked UK & EU courier dispatch',
    ariaLabel: `${notice.productName}. View shipping options`,
  }
}

function appendUtm(cleanPath: string, noticeType: string): string {
  const sep = cleanPath.includes('?') ? '&' : '?'
  return `${cleanPath}${sep}utm_source=site&utm_medium=social_proof&utm_campaign=${
    noticeType === 'purchase' ? 'recent_purchase' : noticeType
  }`
}

export default function LivePurchaseToast() {
  const pathname = usePathname() || '/'
  const [feed, setFeed] = useState<SocialProofFeedResult | null>(null)
  const [activeNotice, setActiveNotice] = useState<PublicSocialProofNotice | null>(null)
  const [visible, setVisible] = useState(false)
  const [turnedOff, setTurnedOff] = useState(false)

  const hoveredOrFocusedRef = useRef(false)
  const visibleRef = useRef(false)
  const remainingMsRef = useRef<number>(4000)
  const shownAtMsRef = useRef<number>(0)
  const hideTimerRef = useRef<number | null>(null)
  const cycleTimerRef = useRef<number | null>(null)
  const fetchTimerRef = useRef<number | null>(null)

  useEffect(() => {
    visibleRef.current = visible
  }, [visible])

  const clearActionTimers = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (cycleTimerRef.current !== null) {
      window.clearTimeout(cycleTimerRef.current)
      cycleTimerRef.current = null
    }
  }, [])

  // Check session opt-out
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_OFF_KEY) === '1') {
        setTurnedOff(true)
      }
    } catch {
      // Ignore storage access errors
    }
  }, [])

  // Fetch sanitized feed once after idle (no render-blocking, no cookies)
  useEffect(() => {
    if (turnedOff || isExcludedPath(pathname, [])) {
      setActiveNotice(null)
      setVisible(false)
      return
    }

    if (cachedFeed) {
      setFeed(cachedFeed)
      return
    }

    let cancelled = false
    const startFetch = async () => {
      if (cancelled || document.hidden) return
      try {
        const res = await fetch('/api/social-proof', { credentials: 'omit' })
        if (!res.ok) return
        const data = (await res.json()) as SocialProofFeedResult
        cachedFeed = data
        if (!cancelled) {
          setFeed(data)
        }
      } catch {
        // Silent failure: never disturb UX
      }
    }

    const scheduleIdleFetch = () => {
      const win = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      }
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(() => void startFetch(), { timeout: 4500 })
      } else {
        fetchTimerRef.current = window.setTimeout(() => void startFetch(), 2200)
      }
    }

    scheduleIdleFetch()

    return () => {
      cancelled = true
      if (fetchTimerRef.current !== null) {
        window.clearTimeout(fetchTimerRef.current)
        fetchTimerRef.current = null
      }
    }
  }, [pathname, turnedOff])

  const scheduleHide = useCallback((delayMs: number) => {
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current)
    shownAtMsRef.current = Date.now()
    remainingMsRef.current = delayMs
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false)
      window.setTimeout(() => setActiveNotice(null), 260)
    }, delayMs)
  }, [])

  const handleDismiss = useCallback(
    (permanentForSession = false) => {
      clearActionTimers()
      setVisible(false)
      setActiveNotice(null)
      if (permanentForSession) {
        setTurnedOff(true)
        try {
          window.sessionStorage.setItem(SESSION_OFF_KEY, '1')
        } catch {
          // Ignore storage errors
        }
        trackWholesaleEvent('social_proof_opt_out', { path: pathname })
      } else {
        trackWholesaleEvent('social_proof_dismiss', {
          type: activeNotice?.type,
          product_id: activeNotice?.productId,
        })
      }
    },
    [activeNotice, clearActionTimers, pathname],
  )

  // Keyboard Escape dismisses active notification without stealing focus
  useEffect(() => {
    if (!visible) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [visible, handleDismiss])

  // Manage display rotation cycle (route-safe, visibility-safe, cap-safe)
  useEffect(() => {
    clearActionTimers()

    if (
      turnedOff ||
      !feed ||
      !feed.enabled ||
      feed.notices.length === 0 ||
      isExcludedPath(pathname, feed.uiConfig.excludePages)
    ) {
      setVisible(false)
      setActiveNotice(null)
      return
    }

    const displayMs = Math.max(3000, feed.uiConfig.displaySeconds * 1000)
    const startDelayMs = Math.max(5000, feed.uiConfig.startDelaySeconds * 1000)
    const intervalMs = Math.max(15000, feed.uiConfig.intervalSeconds * 1000)
    const maxPerSession = Math.max(1, feed.uiConfig.maxPerSession)

    const pickNextNotice = (): PublicSocialProofNotice | null => {
      try {
        const shownCount = Number.parseInt(
          window.sessionStorage.getItem(SESSION_SHOWN_COUNT_KEY) || '0',
          10,
        )
        if (shownCount >= maxPerSession) return null

        const seenRaw = window.sessionStorage.getItem(SESSION_SEEN_IDS_KEY)
        const seenIds = new Set<string>(seenRaw ? (JSON.parse(seenRaw) as string[]) : [])

        const candidate = feed.notices.find(
          (n) => !seenIds.has(n.productId) && n.productUrl !== pathname,
        )
        if (!candidate) return null

        seenIds.add(candidate.productId)
        window.sessionStorage.setItem(SESSION_SEEN_IDS_KEY, JSON.stringify([...seenIds]))
        window.sessionStorage.setItem(SESSION_SHOWN_COUNT_KEY, String(shownCount + 1))
        return candidate
      } catch {
        return feed.notices.find((n) => n.productUrl !== pathname) || null
      }
    }

    const triggerOnce = () => {
      if (document.hidden) return
      const next = pickNextNotice()
      if (!next) {
        clearActionTimers()
        return
      }
      setActiveNotice(next)
      setVisible(true)
      trackWholesaleEvent('social_proof_view', {
        type: next.type,
        product_kind: next.productKind,
        product_id: next.productId,
      })
      if (!hoveredOrFocusedRef.current) {
        scheduleHide(displayMs)
      } else {
        remainingMsRef.current = displayMs
      }

      // Schedule subsequent notification
      cycleTimerRef.current = window.setTimeout(triggerOnce, intervalMs)
    }

    cycleTimerRef.current = window.setTimeout(triggerOnce, startDelayMs)

    const onVisibilityChange = () => {
      if (document.hidden && hideTimerRef.current !== null) {
        const elapsed = Date.now() - shownAtMsRef.current
        remainingMsRef.current = Math.max(1000, remainingMsRef.current - elapsed)
        window.clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
      } else if (!document.hidden && visibleRef.current && !hoveredOrFocusedRef.current) {
        scheduleHide(remainingMsRef.current)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearActionTimers()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [feed, pathname, turnedOff, clearActionTimers, scheduleHide])

  if (turnedOff || !activeNotice) return null

  const copy = buildCopy(activeNotice)
  const targetHref = appendUtm(activeNotice.productUrl, activeNotice.type)
  const isRight = feed?.uiConfig.position === 'bottom-right'

  const handlePause = () => {
    hoveredOrFocusedRef.current = true
    if (hideTimerRef.current !== null) {
      const elapsed = Date.now() - shownAtMsRef.current
      remainingMsRef.current = Math.max(1200, remainingMsRef.current - elapsed)
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }

  const handleResume = () => {
    hoveredOrFocusedRef.current = false
    if (visible) {
      scheduleHide(remainingMsRef.current)
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onFocusCapture={handlePause}
      onBlurCapture={handleResume}
      className={`fixed z-30 bottom-[calc(15.5rem+env(safe-area-inset-bottom))] left-3 right-3 mx-auto max-w-[360px] md:mx-0 md:bottom-6 md:w-[336px] ${
        isRight ? 'md:left-auto md:right-6' : 'md:left-20 md:right-auto'
      } transition-all duration-200 ease-out motion-reduce:transition-none ${
        visible
          ? 'opacity-100 translate-y-0'
          : 'opacity-0 translate-y-3 motion-reduce:translate-y-0 pointer-events-none'
      }`}
    >
      <div className="relative flex items-stretch rounded-xl border border-[#E3E1DA] bg-white/95 backdrop-blur-md shadow-[0_10px_28px_rgba(14,17,22,0.14)] overflow-hidden">
        <span className="w-1 bg-accent shrink-0" aria-hidden="true" />

        <Link
          href={targetHref}
          aria-label={copy.ariaLabel}
          onClick={() => {
            try {
              window.sessionStorage.setItem(SESSION_CLICK_KEY, activeNotice.productId)
            } catch {
              // Ignore storage errors
            }
            trackWholesaleEvent('social_proof_click', {
              type: activeNotice.type,
              product_kind: activeNotice.productKind,
              product_id: activeNotice.productId,
            })
          }}
          className="flex flex-1 min-w-0 min-h-[52px] items-center gap-3 p-3 pr-2 cursor-pointer hover:bg-[#F6F5F1]/80 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent transition-colors"
        >
          {activeNotice.productImage ? (
            <div className="h-12 w-12 rounded-lg bg-[#ECEAE4] shrink-0 overflow-hidden flex items-center justify-center p-1">
              <img
                src={activeNotice.productImage}
                alt=""
                width={44}
                height={44}
                className="max-h-full max-w-full w-auto h-auto object-contain"
              />
            </div>
          ) : (
            <div className="h-12 w-12 rounded-lg bg-[#F5EAF8] text-[#5D0261] shrink-0 flex items-center justify-center font-display font-bold text-xs uppercase">
              PQ
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#0E1116] leading-snug line-clamp-2">
              {copy.headline}
            </p>
            <p className="mt-1 text-[11px] text-[#5B6470] leading-tight truncate">{copy.subline}</p>
          </div>
        </Link>

        <div className="flex flex-col justify-between items-center py-1.5 pr-1.5 shrink-0 border-l border-[#E3E1DA]/70">
          <button
            type="button"
            onClick={() => handleDismiss(false)}
            aria-label="Dismiss notification"
            className="h-7 w-7 flex items-center justify-center rounded text-[#5B6470] hover:text-[#0E1116] hover:bg-[#F6F5F1] text-sm font-bold leading-none focus-visible:outline-2 focus-visible:outline-accent"
          >
            ×
          </button>
          <button
            type="button"
            onClick={() => handleDismiss(true)}
            aria-label="Turn off recent-order notices for this session"
            title="Turn off for this session"
            className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider text-[#5B6470] hover:text-[#5D0261] hover:bg-[#F5EAF8] focus-visible:outline-2 focus-visible:outline-accent"
          >
            Off
          </button>
        </div>
      </div>
    </div>
  )
}
