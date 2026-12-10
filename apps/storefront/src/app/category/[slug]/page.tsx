import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { categories, getProductsByCategory, getCategoryBySlug } from '@/lib/data'
import { buildBreadcrumbSchema, buildCollectionSchema, buildPageMetadata } from '@/lib/seo'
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
  const isPct = category.slug === 'pct'
  return buildPageMetadata({
    title: isPct
      ? 'PCT Supplements & Post Cycle Support UK — Pharmaqo Labs'
      : `${category.name} — Retail & Wholesale Bulk`,
    description: isPct
      ? `Shop lab-tested Pharmaqo Labs PCT supplements and post-cycle support products (${category.productCount} UK-stocked formulations) with tracked UK & EU delivery and up to 15% bulk savings.`
      : `${category.description} Browse ${category.productCount} UK-stocked products and save up to 15% on bulk quantities.`,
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
