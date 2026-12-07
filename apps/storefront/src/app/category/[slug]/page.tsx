import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { categories, getProductsByCategory, getCategoryBySlug } from '@/lib/data'
import ShopCatalogClient from '@/components/shop-catalog-client'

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
  return {
    title: `${category.name} — Retail & Wholesale Bulk`,
    description: `${category.description} Save up to 15% on bulk quantities.`,
  }
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params
  const category = getCategoryBySlug(slug)
  if (!category) notFound()

  const categoryProducts = getProductsByCategory(slug)

  return (
    <div className="py-12">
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

        <ShopCatalogClient
          initialProducts={categoryProducts}
          categories={categories}
          activeCategorySlug={slug}
        />
      </div>
    </div>
  )
}
