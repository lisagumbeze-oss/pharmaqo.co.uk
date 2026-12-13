/**
 * Storefront Product and Category Data
 * Sourced from Pharmaqo Labs Catalog (101 products across 11 categories)
 */

import catalogData from './pharmaqo_catalog.json'
import type { WholesaleTierRule } from '@pharmaqo/calculators'

export interface Product {
  id: string
  handle: string
  name: string
  category: string
  categorySlug: string
  price: number // pence
  salePrice?: number | null
  stock?: number | null
  wholesaleOptOut?: boolean
  wholesaleTiers?: WholesaleTierRule[]
  servingSize: string
  ingredients: string[]
  tags: {
    goal: string
    stimulant: 'stimulant-free' | 'contains-caffeine'
  }
  description: string
  image?: string
  images?: string[]
  specs?: { key: string; value: string }[]
  rawPrice?: string
}

export interface Category {
  name: string
  slug: string
  description: string
  productCount: number
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\s*[–-]\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?|PHARMAQO\s*LABS?)\s*$/i, '')
    .replace(/\s*\|\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?)\s*$/i, '')
    .trim()
}

export const categories: Category[] = catalogData.meta.categories.map((c) => ({
  name: c.name,
  slug: c.slug,
  description:
    c.slug === 'pharmagrade'
      ? 'Official Pharmaqo Labs PHARMAGRADE — complete pharmaceutical-grade cycle stacks, independently lab verified and priced in GBP.'
      : `Official Pharmaqo Labs ${c.name} — certified pharmaceutical grade, laboratory tested purity.`,
  productCount: c.count,
}))

export const products: Product[] = (catalogData.products as any[]).map((p) => {
  const primaryCatName = p.category_breadcrumb[0] || 'Injectable Steroids'
  const primaryCatSlug = primaryCatName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

  const activeIngredient = p.specs?.find((s: any) => /active ingredient/i.test(s.key))?.value || ''
  const form =
    p.specs?.find((s: any) => /form|type|administration/i.test(s.key))?.value || 'Standard'

  // Build clean description
  let desc = p.short_description && p.short_description !== 'Category' ? p.short_description : ''
  if (!desc) {
    const uses = p.specs?.find((s: any) => /main uses|used for/i.test(s.key))?.value
    if (uses) {
      desc = uses.replace(/\n+/g, ' ')
    } else {
      desc = `${cleanTitle(p.title)} manufactured by Pharmaqo Labs. Authentic batch verification, pharmaceutical grade formulation.`
    }
  }

  return {
    id: p.slug,
    handle: p.slug,
    name: cleanTitle(p.title),
    category: primaryCatName,
    categorySlug: primaryCatSlug,
    price: p.price_gbp || 3500,
    servingSize: activeIngredient || form,
    ingredients: activeIngredient ? [activeIngredient] : ['Pharmaceutical Grade Active Compound'],
    tags: {
      goal: primaryCatSlug,
      stimulant: 'stimulant-free',
    },
    description: desc,
    image: p.thumbnail || p.images?.[0] || '',
    images: p.images && p.images.length > 0 ? p.images : p.thumbnail ? [p.thumbnail] : [],
    specs: p.specs || [],
    rawPrice: p.price_raw,
  }
})

export function getProductsByCategory(slug: string): Product[] {
  return products.filter((p) => p.categorySlug === slug)
}

export function getProductByHandle(handle: string): Product | undefined {
  return products.find((p) => p.handle === handle || p.id === handle)
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug)
}
