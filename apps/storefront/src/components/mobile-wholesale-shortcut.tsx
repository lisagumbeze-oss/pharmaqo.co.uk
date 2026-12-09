'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCart } from '@/context/cart-context'
import { trackWholesaleEvent } from '@/lib/analytics'

export default function MobileWholesaleShortcut() {
  const pathname = usePathname()
  const { wholesaleConfig, isOpen } = useCart()

  if (!wholesaleConfig.enabled || isOpen) return null
  if (
    pathname === '/wholesale' ||
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/admin')
  ) {
    return null
  }

  const maxDiscount = wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)

  return (
    <Link
      href="/wholesale"
      onClick={() => trackWholesaleEvent('wholesale_nav_click', { location: 'mobile_sticky_pill' })}
      aria-label={`Wholesale bulk savings up to ${maxDiscount}%`}
      className="md:hidden fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom))] left-4 z-30 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#0E1116] text-[#F6F5F1] border border-accent-on-dark/60 shadow-lg font-display text-xs font-bold uppercase tracking-wider hover:bg-black"
    >
      <span className="h-2 w-2 rounded-full bg-accent-on-dark" aria-hidden="true" />
      Wholesale · -{maxDiscount}%
    </Link>
  )
}
