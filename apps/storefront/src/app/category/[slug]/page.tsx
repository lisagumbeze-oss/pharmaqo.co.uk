import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { categories, getProductsByCategory, getCategoryBySlug } from '@/lib/data'
import {
  CATEGORY_SEO_OVERRIDES,
  buildBreadcrumbSchema,
  buildCollectionSchema,
  buildPageMetadata,
} from '@/lib/seo'
import ShopCatalogClient from '@/components/shop-catalog-client'
import QuickAnswer from '@/components/quick-answer'
import FaqSection from '@/components/faq-section'
import InternalLinkHub from '@/components/internal-link-hub'
import JsonLd from '@/components/json-ld'

interface CategoryPageProps {
  params: Promise<{ slug: string }>
}

export async function generateStaticParams() {
  return categories.map((c) => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params
  const category = getCategoryBySlug(slug)
  if (!category) return {}
  const seoOverride = CATEGORY_SEO_OVERRIDES[category.slug]
  return buildPageMetadata({
    title: seoOverride?.title || `${category.name} — Retail & Wholesale Bulk`,
    description:
      seoOverride?.description ||
      `${category.description} Browse ${category.productCount} UK-stocked products and save up to 15% on bulk quantities.`,
    path: `/category/${category.slug}`,
  })
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params
  const category = getCategoryBySlug(slug)
  if (!category) notFound()

  const categoryProducts = getProductsByCategory(slug)
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
    { name: category.name, path: `/category/${category.slug}` },
  ])
  const collectionSchema = buildCollectionSchema({
    name: `${category.name} — Pharmaqo Labs`,
    description: category.description,
    path: `/category/${category.slug}`,
    items: categoryProducts.map((p) => ({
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
          <Link href="/shop" className="transition-colors hover:text-accent">
            Shop
          </Link>
          <span>/</span>
          <span className="text-ink">{category.name}</span>
        </nav>

        {/* Header */}
        {category.slug === 'pharmagrade' ? (
          <div className="mt-6 rounded-2xl bg-[#0E1116] text-[#F6F5F1] border border-[#2B3440] p-7 sm:p-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#19C3A6]/15 border border-[#19C3A6]/40 font-display text-xs font-bold uppercase tracking-[0.16em] text-[#19C3A6]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#19C3A6]" aria-hidden="true" />
                Featured Collection · {category.productCount} Cycle Stacks
              </span>
              <h1 className="mt-3 font-display text-4xl font-bold uppercase tracking-tight text-white sm:text-5xl">
                {category.name}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#C9CDD2] leading-relaxed">
                {category.description} Save up to 15% automatically on 10+ unit bulk orders plus an
                extra 5% at checkout with Cryptocurrency, with tracked Royal Mail &amp; DPD UK/EU
                dispatch.
              </p>
            </div>
            <Link
              href="/wholesale"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md bg-accent text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-bright transition-colors shrink-0"
            >
              Wholesale Tier Pricing →
            </Link>
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                Category
              </p>
              <h1 className="mt-1 font-display text-4xl font-bold uppercase tracking-tight text-ink sm:text-5xl">
                {category.name}
              </h1>
              <p className="mt-3 max-w-2xl text-base text-ink-muted">{category.description}</p>
            </div>
            <Link
              href="/wholesale"
              className="text-xs font-semibold uppercase tracking-wider text-[#0B6B5B] underline hover:text-accent shrink-0"
            >
              Wholesale tier pricing →
            </Link>
          </div>
        )}

        <div className="mt-6">
          <QuickAnswer
            path={`/category/${category.slug}`}
            contained={false}
            includeSchema={false}
          />
        </div>

        <ShopCatalogClient
          initialProducts={categoryProducts}
          categories={categories}
          activeCategorySlug={slug}
        />
      </div>
      <div className="mt-12">
        <FaqSection path={`/category/${category.slug}`} />
      </div>
      <div>
        <InternalLinkHub path={`/category/${category.slug}`} />
      </div>
    </div>
  )
}
