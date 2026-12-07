import type { Metadata } from 'next'
import Link from 'next/link'
import { products, categories } from '@/lib/data'
import ShopCatalogClient from '@/components/shop-catalog-client'

export const metadata: Metadata = {
  title: 'Shop All Supplements & Wholesale Bulk Tiers',
  description:
    'Browse all 96 Pharmaqo Labs products across 10 categories with automatic wholesale tier discounts up to 15% from 10+ units.',
}

export default function ShopPage() {
  return (
    <div className="py-12">
      <div className="container-main">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-ink-muted">
          <Link href="/" className="transition-colors hover:text-accent">
            Home
          </Link>
          <span>/</span>
          <span className="text-ink">Shop</span>
        </nav>

        {/* Header */}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-4xl font-bold uppercase tracking-tight text-ink sm:text-5xl">
              All Products
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              {products.length} products across {categories.length} categories · Retail &amp; Bulk
              pricing
            </p>
          </div>
          <Link
            href="/wholesale"
            className="text-xs font-semibold uppercase tracking-wider text-[#0B6B5B] underline hover:text-accent"
          >
            Open Bulk Order Builder →
          </Link>
        </div>

        <ShopCatalogClient initialProducts={products} categories={categories} />
      </div>
    </div>
  )
}
