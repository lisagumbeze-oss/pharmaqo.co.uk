import type { Metadata } from 'next'
import Link from 'next/link'
import { products, categories } from '@/lib/data'
import ShopCatalogClient from '@/components/shop-catalog-client'

export const metadata: Metadata = {
  title: 'Shop Trusted PharmaQo Labs Steroids Online in the UK',
  description:
    'If you want to boost your muscle growth and improve your overall appearance, then Pharmaqo supplements are the best option. Browse all 96 products with retail & wholesale tier pricing.',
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
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-3xl">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight normal-case text-ink">
              Shop Trusted PharmaQo Labs Steroids Online in the UK
            </h1>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#3D4650]">
              If you want to boost your{' '}
              <strong className="font-bold text-ink">muscle growth</strong> and improve your overall
              appearance, then Pharmaqo supplements are the best option. These products help you to
              achieve your desired fitness goals.
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              {products.length} products across {categories.length} categories · Retail &amp; Bulk
              pricing
            </p>
          </div>
          <Link
            href="/wholesale"
            className="text-xs font-semibold uppercase tracking-wider text-[#5D0261] underline hover:text-accent-hover shrink-0"
          >
            Open Bulk Order Builder →
          </Link>
        </div>

        <ShopCatalogClient initialProducts={products} categories={categories} />
      </div>
    </div>
  )
}
