'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Category, Product } from '@/lib/data'
import ProductCard from './product-card'
import ContactChannelIcons from '@/components/contact-channel-icons'
import { useCart } from '@/context/cart-context'
import { isWholesaleProduct } from '@/lib/wholesale'
import { trackWholesaleEvent } from '@/lib/analytics'

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'name-asc' | 'name-desc'

function getEffectivePrice(product: Product): number {
  if (product.salePrice != null && product.salePrice > 0 && product.salePrice < product.price) {
    return product.salePrice
  }
  return product.price
}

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
  const router = useRouter()
  const { wholesaleConfig } = useCart()
  const [bulkOnly, setBulkOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('featured')

  const maxDiscount = useMemo(() => {
    return wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)
  }, [wholesaleConfig.tiers])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = initialProducts.filter((p) => {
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

    if (sortBy === 'featured') return filtered

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return getEffectivePrice(a) - getEffectivePrice(b)
        case 'price-desc':
          return getEffectivePrice(b) - getEffectivePrice(a)
        case 'name-asc':
          return a.name.localeCompare(b.name)
        case 'name-desc':
          return b.name.localeCompare(a.name)
        default:
          return 0
      }
    })
  }, [initialProducts, bulkOnly, search, sortBy, wholesaleConfig])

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
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Link
          href="/shop"
          className={`inline-flex items-center min-h-[38px] px-3.5 rounded-full border font-display text-xs font-bold uppercase tracking-wider transition-colors ${
            !activeCategorySlug
              ? 'bg-[#0E1116] text-white border-[#0E1116]'
              : 'bg-white text-[#0E1116] border-[#CFCDC5] hover:border-accent'
          }`}
        >
          All ({categories.reduce((sum, c) => sum + c.productCount, 0)})
        </Link>
        {categories.map((cat) => {
          const isActive = activeCategorySlug === cat.slug
          const isPharmagrade = cat.slug === 'pharmagrade'
          return (
            <Link
              key={cat.slug}
              href={`/category/${cat.slug}`}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full border font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                isActive
                  ? 'bg-accent text-white border-accent shadow-sm'
                  : isPharmagrade
                    ? 'bg-[#0E1116] text-[#F6F5F1] border-[#0E1116] hover:bg-accent hover:border-accent'
                    : 'bg-white text-[#0E1116] border-[#CFCDC5] hover:border-accent'
              }`}
            >
              {isPharmagrade && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#19C3A6]" aria-hidden="true" />
              )}
              <span>{cat.name}</span>
              <span className={isActive || isPharmagrade ? 'opacity-80' : 'text-ink-muted'}>
                ({cat.productCount})
              </span>
            </Link>
          )
        })}
      </div>

      <div className="mt-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Category & Sort dropdowns */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:shrink-0">
          {/* Category dropdown */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="shop-category-select"
              className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted shrink-0"
            >
              Category
            </label>
            <div className="relative flex-1 sm:flex-initial">
              <select
                id="shop-category-select"
                value={activeCategorySlug ?? ''}
                onChange={(e) => {
                  const slug = e.target.value
                  router.push(slug ? `/category/${slug}` : '/shop')
                }}
                className={`h-11 w-full sm:w-[195px] xl:w-[220px] truncate appearance-none rounded-md border pl-3 pr-9 font-display text-xs font-bold uppercase tracking-wider transition-colors focus:border-accent focus:outline-none cursor-pointer ${
                  activeCategorySlug
                    ? 'border-accent bg-[#F5EAF8] text-[#5D0261]'
                    : 'border-[#CFCDC5] bg-white text-[#0E1116] hover:border-accent'
                }`}
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name} ({cat.productCount})
                  </option>
                ))}
              </select>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              >
                <path
                  d="M5.5 7.75L10 12.25L14.5 7.75"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Sort by dropdown */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="shop-sort-select"
              className="font-display text-xs font-bold uppercase tracking-wider text-ink-muted shrink-0"
            >
              Sort by
            </label>
            <div className="relative flex-1 sm:flex-initial">
              <select
                id="shop-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className={`h-11 w-full sm:w-[170px] xl:w-[190px] truncate appearance-none rounded-md border pl-3 pr-9 font-display text-xs font-bold uppercase tracking-wider transition-colors focus:border-accent focus:outline-none cursor-pointer ${
                  sortBy !== 'featured'
                    ? 'border-accent bg-[#F5EAF8] text-[#5D0261]'
                    : 'border-[#CFCDC5] bg-white text-[#0E1116] hover:border-accent'
                }`}
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name-asc">Name: A–Z</option>
                <option value="name-desc">Name: Z–A</option>
              </select>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              >
                <path
                  d="M5.5 7.75L10 12.25L14.5 7.75"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Search + Wholesale / Bulk toggle */}
        <div className="flex flex-nowrap items-center gap-3 min-w-0 lg:flex-1 lg:justify-end">
          <label htmlFor="shop-search" className="sr-only">
            Filter products
          </label>
          <input
            id="shop-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or compound..."
            className="h-11 min-w-0 flex-1 lg:flex-initial lg:w-[200px] xl:w-[240px] rounded-md border border-[#CFCDC5] bg-white px-3.5 text-sm text-[#0E1116] focus:border-accent focus:outline-none"
          />

          <button
            type="button"
            role="switch"
            aria-checked={bulkOnly}
            onClick={() => setBulkOnly((prev) => !prev)}
            className={`inline-flex shrink-0 whitespace-nowrap items-center gap-2 min-h-[44px] px-4 rounded-md border font-display text-xs font-bold uppercase tracking-wider transition-colors ${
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
        <div className="mt-10 bg-white border border-[#E3E1DA] rounded-xl p-10 text-center flex flex-col items-center gap-4">
          <div>
            <p className="font-display text-xl font-bold uppercase text-[#0E1116]">
              No matching products found
            </p>
            <p className="mt-1 text-xs text-[#5B6470]">
              Try clearing your search filter, or message our team to check availability.
            </p>
          </div>
          <ContactChannelIcons
            variant="buttons"
            location="empty_search"
            ctx="general"
            page={activeCategorySlug ? `/category/${activeCategorySlug}` : '/shop'}
            title={search ? `Product search: ${search}` : 'Product catalog'}
          />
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
