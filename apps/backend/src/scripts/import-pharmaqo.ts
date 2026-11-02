/**
 * ──────────────────────────────────────────────────────
 *  Import Pharmaqo Labs Products into Medusa v2
 *
 *  Reads:  apps/backend/src/data/pharmaqo_catalog.json
 *  Creates: categories → products → variants → prices
 *
 *  Run:  pnpm --filter backend exec medusa exec ./src/scripts/import-pharmaqo.ts
 * ──────────────────────────────────────────────────────
 */

import {
  ExecArgs,
  IProductModuleService,
  ISalesChannelModuleService,
} from '@medusajs/framework/types'
import { ContainerRegistrationKeys, Modules } from '@medusajs/framework/utils'
import * as fs from 'node:fs'
import * as path from 'node:path'

// ── Types (matching scraper output) ─────────────────
interface SpecRow {
  key: string
  value: string
}

interface ScrapedProduct {
  slug: string
  url: string
  title: string
  price_gbp: number
  price_raw: string
  thumbnail: string
  images: string[]
  source_id: string
  category_breadcrumb: string[]
  short_description: string
  description_html: string
  specs: SpecRow[]
  related_product_slugs: string[]
  scraped_at: string
}

interface CatalogMeta {
  source: string
  brand: string
  total_products: number
  scraped_at: string
  categories: { name: string; slug: string; count: number }[]
}

interface CatalogData {
  meta: CatalogMeta
  products: ScrapedProduct[]
}

// ── Helpers ─────────────────────────────────────────
function specsToMetadata(specs: SpecRow[]): Record<string, string> {
  const meta: Record<string, string> = {}
  for (const s of specs) {
    const key = s.key
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/(^_|_$)/g, '')
    if (key && s.value) {
      meta[key] = s.value
    }
  }
  return meta
}

function cleanTitle(raw: string): string {
  // Remove trailing brand suffixes like "– Pharmaqo Labs", "– PharmaQo", etc.
  return raw
    .replace(/\s*[–-]\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?|PHARMAQO\s*LABS?)\s*$/i, '')
    .replace(/\s*\|\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?)\s*$/i, '')
    .trim()
}

function buildDescription(product: ScrapedProduct): string {
  // Build a clean text description from specs
  const lines: string[] = []

  if (product.short_description && product.short_description !== 'Category') {
    lines.push(product.short_description)
    lines.push('')
  }

  // Add key specs as readable text
  for (const spec of product.specs) {
    if (!['Product Name', 'Manufacturer Information'].includes(spec.key)) {
      lines.push(`${spec.key}: ${spec.value.replace(/\n+/g, ', ')}`)
    }
  }

  return lines.join('\n').trim() || product.title
}

