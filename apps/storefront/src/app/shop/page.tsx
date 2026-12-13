import type { Metadata } from 'next'
import Link from 'next/link'
import { products, categories } from '@/lib/data'
import { buildBreadcrumbSchema, buildCollectionSchema, buildPageMetadata } from '@/lib/seo'
import ShopCatalogClient from '@/components/shop-catalog-client'
import QuickAnswer from '@/components/quick-answer'
import FaqSection from '@/components/faq-section'
import InternalLinkHub from '@/components/internal-link-hub'
import JsonLd from '@/components/json-ld'

const SHOP_TITLE = `Shop Pharmaqo Labs Online UK — ${products.length} Products`
const SHOP_DESC = `Browse all ${products.length} authentic Pharmaqo Labs formulations across ${categories.length} categories including PHARMAGRADE cycle stacks, with public lab verification, bulk tier savings up to 15%, and tracked UK & EU shipping.`

export const metadata: Metadata = buildPageMetadata({
  title: SHOP_TITLE,
  description: SHOP_DESC,
  path: '/shop',
})

export default function ShopPage() {
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
  ])
  const collectionSchema = buildCollectionSchema({
    name: SHOP_TITLE,
    description: SHOP_DESC,
    path: '/shop',
    items: products.map((p) => ({
      name: p.name,
      path: `/product/${p.handle}`,
      image: p.image,
    })),
  })

  return (
    <div className="py-12">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={collectionSchema} />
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

        <div className="mt-6">
          <QuickAnswer path="/shop" contained={false} includeSchema={false} />
        </div>

        <ShopCatalogClient initialProducts={products} categories={categories} />
      </div>
      <div className="mt-12">
        <FaqSection path="/shop" />
      </div>
      <div>
        <InternalLinkHub path="/shop" />
      </div>
    </div>
  )
}
