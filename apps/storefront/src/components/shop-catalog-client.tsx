'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import type { Category, Product } from '@/lib/data'
import ProductCard from './product-card'
import { useCart } from '@/context/cart-context'
import { isWholesaleProduct } from '@/lib/wholesale'
import { trackWholesaleEvent } from '@/lib/analytics'

interface ShopCatalogClientProps {
  initialProducts: Product[]
  categories: Category[]
  activeCategorySlug?: string
}

export default function ShopCatalogClient({
  initialProducts,
  categories,
  activeCategorySlug,
}: ShopCatalogClientProps) {
  const { wholesaleConfig } = useCart()
  const [bulkOnly, setBulkOnly] = useState(false)
  const [search, setSearch] = useState('')

  const maxDiscount = useMemo(() => {
    return wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)
  }, [wholesaleConfig.tiers])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return initialProducts.filter((p) => {
      if (bulkOnly && !isWholesaleProduct(p, wholesaleConfig)) {
        return false
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.servingSize && p.servingSize.toLowerCase().includes(q))
        )
      }
      return true
    })
  }, [initialProducts, bulkOnly, search, wholesaleConfig])

  return (
    <>
      {/* Wholesale Banner Strip */}
      {wholesaleConfig.enabled && (
        <div className="mt-6 rounded-xl border border-accent-on-dark/40 bg-[#0E1116] text-[#F6F5F1] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-accent text-white font-display text-[11px] font-bold uppercase tracking-wider shrink-0">
              Bulk Savings
            </span>
            <p className="text-sm text-[#F6F5F1]">
              Buying in bulk? Save up to{' '}
              <strong className="text-accent-on-dark">{maxDiscount}%</strong> on orders from{' '}
              {wholesaleConfig.moq}+ units — instant automatic tier pricing.
            </p>
          </div>
          <Link
            href="/wholesale"
            onClick={() => trackWholesaleEvent('wholesale_nav_click', { location: 'shop_banner' })}
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-md bg-accent text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-bright transition-colors shrink-0"
          >
            See wholesale pricing
          </Link>
        </div>
      )}

      {/* Crypto 5% Off Notice */}
      <div className="mt-4 rounded-xl border border-[#5D0261]/30 bg-[#F5EAF8] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs sm:text-sm text-[#0E1116]">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#5D0261] text-white font-display text-[11px] font-bold uppercase tracking-wider shrink-0">
            5% Off Crypto
          </span>
          <span>
            Pay with <strong className="font-bold">Cryptocurrency</strong> at checkout to get an
            extra <strong className="text-[#5D0261]">5% off</strong> your order (Bank Transfer via
            WhatsApp also available).
          </span>
        </div>
        <Link
          href="/checkout"
          className="font-display text-xs font-bold uppercase tracking-wider text-[#5D0261] underline hover:text-[#0E1116] shrink-0"
        >
          Checkout →
        </Link>
      </div>

      {/* Filter & Toggle Controls */}
      <div className="mt-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        {/* Category chips */}
        <div className="flex flex-wrap gap-2">
          <Link
            href="/shop"
            className={`inline-flex items-center min-h-[38px] px-3 py-1 font-display text-[11px] font-semibold uppercase tracking-wider transition-all border ${
              !activeCategorySlug
                ? 'badge border-accent bg-accent/10 text-accent'
                : 'text-ink-muted border-border hover:border-accent hover:text-accent'
            }`}
          >
            All
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}`}
              className={`inline-flex items-center min-h-[38px] px-3 py-1 font-display text-[11px] font-semibold uppercase tracking-wider transition-all border ${
                activeCategorySlug === cat.slug
                  ? 'badge border-accent bg-accent/10 text-accent'
                  : 'text-ink-muted border-border hover:border-accent hover:text-accent'
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>

        {/* Search + Wholesale / Bulk toggle */}
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="shop-search" className="sr-only">
            Filter products
          </label>
          <input
            id="shop-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or compound..."
            className="h-11 min-w-[210px] rounded-md border border-[#CFCDC5] bg-white px-3.5 text-sm text-[#0E1116] focus:border-accent focus:outline-none"
          />

          <button
            type="button"
            role="switch"
            aria-checked={bulkOnly}
            onClick={() => setBulkOnly((prev) => !prev)}
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-md border font-display text-xs font-bold uppercase tracking-wider transition-colors ${
              bulkOnly
                ? 'border-accent bg-[#F5EAF8] text-[#5D0261]'
                : 'border-[#CFCDC5] bg-white text-[#0E1116] hover:border-accent'
            }`}
          >
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                bulkOnly ? 'bg-[#5D0261]' : 'bg-[#CFCDC5]'
              }`}
            />
            Wholesale / Bulk
          </button>
        </div>
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="mt-10 bg-white border border-[#E3E1DA] rounded-xl p-10 text-center">
          <p className="font-display text-xl font-bold uppercase text-[#0E1116]">
            No matching products found
          </p>
          <p className="mt-1 text-xs text-[#5B6470]">
            Try clearing your search filter or disabling the bulk-only filter.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} showFromTierPrice={bulkOnly} />
          ))}
        </div>
      )}
    </>
  )
}
