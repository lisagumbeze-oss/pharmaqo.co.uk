/* global console, fetch, process, Buffer, URL */
/**
 * Syncs the PHARMAGRADE category (5 cycle stacks) from pharmaqo-labs.us
 * with USD -> GBP conversion, local image downloads, and upsert into both
 * backend and storefront pharmaqo_catalog.json files.
 */

import * as fs from 'node:fs'
import * as path from 'node:path'

const SOURCE_URL = 'https://pharmaqo-labs.us/wp-json/wc/store/v1/products?category=16&per_page=100'
const USD_TO_GBP = 0.7734

const TITLE_OVERRIDES = {
  'old-scool-cut-cycle': 'Old School Cut Cycle',
  'beginner-cut-cycle-pharmaqo-labs-transform-your-physique': 'Beginner Cut Cycle',
  'beginner-bulk-cycle': 'Beginner Bulk Cycle',
  'advanced-cut-cycle': 'Advanced Cut Cycle',
  'advanced-bulk-cycle-pharmaqo-labs-build-muscle-fast': 'Advanced Bulk Cycle',
}

function toTitleCase(raw) {
  return raw
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&#8217;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function stripHtml(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function sanitizeDescriptionHtml(html) {
  return String(html || '')
    .replace(/<a\b[^>]*>(.*?)<\/a>/gi, '$1')
    .replace(/https?:\/\/pharmaqo-labs\.us[^\s"'<>]*/gi, 'https://pharmaqo.co.uk')
    .replace(/\s+style="[^"]*"/gi, '')
    .trim()
}

function extractShortSummary(cleanHtml, title) {
  const paragraphs = [...cleanHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter((t) => t.length > 40)

  const summary = paragraphs.slice(0, 2).join(' ')
  if (summary) return summary.slice(0, 480)
  return `${title} from Pharmaqo Labs (PHARMAGRADE). Complete structured cycle stack verified in the UK and priced in GBP.`
}

function extractSpecs(cleanHtml, cleanTitleText, slug) {
  const isCut = /cut/i.test(cleanTitleText) || /cut/i.test(slug)
  const isAdvanced = /advanced|old school/i.test(cleanTitleText)
  const focus = isCut
    ? 'Cutting cycle, lean physique conditioning & definition'
    : 'Bulking cycle, mass gain & strength progression'
  const level = isAdvanced ? 'Experienced / Advanced Athletes' : 'Entry / First-Cycle Structure'

  const listItems = [...cleanHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((m) => stripHtml(m[1]))
    .filter((t) => t.length > 6 && t.length < 180)
    .slice(0, 4)

  const specs = [
    { key: 'Product Name', value: cleanTitleText },
    { key: 'Category', value: 'PHARMAGRADE' },
    { key: 'Type', value: 'Complete Pharmaceutical-Grade Cycle Stack' },
    { key: 'Cycle Focus', value: focus },
    { key: 'Target Level', value: level },
  ]

  if (listItems.length > 0) {
    specs.push({ key: 'Key Highlights', value: listItems.join('\n') })
  }

  specs.push({ key: 'Manufacturer Information', value: 'Pharmaqo Labs' })
  return specs
}

function usdMinorToGbpPence(minorStr) {
  const minor = Number(minorStr || 0)
  if (!Number.isFinite(minor) || minor <= 0) return 0
  const usd = minor / 100
  const gbpWhole = Math.round(usd * USD_TO_GBP)
  return gbpWhole * 100
}

function formatGbpFromPence(pence) {
  return `£${(pence / 100).toFixed(2)}`
}

async function downloadImage(url, destFile) {
  fs.mkdirSync(path.dirname(destFile), { recursive: true })
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
  })
  if (!res.ok) {
    throw new Error(`Failed downloading ${url}: HTTP ${res.status}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length === 0) {
    throw new Error(`Downloaded empty image from ${url}`)
  }
  fs.writeFileSync(destFile, buf)
  return buf.length
}

function upsertCatalog(catalogPath, importedProducts, scrapedAt) {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'))
  const importedSlugs = new Set(importedProducts.map((p) => p.slug))

  // Put PHARMAGRADE products cleanly at the front/without duplicates
  const existingWithoutPharmagrade = catalog.products.filter((p) => !importedSlugs.has(p.slug))
  catalog.products = [...existingWithoutPharmagrade, ...importedProducts]

  // Rebuild PHARMAGRADE category first in meta.categories
  const otherCats = (catalog.meta?.categories || []).filter((c) => c.slug !== 'pharmagrade')
  catalog.meta.categories = [
    { name: 'PHARMAGRADE', slug: 'pharmagrade', count: importedProducts.length },
    ...otherCats,
  ]
  catalog.meta.total_products = catalog.products.length
  catalog.meta.scraped_at = scrapedAt

  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', 'utf-8')
  return catalog
}

async function main() {
  const rootDir = path.resolve(process.cwd())
  const backendCatalogPath = path.join(
    rootDir,
    'apps',
    'backend',
    'src',
    'data',
    'pharmaqo_catalog.json',
  )
  const storefrontCatalogPath = path.join(
    rootDir,
    'apps',
    'storefront',
    'src',
    'lib',
    'pharmaqo_catalog.json',
  )
  const publicImgDir = path.join(rootDir, 'apps', 'storefront', 'public', 'images', 'pharmagrade')

  if (!fs.existsSync(backendCatalogPath) || !fs.existsSync(storefrontCatalogPath)) {
    throw new Error(`Catalog JSON files not found relative to cwd=${rootDir}`)
  }

  console.log(`Fetching PHARMAGRADE catalog from ${SOURCE_URL}...`)
  const res = await fetch(SOURCE_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
  })
  if (!res.ok) {
    throw new Error(`Source API returned HTTP ${res.status}`)
  }

  const rawProducts = await res.json()
  if (!Array.isArray(rawProducts) || rawProducts.length === 0) {
    throw new Error('Source API returned 0 products for category=16 (pharmagrade)')
  }

  const scrapedAt = new Date().toISOString()
  const importedProducts = []

  for (const raw of rawProducts) {
    const slug = String(raw.slug || '').trim()
    const cleanName = TITLE_OVERRIDES[slug] || toTitleCase(String(raw.name || ''))
    const salePence = usdMinorToGbpPence(raw.prices?.price)
    const regularPence = usdMinorToGbpPence(raw.prices?.regular_price)
    const effectivePence = salePence > 0 ? salePence : regularPence

    const priceRaw =
      regularPence > effectivePence
        ? `${formatGbpFromPence(regularPence)}\n${formatGbpFromPence(effectivePence)}`
        : formatGbpFromPence(effectivePence)

    const localImages = []
    const srcImages = Array.isArray(raw.images) ? raw.images : []
    for (let idx = 0; idx < srcImages.length; idx++) {
      const imgUrl = srcImages[idx]?.src
      if (!imgUrl) continue
      const parsedExt = path.extname(new URL(imgUrl).pathname).toLowerCase()
      const ext = ['.webp', '.jpg', '.jpeg', '.png'].includes(parsedExt) ? parsedExt : '.webp'
      const fileName = idx === 0 ? `${slug}${ext}` : `${slug}-${idx + 1}${ext}`
      const destFile = path.join(publicImgDir, fileName)
      const bytes = await downloadImage(imgUrl, destFile)
      console.log(`  Downloaded ${fileName} (${bytes} bytes)`)
      localImages.push(`/images/pharmagrade/${fileName}`)
    }

    if (localImages.length === 0) {
      throw new Error(`No downloadable images found for ${slug}`)
    }

    const cleanHtml = sanitizeDescriptionHtml(raw.description || '')
    const shortDesc = extractShortSummary(cleanHtml, cleanName)
    const specs = extractSpecs(cleanHtml, cleanName, slug)

    importedProducts.push({
      slug,
      url: String(raw.permalink || `https://pharmaqo-labs.us/product/${slug}/`),
      title: `${cleanName} – Pharmaqo Labs`,
      price_gbp: effectivePence,
      price_raw: priceRaw,
      thumbnail: localImages[0],
      images: localImages,
      source_id: String(raw.id),
      category_breadcrumb: ['PHARMAGRADE'],
      short_description: shortDesc,
      description_html: cleanHtml,
      specs,
      related_product_slugs: [],
      scraped_at: scrapedAt,
    })

    console.log(
      `  Prepared: ${cleanName} (${slug}) -> ${formatGbpFromPence(effectivePence)} (was USD ${Number(raw.prices?.price || 0) / 100})`,
    )
  }

  const backendCat = upsertCatalog(backendCatalogPath, importedProducts, scrapedAt)
  const storefrontCat = upsertCatalog(storefrontCatalogPath, importedProducts, scrapedAt)

  console.log(
    `Updated backend catalog: ${backendCat.products.length} products, ${backendCat.meta.categories.length} categories`,
  )
  console.log(
    `Updated storefront catalog: ${storefrontCat.products.length} products, ${storefrontCat.meta.categories.length} categories`,
  )
}

main().catch((err) => {
  console.error('sync-pharmagrade failed:', err)
  process.exit(1)
})
