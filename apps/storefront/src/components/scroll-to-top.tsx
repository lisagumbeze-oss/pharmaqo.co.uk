'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { trackAiReferralIfPresent } from '@/lib/analytics'

export default function ScrollToTopOnLoad() {
  const pathname = usePathname()

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    trackAiReferralIfPresent()
  }, [])

  useEffect(() => {
    if (window.location.hash) return
    const scrollTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    }
    scrollTop()
    const rafId = window.requestAnimationFrame(scrollTop)
    return () => window.cancelAnimationFrame(rafId)
  }, [pathname])

  return null
}
