#!/usr/bin/env node
/* global process, console */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const KEYWORDS_PATH = path.join(ROOT, 'seo', 'keywords.json')
const OUTBOUND_PATH = path.join(ROOT, 'seo', 'outbound-sources.json')
const CATALOG_PATH = path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json')
const OUTPUT_PATH = path.join(ROOT, 'seo', 'link-plan.json')

const args = new Set(process.argv.slice(2))
const DRY_RUN = args.has('--dry-run')
const FORCE = args.has('--force')

const EXCLUDED_PATHS = new Set(['/cart', '/checkout', '/admin', '/styleguide'])

function cleanTitle(raw) {
  return String(raw || '')
    .replace(/\s*[–-]\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?|PHARMAQO\s*LABS?)\s*$/i, '')
    .replace(/\s*\|\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?)\s*$/i, '')
    .trim()
}

function slugify(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

function stableHash(parts) {
  const h = crypto.createHash('sha256')
  for (const p of parts) h.update(p)
  return h.digest('hex').slice(0, 16)
}

function main() {
  const keywordsRaw = fs.readFileSync(KEYWORDS_PATH, 'utf-8')
  const outboundRaw = fs.readFileSync(OUTBOUND_PATH, 'utf-8')
  const catalogRaw = fs.readFileSync(CATALOG_PATH, 'utf-8')

  const keywordsData = JSON.parse(keywordsRaw)
  const outboundData = JSON.parse(outboundRaw)
  const catalog = JSON.parse(catalogRaw)

  const inputHash = stableHash([keywordsRaw, outboundRaw, String(catalog.products.length)])

  if (!FORCE && !DRY_RUN && fs.existsSync(OUTPUT_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf-8'))
      if (existing.inputHash === inputHash) {
        console.log(`[links:build] seo/link-plan.json is up to date (hash=${inputHash}).`)
        return
      }
    } catch {
      // Regenerate if unreadable
    }
  }

  const categories = catalog.meta.categories.map((c) => ({
    name: c.name,
    slug: c.slug,
    path: `/category/${c.slug}`,
  }))

  const products = catalog.products.map((p) => {
    const catName = p.category_breadcrumb?.[0] || 'Injectable Steroids'
    const catSlug = slugify(catName)
    return {
      slug: p.slug,
      path: `/product/${p.slug}`,
      name: cleanTitle(p.title),
      categorySlug: catSlug,
      categoryName: catName,
    }
  })

  const productsByCategory = new Map()
  for (const c of categories) productsByCategory.set(c.slug, [])
  for (const p of products) {
    if (!productsByCategory.has(p.categorySlug)) productsByCategory.set(p.categorySlug, [])
    productsByCategory.get(p.categorySlug).push(p)
  }

  const staticPages = [
    { path: '/', type: 'home', topic: 'home', label: 'Pharmaqo Labs UK' },
    { path: '/shop', type: 'shop', topic: 'category', label: 'Pharmaqo UK Shop' },
    { path: '/wholesale', type: 'wholesale', topic: 'wholesale', label: 'Wholesale & Bulk Orders' },
    { path: '/lab-test', type: 'lab', topic: 'lab', label: 'Lab Test Results' },
    { path: '/batch-results', type: 'lab', topic: 'lab', label: 'Batch Results Lookup' },
    {
      path: '/calculators',
      type: 'tool',
      topic: 'calculators',
      label: 'Macro & Serving Calculators',
    },
    { path: '/about', type: 'about', topic: 'about', label: 'About Pharmaqo' },
    { path: '/shipping', type: 'policy', topic: 'shipping', label: 'Shipping & Returns' },
    { path: '/faq', type: 'faq', topic: 'faq', label: 'Frequently Asked Questions' },
    { path: '/contact', type: 'contact', topic: 'contact', label: 'Contact Support' },
    { path: '/privacy', type: 'policy', topic: 'privacy', label: 'Privacy Policy' },
    { path: '/terms', type: 'policy', topic: 'terms', label: 'Terms of Service' },
  ]

  // Build target -> keyword entry map (1 primary entry per target URL)
  const keywordByTarget = new Map()
  for (const entry of keywordsData.keywords) {
    if (!entry.target || EXCLUDED_PATHS.has(entry.target)) continue
    if (!keywordByTarget.has(entry.target)) {
      keywordByTarget.set(entry.target, entry)
    }
  }

  // Deterministic anchor rotation per target URL:
  // ~40% exact primary keyword (indices 0,1 mod 5), ~60% variants (indices 2,3,4 mod 5)
  const targetUseCounter = new Map()
  function pickAnchor(targetPath, fallbackLabel) {
    const entry = keywordByTarget.get(targetPath)
    const count = targetUseCounter.get(targetPath) || 0
    targetUseCounter.set(targetPath, count + 1)

    if (!entry) {
      return { anchor: fallbackLabel, anchorType: 'product_name', keyword: fallbackLabel }
    }
    const variants =
      Array.isArray(entry.variants) && entry.variants.length > 0 ? entry.variants : []
    const mod = count % 5
    const usePrimary = variants.length === 0 || mod === 1 || mod === 3
    if (usePrimary) {
      return { anchor: entry.keyword, anchorType: 'primary', keyword: entry.keyword }
    }
    const variantSlot = mod === 0 ? 0 : mod === 2 ? 1 : 2
    const variantIdx = Math.floor(count / 5) * 3 + variantSlot
    return {
      anchor: variants[variantIdx % variants.length],
      anchorType: 'variant',
      keyword: entry.keyword,
    }
  }

  const outboundSources = outboundData.sources || []
  const outboundCounter = new Map()
  function pickOutboundLinks(topic, pageIndex, desiredCount = 2) {
    const matching = outboundSources.filter((s) => s.topics.includes(topic))
    const pool = matching.length >= desiredCount ? matching : [...matching, ...outboundSources]
    const seen = new Set()
    const picked = []
    for (let i = 0; i < pool.length && picked.length < desiredCount; i++) {
      const src = pool[(pageIndex + i) % pool.length]
      if (seen.has(src.url)) continue
      seen.add(src.url)
      const c = outboundCounter.get(src.id) || 0
      outboundCounter.set(src.id, c + 1)
      const anchor = src.anchors[c % src.anchors.length]
      picked.push({
        href: src.url,
        anchor,
        domain: src.domain,
        sourceId: src.id,
      })
    }
    return picked
  }

  // Priority provided product targets from SEMrush data
  const priorityProductTargets = keywordsData.keywords
    .filter((k) => k.target && k.target.startsWith('/product/'))
    .sort((a, b) => (a.priority || 9) - (b.priority || 9))
    .map((k) => k.target)

  const pages = {}

  function buildPageLinks(
    sourcePath,
    contextualTargets,
    relatedTargets,
    topic,
    pageIdx,
    outboundCount,
  ) {
    const used = new Set([sourcePath])
    const contextualLinks = []
    for (const item of contextualTargets) {
      const target = typeof item === 'string' ? item : item.path
      const fallback = typeof item === 'string' ? target : item.label
      if (!target || used.has(target) || EXCLUDED_PATHS.has(target)) continue
      if (contextualLinks.length >= 8) break
      used.add(target)
      const chosen = pickAnchor(target, fallback)
      contextualLinks.push({
        href: target,
        anchor: chosen.anchor,
        anchorType: chosen.anchorType,
        keyword: chosen.keyword,
      })
    }

    const relatedLinks = []
    for (const item of relatedTargets) {
      const target = typeof item === 'string' ? item : item.path
      const fallback = typeof item === 'string' ? target : item.label
      if (!target || used.has(target) || EXCLUDED_PATHS.has(target)) continue
      if (relatedLinks.length >= 5) break
      used.add(target)
      const chosen = pickAnchor(target, fallback)
      relatedLinks.push({
        href: target,
        anchor: chosen.anchor,
        anchorType: chosen.anchorType,
        keyword: chosen.keyword,
      })
    }

    pages[sourcePath] = {
      path: sourcePath,
      contextualLinks,
      relatedLinks,
      outboundLinks: pickOutboundLinks(topic, pageIdx, outboundCount),
    }
  }

  // 1. Static / Core Pages
  staticPages.forEach((sp, idx) => {
    if (sp.path === '/') {
      buildPageLinks(
        '/',
        [
          '/shop',
          '/wholesale',
          '/lab-test',
          '/category/pct',
          priorityProductTargets[0],
          priorityProductTargets[1],
          priorityProductTargets[2],
          priorityProductTargets[3],
        ],
        ['/category/injectable-steroids', '/category/oral-steroids', '/shipping', '/about', '/faq'],
        'home',
        idx,
        3,
      )
      return
    }

    if (sp.path === '/shop') {
      buildPageLinks(
        '/shop',
        [
          '/',
          '/wholesale',
          '/lab-test',
          '/category/injectable-steroids',
          '/category/oral-steroids',
          '/category/pct',
          '/category/sarms',
          '/shipping',
        ],
        [
          priorityProductTargets[0],
          priorityProductTargets[1],
          priorityProductTargets[2],
          priorityProductTargets[3],
          priorityProductTargets[4],
        ],
        'category',
        idx,
        2,
      )
      return
    }

    const rotatedPriority = [
      priorityProductTargets[idx % priorityProductTargets.length],
      priorityProductTargets[(idx + 3) % priorityProductTargets.length],
      priorityProductTargets[(idx + 6) % priorityProductTargets.length],
    ]
    const rotatedCat = categories[idx % categories.length].path
    const nextCat = categories[(idx + 4) % categories.length].path

    buildPageLinks(
      sp.path,
      ['/', '/shop', '/wholesale', '/lab-test', rotatedCat, rotatedPriority[0]],
      ['/shipping', '/faq', '/contact', '/about', nextCat, rotatedPriority[1]],
      sp.topic,
      idx,
      sp.type === 'policy' || sp.type === 'contact' ? 2 : 3,
    )
  })

  // 2. Category Pages
  categories.forEach((cat, idx) => {
    const catProducts = productsByCategory.get(cat.slug) || []
    const priorityInCat = catProducts.filter((p) => keywordByTarget.has(p.path))
    const otherInCat = catProducts.filter((p) => !keywordByTarget.has(p.path))
    const featured = [...priorityInCat, ...otherInCat].slice(0, 4)
    const nextCat = categories[(idx + 1) % categories.length]
    const prevCat = categories[(idx + categories.length - 1) % categories.length]

    buildPageLinks(
      cat.path,
      [
        '/',
        '/shop',
        '/wholesale',
        '/lab-test',
        '/shipping',
        ...featured.slice(0, 2).map((p) => ({ path: p.path, label: p.name })),
      ],
      [
        ...featured.slice(2, 4).map((p) => ({ path: p.path, label: p.name })),
        { path: nextCat.path, label: nextCat.name },
        { path: prevCat.path, label: prevCat.name },
        '/faq',
      ],
      cat.slug === 'fat-burner' ? 'fat-burner' : 'category',
      idx + 20,
      2,
    )
  })

  // 3. Product Pages (96 products — circular sibling linking guarantees >= 3 inbound links per product!)
  products.forEach((prod, idx) => {
    const siblings = productsByCategory.get(prod.categorySlug) || []
    const posInCat = siblings.findIndex((s) => s.slug === prod.slug)
    const relatedSiblings = []
    if (siblings.length > 1) {
      for (let offset = 1; offset <= Math.min(3, siblings.length - 1); offset++) {
        const sib = siblings[(posInCat + offset) % siblings.length]
        if (sib && sib.slug !== prod.slug) {
          relatedSiblings.push({ path: sib.path, label: sib.name })
        }
      }
    }
    // If category has fewer than 4 products (e.g. 1-2 items), pull from global neighbors
    if (relatedSiblings.length < 3) {
      for (let offset = 1; offset <= 4 && relatedSiblings.length < 3; offset++) {
        const neighbor = products[(idx + offset) % products.length]
        if (neighbor.slug !== prod.slug && !relatedSiblings.some((r) => r.path === neighbor.path)) {
          relatedSiblings.push({ path: neighbor.path, label: neighbor.name })
        }
      }
    }

    const priorityBoost = priorityProductTargets[idx % priorityProductTargets.length]
    const secondaryCore = idx % 3 === 0 ? '/shipping' : idx % 3 === 1 ? '/batch-results' : '/faq'

    buildPageLinks(
      prod.path,
      [
        '/',
        `/category/${prod.categorySlug}`,
        '/wholesale',
        '/lab-test',
        '/shop',
        ...(priorityBoost !== prod.path ? [priorityBoost] : []),
      ],
      [...relatedSiblings, secondaryCore, '/contact'],
      'product',
      idx + 50,
      2,
    )
  })

  const plan = {
    version: 1,
    mode: keywordsData.mode || 'provided',
    inputHash,
    generatedFrom: {
      keywordsFile: 'seo/keywords.json',
      outboundFile: 'seo/outbound-sources.json',
      totalPages: Object.keys(pages).length,
      totalKeywords: keywordsData.keywords.length,
      totalOutboundSources: outboundSources.length,
    },
    excludedPaths: [...EXCLUDED_PATHS],
    pages,
  }

  if (DRY_RUN) {
    console.log(
      `[links:build --dry-run] Would write seo/link-plan.json for ${plan.generatedFrom.totalPages} pages (hash=${inputHash}).`,
    )
    return
  }

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(plan, null, 2) + '\n', 'utf-8')
  console.log(
    `[links:build] Generated seo/link-plan.json for ${plan.generatedFrom.totalPages} indexable pages (hash=${inputHash}).`,
  )
}

main()
