'use client'

import { useEffect } from 'react'
import { trackWholesaleEvent } from '@/lib/analytics'

export function WholesalePageTracker() {
  useEffect(() => {
    trackWholesaleEvent('wholesale_page_view', { path: '/wholesale' })
  }, [])
  return null
}
