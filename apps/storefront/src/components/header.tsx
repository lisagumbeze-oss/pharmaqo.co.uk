'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import { brand } from '@/lib/brand'
import { useCart } from '@/context/cart-context'
import { trackWholesaleEvent } from '@/lib/analytics'

const ANNOUNCEMENT_DISMISSED_KEY = 'pharmaqo_wholesale_announcement_dismissed_v1'

export default function Header() {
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

  return (
    <div className="sticky top-0 z-40 w-full flex flex-col">
      {/* Announcement bar (fixed min-h prevents CLS) */}
      <div className="bg-[#0E1116] text-[#F6F5F1] text-xs font-medium min-h-[36px] flex items-center justify-center px-10 relative tracking-wide">
        {wholesaleConfig.enabled && !bannerDismissed ? (
          <>
            <Link
              href="/wholesale"
              onClick={() =>
                trackWholesaleEvent('wholesale_nav_click', { location: 'announcement_bar' })
              }
              className="hover:text-accent transition-colors text-center"
            >
              Bulk orders? Save up to <strong className="text-accent">{maxDiscount}%</strong> from{' '}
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

          {/* Desktop Nav */}
          <nav
            aria-label="Main"
            className="hidden md:flex items-center gap-6 text-[15px] font-medium text-[#0E1116] flex-grow flex-wrap"
          >
            <Link href="/shop" className="hover:text-accent transition-colors">
              Shop
            </Link>
            <Link
              href="/category/injectable-steroids"
              className="hover:text-accent transition-colors"
            >
              Injectables
            </Link>
            <Link href="/category/oral-steroids" className="hover:text-accent transition-colors">
              Orals
            </Link>
            <Link href="/category/sarms" className="hover:text-accent transition-colors">
              SARMs
            </Link>
            <Link href="/category/bundle-deals" className="hover:text-accent transition-colors">
              Bundles
            </Link>
            {wholesaleConfig.enabled && (
              <Link
                href="/wholesale"
                onClick={() => trackWholesaleEvent('wholesale_nav_click', { location: 'header' })}
                className="inline-flex items-center px-3 py-1 rounded-full bg-[#E6F8F4] border border-[#19C3A6]/40 text-[#0B6B5B] font-semibold text-sm hover:bg-accent hover:text-[#0E1116] transition-colors"
              >
                Wholesale
              </Link>
            )}
            <Link href="/lab-test" className="hover:text-accent transition-colors">
              Lab Test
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

            {/* Account — desktop only (mobile uses bottom nav) */}
            <Link
              href="/admin/wholesale"
              aria-label="Wholesale Settings"
              title="Wholesale Settings"
              className="hidden md:flex w-11 h-11 items-center justify-center text-[#0E1116] hover:bg-paper rounded-full transition-colors"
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
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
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
                <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-ink">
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
            className="md:hidden border-t border-[#E3E1DA] bg-white px-6 py-4 flex flex-col gap-3 font-display uppercase tracking-wider font-semibold text-sm"
          >
            {wholesaleConfig.enabled && (
              <Link
                href="/wholesale"
                onClick={() => {
                  trackWholesaleEvent('wholesale_nav_click', { location: 'mobile_menu' })
                  setMobileOpen(false)
                }}
                className="inline-flex items-center justify-between min-h-[44px] px-3 rounded-lg bg-[#E6F8F4] text-[#0B6B5B] border border-[#19C3A6]/40"
              >
                <span>Wholesale &amp; Bulk (Save up to {maxDiscount}%)</span>
                <span>→</span>
              </Link>
            )}
            <Link
              href="/shop"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Shop All Products
            </Link>
            <Link
              href="/category/injectable-steroids"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Injectable Steroids
            </Link>
            <Link
              href="/category/oral-steroids"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Oral Steroids
            </Link>
            <Link
              href="/category/sarms"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              SARMs
            </Link>
            <Link
              href="/category/bundle-deals"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Bundle Deals
            </Link>
            <Link
              href="/calculators"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Calculators
            </Link>
            <Link
              href="/lab-test"
              className="min-h-[40px] flex items-center"
              onClick={() => setMobileOpen(false)}
            >
              Lab Test
            </Link>
          </nav>
        )}
      </header>
    </div>
  )
}
