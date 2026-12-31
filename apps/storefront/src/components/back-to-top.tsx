'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useCart } from '@/context/cart-context'
import {
  buildContactHref,
  contactChannelsConfig,
  DOCK_CONTEXT_EVENT,
  getEnabledChannels,
  isExcludedContactPath,
  OVERLAY_STATE_EVENT,
  type ContactChannel,
  type ContactHrefParams,
} from '@/lib/contact-channels'
import { trackWholesaleEvent } from '@/lib/analytics'

/**
 * Left-side floating contact dock + Back to top button (single source of truth).
 * - Order: WhatsApp, Telegram, Back to top (vertical stack on left side).
 * - Uses IntersectionObserver on `#page-top-sentinel` (no scroll listener).
 * - Reserves the Back to top slot so the dock never jumps when scrolling.
 * - Hides automatically when a modal, cart drawer, or mobile menu is open, or on excluded pages.
 */
export default function BackToTop() {
  const pathname = usePathname() || '/'
  const { isOpen: cartOpen, items: cartItems } = useCart()
  const [showTop, setShowTop] = useState(false)
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [liveContext, setLiveContext] = useState<ContactHrefParams | null>(null)
  const [pageTitle, setPageTitle] = useState<string>('')

  const channels = getEnabledChannels()
  const showBackToTop = contactChannelsConfig.dock.backToTop
  const thresholdPx = contactChannelsConfig.dock.showAfterScrollPx || 300
  const side = contactChannelsConfig.dock.side || 'left'

  // Reset live page context on route change and capture document title
  useEffect(() => {
    setLiveContext(null)
    if (typeof document !== 'undefined') {
      setPageTitle(document.title || '')
    }
  }, [pathname])

  // Listen for live product / wholesale context updates from active page components
  useEffect(() => {
    const onContext = (e: Event) => {
      const custom = e as CustomEvent<ContactHrefParams | null>
      setLiveContext(custom.detail ?? null)
    }
    const onOverlay = (e: Event) => {
      const custom = e as CustomEvent<{ open?: boolean }>
      setOverlayOpen(Boolean(custom.detail?.open))
    }
    window.addEventListener(DOCK_CONTEXT_EVENT, onContext)
    window.addEventListener(OVERLAY_STATE_EVENT, onOverlay)
    return () => {
      window.removeEventListener(DOCK_CONTEXT_EVENT, onContext)
      window.removeEventListener(OVERLAY_STATE_EVENT, onOverlay)
    }
  }, [])

  // Detect any aria-modal="true" dialog open in the DOM so dock hides behind modals
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    const checkModals = () => {
      const hasModal = Boolean(document.querySelector('[aria-modal="true"], dialog[open]'))
      setOverlayOpen(hasModal)
    }
    checkModals()
    const observer = new MutationObserver(checkModals)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal', 'open'],
    })
    return () => observer.disconnect()
  }, [])

  // IntersectionObserver on a top sentinel (no scroll event listener)
  useEffect(() => {
    if (!showBackToTop || typeof IntersectionObserver === 'undefined') return
    const sentinel = document.getElementById('page-top-sentinel')
    if (!sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) {
          setShowTop(!entry.isIntersecting)
        }
      },
      {
        root: null,
        rootMargin: `${thresholdPx}px 0px 0px 0px`,
        threshold: 0,
      },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [showBackToTop, thresholdPx])

  // Build page-aware params for WhatsApp & Telegram links
  const dockParams = useMemo<ContactHrefParams>(() => {
    if (liveContext) {
      return { ...liveContext, location: 'dock' }
    }
    if (pathname === '/cart' && cartItems.length > 0) {
      return {
        ctx: 'cart',
        items: cartItems.map((it) => ({ id: it.id, qty: it.quantity, variant: it.variant })),
        page: pathname,
        location: 'dock',
      }
    }
    if (pathname.startsWith('/wholesale')) {
      return {
        ctx: 'wholesale',
        page: pathname,
        location: 'dock',
      }
    }
    if (pathname.startsWith('/category/')) {
      const slug = pathname.replace(/^\/category\//, '').split('/')[0]
      return {
        ctx: 'general',
        category: slug,
        page: pathname,
        title: pageTitle,
        location: 'dock',
      }
    }
    return {
      ctx: 'general',
      page: pathname,
      title: pageTitle,
      location: 'dock',
    }
  }, [liveContext, pathname, cartItems, pageTitle])

  if (!contactChannelsConfig.enabled || isExcludedContactPath(pathname)) {
    return null
  }
  if (channels.length === 0 && !showBackToTop) {
    return null
  }

  const isHidden = cartOpen || overlayOpen

  const handleBackToTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth',
    })

    // Return keyboard focus sensibly to the top of the page
    const topTarget =
      document.getElementById('page-top-anchor') || document.querySelector('main') || document.body
    if (topTarget instanceof HTMLElement) {
      if (!topTarget.hasAttribute('tabindex')) {
        topTarget.setAttribute('tabindex', '-1')
      }
      topTarget.focus({ preventScroll: true })
    }
  }

  const handleChannelClick = (channel: ContactChannel) => {
    trackWholesaleEvent('contact_click', {
      channel,
      location: 'dock',
      product_id: dockParams.productId,
      category: dockParams.category,
      page_type: dockParams.ctx || (dockParams.productId ? 'product' : 'general'),
    })
  }

  const getButtonStyle = (channel: ContactChannel) => {
    const style = contactChannelsConfig.iconStyle
    if (style === 'mono') {
      return 'bg-[#0E1116] text-white hover:bg-black'
    }
    if (style === 'themed') {
      return 'bg-accent text-white hover:bg-accent-hover'
    }
    return channel === 'whatsapp'
      ? 'bg-[#25D366] text-white hover:bg-[#1FB858]'
      : 'bg-[#229ED9] text-white hover:bg-[#1B8BC2]'
  }

  const sideStyle: React.CSSProperties =
    side === 'right'
      ? {
          right: '16px',
          bottom: 'calc(var(--floating-bottom-offset, 16px) + env(safe-area-inset-bottom))',
        }
      : {
          left: '16px',
          bottom: 'calc(var(--floating-bottom-offset, 16px) + env(safe-area-inset-bottom))',
        }

  return (
    <aside
      aria-label="Chat with us and back to top"
      aria-hidden={isHidden || undefined}
      style={sideStyle}
      className={`fixed z-30 flex flex-col items-center gap-2.5 transition-opacity duration-150 motion-reduce:transition-none ${
        isHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {channels.map((channel) => {
        const label = channel === 'whatsapp' ? 'Chat on WhatsApp' : 'Message us on Telegram'
        return (
          <a
            key={channel}
            href={buildContactHref(channel, dockParams)}
            target="_blank"
            rel="noopener noreferrer nofollow"
            tabIndex={isHidden ? -1 : undefined}
            aria-label={label}
            title={label}
            onClick={() => handleChannelClick(channel)}
            className={`flex h-11 w-11 items-center justify-center rounded-full shadow-md transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${getButtonStyle(channel)}`}
          >
            <svg width="22" height="22" aria-hidden="true" focusable="false">
              <use href={channel === 'whatsapp' ? '#icon-whatsapp' : '#icon-telegram'} />
            </svg>
          </a>
        )
      })}

      {/* Reserved 44px slot for Back to top so dock never jumps */}
      {showBackToTop && (
        <div className="h-11 w-11">
          <button
            type="button"
            onClick={handleBackToTop}
            aria-label="Back to top"
            title="Back to top"
            tabIndex={showTop && !isHidden ? 0 : -1}
            aria-hidden={!showTop || isHidden ? true : undefined}
            className={`flex h-11 w-11 items-center justify-center rounded-full border border-[#E3E1DA] bg-white text-[#0E1116] shadow-md transition-[opacity,transform] duration-150 hover:-translate-y-0.5 hover:bg-accent hover:text-white hover:border-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              showTop ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          >
            <svg width="18" height="18" aria-hidden="true" focusable="false">
              <use href="#icon-arrow-up" />
            </svg>
          </button>
        </div>
      )}
    </aside>
  )
}
