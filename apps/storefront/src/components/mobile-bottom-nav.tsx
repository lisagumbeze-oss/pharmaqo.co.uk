'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { FlaskConical, Home, Layers, ShoppingBag, ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/cart-context'
import { trackWholesaleEvent } from '@/lib/analytics'

function isShopActive(pathname: string) {
  return (
    pathname === '/shop' || pathname.startsWith('/category/') || pathname.startsWith('/product/')
  )
}

export default function MobileBottomNav() {
  const pathname = usePathname()
  const { openCart, itemCount, wholesaleConfig } = useCart()

  const homeActive = pathname === '/'
  const shopActive = isShopActive(pathname)
  const wholesaleActive = pathname.startsWith('/wholesale')
  const labActive = pathname.startsWith('/lab-test') || pathname.startsWith('/batch-results')

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-[#E3E1DA] bg-white/95 backdrop-blur-md shadow-[0_-6px_20px_rgba(14,17,22,0.08)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid h-16 grid-cols-5 items-center px-1">
        <Link
          href="/"
          aria-current={homeActive ? 'page' : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
            homeActive ? 'text-[#0B6B5B]' : 'text-[#5B6470] hover:text-[#0E1116]'
          }`}
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
              homeActive ? 'bg-[#E6F8F4]' : ''
            }`}
          >
            <Home size={19} strokeWidth={homeActive ? 2.2 : 1.8} aria-hidden="true" />
          </span>
          <span className="font-display text-[10px] font-bold uppercase tracking-wider">Home</span>
        </Link>

        <Link
          href="/shop"
          aria-current={shopActive ? 'page' : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
            shopActive ? 'text-[#0B6B5B]' : 'text-[#5B6470] hover:text-[#0E1116]'
          }`}
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
              shopActive ? 'bg-[#E6F8F4]' : ''
            }`}
          >
            <ShoppingBag size={19} strokeWidth={shopActive ? 2.2 : 1.8} aria-hidden="true" />
          </span>
          <span className="font-display text-[10px] font-bold uppercase tracking-wider">Shop</span>
        </Link>

        {wholesaleConfig.enabled ? (
          <Link
            href="/wholesale"
            aria-current={wholesaleActive ? 'page' : undefined}
            onClick={() =>
              trackWholesaleEvent('wholesale_nav_click', { location: 'mobile_bottom_bar' })
            }
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
              wholesaleActive ? 'text-[#0B6B5B]' : 'text-[#0E1116]'
            }`}
          >
            <span
              className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                wholesaleActive
                  ? 'bg-accent text-[#0E1116]'
                  : 'bg-[#E6F8F4] text-[#0B6B5B] border border-[#19C3A6]/40'
              }`}
            >
              <Layers size={18} strokeWidth={2.1} aria-hidden="true" />
            </span>
            <span className="font-display text-[10px] font-bold uppercase tracking-wider">
              Bulk
            </span>
          </Link>
        ) : (
          <Link
            href="/shipping"
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[#5B6470]"
          >
            <span className="flex h-7 w-11 items-center justify-center rounded-full">
              <Layers size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="font-display text-[10px] font-bold uppercase tracking-wider">
              Shipping
            </span>
          </Link>
        )}

        <Link
          href="/lab-test"
          aria-current={labActive ? 'page' : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
            labActive ? 'text-[#0B6B5B]' : 'text-[#5B6470] hover:text-[#0E1116]'
          }`}
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
              labActive ? 'bg-[#E6F8F4]' : ''
            }`}
          >
            <FlaskConical size={19} strokeWidth={labActive ? 2.2 : 1.8} aria-hidden="true" />
          </span>
          <span className="font-display text-[10px] font-bold uppercase tracking-wider">
            Lab Test
          </span>
        </Link>

        <button
          type="button"
          onClick={openCart}
          aria-label={`Basket, ${itemCount} items`}
          className="relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[#5B6470] hover:text-[#0E1116] transition-colors"
        >
          <span className="relative flex h-7 w-11 items-center justify-center rounded-full">
            <ShoppingCart size={19} strokeWidth={1.8} aria-hidden="true" />
            {itemCount > 0 && (
              <span className="absolute right-0.5 -top-0.5 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-[#0E1116]">
                {itemCount}
              </span>
            )}
          </span>
          <span className="font-display text-[10px] font-bold uppercase tracking-wider">
            Basket
          </span>
        </button>
      </div>
    </nav>
  )
}