// ── Main ────────────────────────────────────────────
export default async function importPharmaqo({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const productService: IProductModuleService = container.resolve(Modules.PRODUCT)
  const salesChannelService: ISalesChannelModuleService = container.resolve(Modules.SALES_CHANNEL)

  logger.info('═══════════════════════════════════════════')
  logger.info('  Pharmaqo Labs Product Import')
  logger.info('═══════════════════════════════════════════')

  // ── Load catalog ────────────────────────────────────
  const catalogPath = path.resolve(process.cwd(), 'src', 'data', 'pharmaqo_catalog.json')
  if (!fs.existsSync(catalogPath)) {
    logger.error(`❌ Catalog not found at ${catalogPath}`)
    logger.error('   Run the scraper first: npx tsx src/scripts/scrape-pharmaqo.ts')
    return
  }

  const catalog: CatalogData = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'))
  logger.info(
    `📁 Loaded catalog: ${catalog.meta.total_products} products, ${catalog.meta.categories.length} categories`,
  )

  // ── Get default sales channel ──────────────────────
  const channels = await salesChannelService.listSalesChannels({ name: 'Default Sales Channel' })
  const defaultChannel = channels?.[0]
  if (defaultChannel) {
    logger.info(`📺 Sales channel: ${defaultChannel.name} (${defaultChannel.id})`)
  }

  // ── Create categories ──────────────────────────────
  logger.info('\n── Creating categories ──────────────────')
  const categoryMap: Record<string, string> = {} // slug → id

  for (const catMeta of catalog.meta.categories) {
    const existing = await productService.listProductCategories({ handle: catMeta.slug })
    if (existing.length > 0 && existing[0]) {
      categoryMap[catMeta.slug] = existing[0].id
      logger.info(`  ⏭️  Category exists: ${catMeta.name} (${existing[0].id})`)
    } else {
      const created = await productService.createProductCategories({
        name: catMeta.name,
        handle: catMeta.slug,
        is_active: true,
        is_internal: false,
      })
      categoryMap[catMeta.slug] = created.id
      logger.info(`  ✅ Created category: ${catMeta.name} (${created.id})`)
    }
  }

  // Build a name → slug lookup for matching products to categories
  const catNameToSlug: Record<string, string> = {}
  for (const c of catalog.meta.categories) {
    catNameToSlug[c.name] = c.slug
  }

  // ── Create products ────────────────────────────────
  logger.info('\n── Importing products ───────────────────')

  let created = 0
  let skipped = 0
  let errors = 0

  for (const product of catalog.products) {
    // Check if already exists
    const existing = await productService.listProducts({ handle: product.slug })
    if (existing.length > 0) {
      skipped++
      logger.info(`  ⏭️  Exists: ${product.title}`)
      continue
    }

    // Resolve category IDs
    const categoryIds: string[] = []
    for (const breadcrumb of product.category_breadcrumb) {
      const catSlug = catNameToSlug[breadcrumb]
      if (catSlug && categoryMap[catSlug]) {
        categoryIds.push(categoryMap[catSlug])
      }
    }

    // Build metadata from specs
    const metadata = {
      ...specsToMetadata(product.specs),
      source_url: product.url,
      source_id: product.source_id,
      brand: 'Pharmaqo Labs',
    }

    // Build images array
    const images = product.images
      .filter((url) => url && !url.includes('lab_tested'))
      .map((url) => ({ url }))

    try {
      await productService.createProducts({
        title: cleanTitle(product.title),
        handle: product.slug,
        description: buildDescription(product),
        status: 'published',
        thumbnail: product.thumbnail || product.images[0] || '',
        images,
        category_ids: categoryIds,
        tags: product.category_breadcrumb.map((cat) => ({
          value: cat.toLowerCase().replace(/\s+/g, '-'),
        })),
        metadata,
        options: [
          {
            title: 'Default',
            values: ['Standard'],
          },
        ],
        variants: [
          {
            title: 'Standard',
            sku: product.slug,
            manage_inventory: false,
            prices: [
              {
                amount: product.price_gbp,
                currency_code: 'gbp',
              },
            ],
            options: {
              Default: 'Standard',
            },
          },
        ],
      } as any)

      created++
      const priceStr = (product.price_gbp / 100).toFixed(2)
      logger.info(`  📦 ${cleanTitle(product.title)} — £${priceStr}`)
    } catch (err: any) {
      errors++
      logger.error(`  ❌ Failed: ${product.title} — ${err.message}`)
    }
  }

  // ── Link products to sales channel ─────────────────
  if (defaultChannel && created > 0) {
    logger.info('\n── Linking products to sales channel ────')
    try {
      const allProducts = await productService.listProducts(
        { handle: catalog.products.map((p) => p.slug) },
        { take: 200 },
      )
      const link = container.resolve(ContainerRegistrationKeys.LINK)
      for (const prod of allProducts) {
        try {
          await link.create({
            [Modules.PRODUCT]: { product_id: prod.id },
            [Modules.SALES_CHANNEL]: { sales_channel_id: defaultChannel.id },
          })
        } catch {
          // Link may already exist, ignore
        }
      }
      logger.info(`  ✅ Linked ${allProducts.length} products to ${defaultChannel.name}`)
    } catch (err: any) {
      logger.warn(`  ⚠️  Sales channel linking issue: ${err.message}`)
    }
  }

  // ── Summary ────────────────────────────────────────
  logger.info('\n═══════════════════════════════════════════')
  logger.info(`  ✅ Created:  ${created}`)
  logger.info(`  ⏭️  Skipped:  ${skipped}`)
  logger.info(`  ❌ Errors:   ${errors}`)
  logger.info(`  📊 Total:    ${catalog.products.length}`)
  logger.info('═══════════════════════════════════════════\n')
}
