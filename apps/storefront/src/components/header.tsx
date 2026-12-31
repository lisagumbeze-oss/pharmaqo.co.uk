'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { brand } from '@/lib/brand'
import { useCart } from '@/context/cart-context'
import { trackWholesaleEvent } from '@/lib/analytics'
import { isSeasonalPromoActive } from '@/lib/promo'

const ANNOUNCEMENT_DISMISSED_KEY = 'pharmaqo_wholesale_announcement_dismissed_v1'

export default function Header() {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const { openCart, itemCount, wholesaleConfig } = useCart()

  useEffect(() => {
    try {
      if (window.localStorage.getItem(ANNOUNCEMENT_DISMISSED_KEY) === '1') {
        setBannerDismissed(true)
      }
    } catch {
      // Ignore storage access errors
    }
  }, [])

  const handleDismissBanner = () => {
    setBannerDismissed(true)
    try {
      window.localStorage.setItem(ANNOUNCEMENT_DISMISSED_KEY, '1')
    } catch {
      // Ignore
    }
  }

  const maxDiscount = wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)
  const promoActive = isSeasonalPromoActive()

  const navLinkClass = (active: boolean) =>
    `transition-colors ${active ? 'text-[#5D0261] font-semibold' : 'text-[#0E1116] hover:text-accent'}`

  return (
    <div className="sticky top-0 z-40 w-full flex flex-col">
      {/* Announcement bar (fixed min-h prevents CLS) */}
      <div className="bg-[#0E1116] text-[#F6F5F1] text-xs font-medium min-h-[36px] flex items-center justify-center px-10 relative tracking-wide">
        {promoActive && !bannerDismissed ? (
          <>
            <Link href="/deals" className="hover:text-accent-on-dark transition-colors text-center">
              Winter Sale: Save up to <strong className="text-accent-on-dark">£25</strong> + Free UK
              Delivery at £180 — <span className="underline">View seasonal deals</span>
            </Link>
            <button
              type="button"
              onClick={handleDismissBanner}
              aria-label="Dismiss seasonal offer announcement"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#9CA3AF] hover:text-white rounded"
            >
              ✕
            </button>
          </>
        ) : wholesaleConfig.enabled && !bannerDismissed ? (
          <>
            <Link
              href="/wholesale"
              onClick={() =>
                trackWholesaleEvent('wholesale_nav_click', { location: 'announcement_bar' })
              }
              className="hover:text-accent-on-dark transition-colors text-center"
            >
              Bulk orders? Save up to{' '}
              <strong className="text-accent-on-dark">{maxDiscount}%</strong> from{' '}
              {wholesaleConfig.moq}+ units —{' '}
              <span className="underline">See wholesale pricing</span>
            </Link>
            <button
              type="button"
              onClick={handleDismissBanner}
              aria-label="Dismiss bulk savings announcement"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#9CA3AF] hover:text-white rounded"
            >
              ✕
            </button>
          </>
        ) : (
          <span>Tracked UK &amp; EU delivery · Every batch independently lab tested</span>
        )}
      </div>

      {/* Main Header */}
      <header className="bg-white border-b border-[#E3E1DA]">
        <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-8 h-[76px] flex items-center justify-between gap-6 sm:gap-10">
          {/* Brand Logo */}
          <Link href="/" aria-label={brand.name} className="shrink-0 flex items-center">
            <Image
              src="/images/logo.png"
              alt={brand.name}
              width={168}
              height={56}
              priority
              className="h-9 sm:h-11 w-auto object-contain"
            />
          </Link>

          {/* Desktop Nav — Core Important Pages */}
          <nav
            aria-label="Main"
            className="hidden md:flex items-center gap-6 text-[15px] font-medium flex-grow flex-wrap"
          >
            <Link href="/" className={navLinkClass(pathname === '/')}>
              Home
            </Link>
            <Link
              href="/shop"
              className={navLinkClass(
                pathname === '/shop' ||
                  (pathname.startsWith('/category/') && pathname !== '/category/pharmagrade') ||
                  pathname.startsWith('/product/'),
              )}
            >
              Shop
            </Link>
            <Link
              href="/category/pharmagrade"
              className={`inline-flex items-center px-3 py-1 rounded-full border font-semibold text-sm transition-colors ${
                pathname === '/category/pharmagrade'
                  ? 'bg-accent text-white border-accent shadow-sm'
                  : 'bg-[#0E1116] border-[#0E1116] text-[#F6F5F1] hover:bg-accent hover:border-accent'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#19C3A6] mr-1.5 shrink-0"
                aria-hidden="true"
              />
              PHARMAGRADE
            </Link>
            {promoActive && (
              <Link
                href="/deals"
                className={`inline-flex items-center px-3 py-1 rounded-full border font-semibold text-sm transition-colors ${
                  pathname.startsWith('/deals')
                    ? 'bg-accent text-white border-accent shadow-sm'
                    : 'bg-[#EEFBF7] border-[#19C3A6]/50 text-[#0B5D4E] hover:bg-[#19C3A6] hover:text-[#0E1116]'
                }`}
              >
                Deals
              </Link>
            )}
            {wholesaleConfig.enabled && (
              <Link
                href="/wholesale"
                onClick={() => trackWholesaleEvent('wholesale_nav_click', { location: 'header' })}
                className={`inline-flex items-center px-3 py-1 rounded-full border font-semibold text-sm transition-colors ${
                  pathname.startsWith('/wholesale')
                    ? 'bg-accent text-white border-accent'
                    : 'bg-[#F5EAF8] border-[#5D0261]/30 text-[#5D0261] hover:bg-accent hover:text-white'
                }`}
              >
                Wholesale
              </Link>
            )}
            <Link
              href="/lab-test"
              className={navLinkClass(
                pathname.startsWith('/lab-test') || pathname.startsWith('/batch-results'),
              )}
            >
              Lab Test
            </Link>
            <Link href="/shipping" className={navLinkClass(pathname === '/shipping')}>
              Shipping
            </Link>
            <Link
              href="/how-to-pay-with-crypto"
              className={navLinkClass(pathname === '/how-to-pay-with-crypto')}
            >
              Crypto Guide
            </Link>
            <Link href="/about" className={navLinkClass(pathname === '/about')}>
              About
            </Link>
            <Link href="/contact" className={navLinkClass(pathname === '/contact')}>
              Contact
            </Link>
          </nav>

          {/* Right Icon Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Search */}
            <Link
              href="/shop"
              aria-label="Search shop"
              className="w-11 h-11 flex items-center justify-center text-[#0E1116] hover:bg-paper rounded-full transition-colors"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </Link>

            {/* Basket — desktop only (mobile uses bottom nav) */}
            <button
              type="button"
              onClick={openCart}
              aria-label={`Basket, ${itemCount} items`}
              className="relative hidden md:flex w-11 h-11 items-center justify-center text-[#0E1116] hover:bg-paper rounded-full transition-colors"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 8h14l-1 12H6L5 8z" />
                <path d="M9 8a3 3 0 016 0" />
              </svg>
              {itemCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-white">
                  {itemCount}
                </span>
              )}
            </button>

            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden w-11 h-11 flex items-center justify-center text-[#0E1116] hover:bg-paper rounded-full transition-colors ml-1"
              aria-label="Toggle navigation menu"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                {mobileOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileOpen && (
          <nav
            aria-label="Mobile menu"
            className="md:hidden border-t border-[#E3E1DA] bg-white px-6 py-4 flex flex-col gap-2.5 font-display uppercase tracking-wider font-semibold text-sm"
          >
            {promoActive && (
              <Link
                href="/deals"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-between min-h-[44px] px-3 rounded-lg bg-[#EEFBF7] text-[#0B5D4E] border border-[#19C3A6]/50"
              >
                <span>Winter Deals (Save up to £25)</span>
                <span>→</span>
              </Link>
            )}
            {wholesaleConfig.enabled && (
              <Link
                href="/wholesale"
                onClick={() => {
                  trackWholesaleEvent('wholesale_nav_click', { location: 'mobile_menu' })
                  setMobileOpen(false)
                }}
                className="inline-flex items-center justify-between min-h-[44px] px-3 rounded-lg bg-[#F5EAF8] text-[#5D0261] border border-[#5D0261]/30"
              >
                <span>Wholesale &amp; Bulk (Save up to {maxDiscount}%)</span>
                <span>→</span>
              </Link>
            )}
            <Link
              href="/category/pharmagrade"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-between min-h-[44px] px-3 rounded-lg bg-[#0E1116] text-[#F6F5F1] border border-[#0E1116]"
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#19C3A6]" aria-hidden="true" />
                PHARMAGRADE — Cycle Stacks
              </span>
              <span>→</span>
            </Link>
            <Link
              href="/shop"
              className="min-h-[42px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Shop All Products
            </Link>
            <Link
              href="/lab-test"
              className="min-h-[42px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Lab Test Results
            </Link>
            <Link
              href="/shipping"
              className="min-h-[42px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Shipping &amp; Delivery
            </Link>
            <Link
              href="/how-to-pay-with-crypto"
              className="min-h-[42px] flex items-center text-[#5D0261]"
              onClick={() => setMobileOpen(false)}
            >
              How to Pay with Crypto (5% Off)
            </Link>
            <Link
              href="/about"
              className="min-h-[42px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              About Pharmaqo
            </Link>
            <Link
              href="/faq"
              className="min-h-[42px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              FAQ
            </Link>
            <Link
              href="/contact"
              className="min-h-[42px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Contact Support
            </Link>
          </nav>
        )}
      </header>
    </div>
  )
}
