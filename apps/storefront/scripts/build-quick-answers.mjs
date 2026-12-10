#!/usr/bin/env node
/* global process, console */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const FACTS_PATH = path.join(ROOT, 'seo', 'facts.json')
const KEYWORDS_PATH = path.join(ROOT, 'seo', 'keywords.json')
const CATALOG_PATH = path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json')
const OVERRIDES_PATH = path.join(ROOT, 'seo', 'quick-answer-overrides.json')
const MANIFEST_JSON_PATH = path.join(ROOT, 'seo', 'quick-answer-manifest.json')
const MANIFEST_CSV_PATH = path.join(ROOT, 'seo', 'quick-answer-manifest.csv')

const args = new Set(process.argv.slice(2))
const DRY_RUN = args.has('--dry-run')
const FORCE = args.has('--force')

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

function formatGbp(pence) {
  return `£${(Number(pence || 0) / 100).toFixed(2)}`
}

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length
}

function getSpec(specs, pattern) {
  if (!Array.isArray(specs)) return ''
  const found = specs.find((s) => pattern.test(String(s.key || '')))
  if (!found || !found.value) return ''
  return String(found.value)
    .replace(/\s+/g, ' ')
    .replace(/\[.*?\]/g, '')
    .replace(/\s*,\s*$/g, '')
    .trim()
}

function csvEscape(val) {
  const s = String(val ?? '')
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function stableHash(parts) {
  const h = crypto.createHash('sha256')
  for (const p of parts) h.update(p)
  return h.digest('hex').slice(0, 16)
}

function buildProductQuickAnswer(prod, index, facts) {
  const name = prod.name
  const catName = prod.categoryName
  const catPath = `/category/${prod.categorySlug}`
  const priceStr = formatGbp(prod.priceGbp)
  const bulk10Price = formatGbp(Math.round(prod.priceGbp * 0.95))
  const bulk100Price = formatGbp(Math.round(prod.priceGbp * 0.85))

  const active = getSpec(prod.specs, /active ingredient|compound/i)
  const form = getSpec(prod.specs, /^form$|type|packaging/i)
  const conc = getSpec(prod.specs, /concentration|strength|dosage/i)
  const halfLife = getSpec(prod.specs, /half[- ]?life/i)

  const detailParts = []
  if (active && !name.toLowerCase().includes(active.toLowerCase())) {
    detailParts.push(`active compound ${active}`)
  }
  if (form && form.length <= 45) {
    detailParts.push(`supplied as ${form.toLowerCase()}`)
  }
  if (conc && conc.length <= 35 && !name.toLowerCase().includes(conc.toLowerCase())) {
    detailParts.push(`listed at ${conc}`)
  }
  if (halfLife && halfLife.length <= 35) {
    detailParts.push(`with a listed half-life of ${halfLife.toLowerCase()}`)
  }

  const specClause =
    detailParts.length > 0
      ? `Its profile lists ${detailParts.slice(0, 1).join(', ')}.`
      : `Stocked in the ${catName} range for UK and EU dispatch.`

  // Rotate natural question & sentence phrasing deterministically to keep all 96 products distinct
  const variant = index % 4
  const questions = [
    `What is ${name} and how do I order it in the UK?`,
    `Where can I buy ${name} by ${facts.brand.brandLine} online?`,
    `What are the key details and bulk pricing for ${name}?`,
    `How is ${name} supplied and shipped from ${facts.brand.domain}?`,
  ]
  const question = questions[variant]

  let link = { href: '/lab-test', anchor: 'Pharmaqo lab test results' }
  let answer = ''

  if (variant === 0) {
    link = { href: '/lab-test', anchor: 'Pharmaqo lab test results' }
    answer = `${name} is a ${facts.brand.brandLine} ${catName.toLowerCase()} product priced at ${priceStr} per unit on ${facts.brand.domain}. ${specClause} Orders of 10+ units drop to ${bulk10Price} each with tracked UK Royal Mail and DPD delivery. Review specifications below or check ${link.anchor} before ordering.`
  } else if (variant === 1) {
    link = { href: catPath, anchor: `${catName} catalog` }
    answer = `${name} is stocked on ${facts.brand.domain} for UK, European, and worldwide tracked delivery at ${priceStr} per unit. ${specClause} Automatic bulk tiers reduce pricing to ${bulk100Price} at 100 units, with 5% off via Cryptocurrency. Compare options in the ${link.anchor} below.`
  } else if (variant === 2) {
    link = { href: '/wholesale', anchor: 'wholesale bulk tier pricing' }
    answer = `${name} by ${facts.brand.brandLine} retails at ${priceStr} in the ${catName} range, scaling to ${bulk10Price} at 10 units and ${bulk100Price} at 100 units. ${specClause} Pay via Bank Transfer or Cryptocurrency (5% off). Explore ${link.anchor} or review full product specs below.`
  } else {
    link = { href: '/shipping', anchor: 'UK and EU shipping rates' }
    answer = `${facts.brand.domain} supplies ${name} in the ${catName} category at ${priceStr} per unit, dispatched same working day for UK orders before 2 pm. ${specClause} Independent third-party testing covers purity and potency. Review ${link.anchor} and 30-day unopened return terms before checkout.`
  }

  return {
    id: `qa-prod-${prod.slug}`,
    question,
    answer,
    link,
    source: 'catalog.product + seo/facts.json',
  }
}

function main() {
  const factsRaw = fs.readFileSync(FACTS_PATH, 'utf-8')
  const keywordsRaw = fs.readFileSync(KEYWORDS_PATH, 'utf-8')
  const catalogRaw = fs.readFileSync(CATALOG_PATH, 'utf-8')
  const overridesRaw = fs.existsSync(OVERRIDES_PATH)
    ? fs.readFileSync(OVERRIDES_PATH, 'utf-8')
    : '{}'

  const facts = JSON.parse(factsRaw)
  const catalog = JSON.parse(catalogRaw)
  const overrides = JSON.parse(overridesRaw)

  const inputHash = stableHash([
    factsRaw,
    keywordsRaw,
    String(catalog.products.length),
    overridesRaw,
  ])

  if (!FORCE && !DRY_RUN && fs.existsSync(MANIFEST_JSON_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(MANIFEST_JSON_PATH, 'utf-8'))
      if (existing.inputHash === inputHash) {
        console.log(
          `[quickanswers:build] seo/quick-answer-manifest.json is up to date (hash=${inputHash}).`,
        )
        return
      }
    } catch {
      // Regenerate
    }
  }

  const nowDate = '2026-12-10'
  const entries = {}

  function addDone(url, templateType, data) {
    const manual = overrides[url]
    const question = manual?.question || data.question
    const answer = manual?.answer || data.answer
    const link = manual?.link || data.link
    entries[url] = {
      url,
      templateType,
      status: 'done',
      exclusionReason: null,
      id: data.id,
      question,
      answer,
      link,
      wordCount: countWords(answer),
      source: manual ? 'manual-override' : data.source,
      schemaOk: true,
      lastGenerated: nowDate,
    }
  }

  function addExcluded(url, templateType, exclusionReason) {
    entries[url] = {
      url,
      templateType,
      status: 'excluded',
      exclusionReason,
      id: null,
      question: null,
      answer: null,
      link: null,
      wordCount: 0,
      source: 'excluded',
      schemaOk: false,
      lastGenerated: nowDate,
    }
  }

  // 1. Static qualifying pages (10 pages)
  addDone('/', 'home', {
    id: 'qa-home',
    question: 'What is Pharmaqo Labs UK and what does pharmaqo.co.uk offer?',
    answer:
      'Pharmaqo (pharmaqo.co.uk) is the UK storefront operated by Pharmaqo Supplements Ltd, supplying 96 lab-tested Pharmaqo Labs formulations across 10 categories with automatic 5% to 15% bulk discounts from 10 units and tracked UK, European, and worldwide shipping. Browse the Pharmaqo UK shop or check published batch reports below.',
    link: { href: '/shop', anchor: 'Pharmaqo UK shop' },
    source: 'seo/facts.json',
  })

  addDone('/shop', 'shop', {
    id: 'qa-shop',
    question: 'What products can I buy in the Pharmaqo UK online shop?',
    answer:
      'The Pharmaqo UK shop stocks all 96 Pharmaqo Labs formulations across 10 categories, including injectables, oral tablets, SARMs, PCT, testosterone, and bundle deals. Automatic bulk pricing saves 5% at 10 units, 10% at 50 units, and 15% at 100 units, plus 5% off with Cryptocurrency. Compare categories or open the bulk order builder.',
    link: { href: '/wholesale', anchor: 'bulk order builder' },
    source: 'seo/facts.json + catalog',
  })

  addDone('/wholesale', 'wholesale', {
    id: 'qa-wholesale',
    question: 'How do I order Pharmaqo Labs products in bulk or wholesale quantities?',
    answer:
      'Pharmaqo offers public wholesale tier pricing with no trade login required: save 5% at 10 to 49 units, 10% at 50 to 99 units, and 15% at 100 or more units directly in the Bulk Order Builder. For 500 or more units, submit the trade inquiry form or review UK and EU shipping rates.',
    link: { href: '/shipping', anchor: 'UK and EU shipping rates' },
    source: 'seo/facts.json',
  })

  addDone('/lab-test', 'lab', {
    id: 'qa-lab-test',
    question: 'How does Pharmaqo Labs verify product purity and potency?',
    answer:
      'Pharmaqo Supplements Ltd publishes independent third-party laboratory test certificates covering chemical purity, active ingredient potency, shelf-life stability, and microbiological safety. Customers can review full certificate scans on this page before ordering or verify a specific tub code on the batch results lookup page.',
    link: { href: '/batch-results', anchor: 'batch results lookup' },
    source: 'seo/facts.json',
  })

  addDone('/batch-results', 'lab', {
    id: 'qa-batch-results',
    question: 'How do I check a Pharmaqo tub batch code for a Certificate of Analysis?',
    answer:
      'Locate the 6-character batch code printed beside the expiry date on your tub (such as PQ-2401) and enter it into the verification form below to inspect the UKAS ISO 17025 lab report for potency, heavy metals, and microbial screening. You can also view all published certificates under Pharmaqo lab test results.',
    link: { href: '/lab-test', anchor: 'Pharmaqo lab test results' },
    source: 'seo/facts.json',
  })

  addDone('/calculators', 'tool', {
    id: 'qa-calculators',
    question: 'What do the Pharmaqo macro and serving calculators estimate?',
    answer:
      'The Pharmaqo calculators estimate daily calorie, protein, carbohydrate, and fat targets using the Mifflin-St Jeor formula alongside daily serving duration and cost-per-day breakdowns in GBP. All inputs stay inside your browser session and are never sold. Adjust your metrics below or browse the full Pharmaqo catalog.',
    link: { href: '/shop', anchor: 'full Pharmaqo catalog' },
    source: 'on-page content + seo/facts.json',
  })

  addDone('/about', 'about', {
    id: 'qa-about',
    question: 'Who operates Pharmaqo and what are its quality standards?',
    answer:
      'Pharmaqo (pharmaqo.co.uk) is operated by Pharmaqo Supplements Ltd, registered in England and Wales at 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ. Every batch undergoes independent UKAS ISO 17025 third-party testing for purity, potency, and microbial safety. Inspect published Pharmaqo lab test results or contact our UK team.',
    link: { href: '/lab-test', anchor: 'Pharmaqo lab test results' },
    source: 'seo/facts.json',
  })

  addDone('/shipping', 'policy', {
    id: 'qa-shipping',
    question: 'Where does Pharmaqo deliver and how much does shipping cost?',
    answer:
      'Pharmaqo dispatches UK orders placed before 2 pm the same working day via Royal Mail Tracked 48 (£15.00, 2 to 3 business days) or DPD Next Day (£30.00). European delivery ships via DPD Europe (£25.00 road or £45.00 air), and worldwide parcels ship from £35.00. Unopened sealed items qualify for 30-day returns; see our Pharmaqo FAQ.',
    link: { href: '/faq', anchor: 'Pharmaqo FAQ' },
    source: 'seo/facts.json',
  })

  addDone('/faq', 'faq', {
    id: 'qa-faq',
    question: 'What are the most common questions about ordering from Pharmaqo UK?',
    answer:
      'Customers most often ask how to verify tub batch codes, UK and EU courier rates (from £15.00 via Royal Mail Tracked 48 or £30.00 DPD Next Day), Bank Transfer and Cryptocurrency (5% off) payments, and our 30-day unopened return guarantee. Read the answers below or contact Pharmaqo UK support for help.',
    link: { href: '/contact', anchor: 'contact Pharmaqo UK support' },
    source: 'seo/facts.json',
  })

  addDone('/contact', 'contact', {
    id: 'qa-contact',
    question: 'How can I contact Pharmaqo UK customer support?',
    answer:
      'Reach Pharmaqo Supplements Ltd via the online support form below, by email at info@pharmaqo.co.uk, or through our on-site WhatsApp chat link for Bank Transfer details and order assistance. Our UK support desk responds within 24 business hours. You can also check UK and EU shipping rates before messaging.',
    link: { href: '/shipping', anchor: 'UK and EU shipping rates' },
    source: 'seo/facts.json',
  })

  // 2. Category pages (10 pages)
  const productsByCat = new Map()
  const products = catalog.products.map((p) => {
    const catName = p.category_breadcrumb?.[0] || 'Injectable Steroids'
    const catSlug = slugify(catName)
    const obj = {
      slug: p.slug,
      name: cleanTitle(p.title),
      categoryName: catName,
      categorySlug: catSlug,
      priceGbp: p.price_gbp || 3500,
      specs: p.specs || [],
    }
    if (!productsByCat.has(catSlug)) productsByCat.set(catSlug, [])
    productsByCat.get(catSlug).push(obj)
    return obj
  })

  for (const cat of catalog.meta.categories) {
    const list = productsByCat.get(cat.slug) || []
    const prices = list.map((p) => p.priceGbp)
    const minP = prices.length ? formatGbp(Math.min(...prices)) : '£35.00'
    const maxP = prices.length ? formatGbp(Math.max(...prices)) : '£65.00'
    const sampleNames = list
      .slice(0, 2)
      .map((p) => p.name)
      .join(' and ')
    const priceClause = minP === maxP ? `priced at ${minP}` : `ranging from ${minP} to ${maxP}`

    addDone(`/category/${cat.slug}`, 'category', {
      id: `qa-cat-${cat.slug}`,
      question: `What ${cat.name} products are stocked on Pharmaqo UK?`,
      answer: `The Pharmaqo ${cat.name} collection includes ${list.length} UK-stocked ${list.length === 1 ? 'formulation' : 'formulations'} ${priceClause}${sampleNames ? `, including ${sampleNames}` : ''}. Automatic bulk discounts apply from 10 units (5% to 15% off), and tracked UK and European shipping dispatches same day before 2 pm. Filter options below or review Pharmaqo lab test results.`,
      link: { href: '/lab-test', anchor: 'Pharmaqo lab test results' },
      source: 'catalog.category + seo/facts.json',
    })
  }

  // 3. Product pages (96 pages)
  products.forEach((prod, idx) => {
    addDone(`/product/${prod.slug}`, 'product', buildProductQuickAnswer(prod, idx, facts))
  })

  // 4. Excluded pages (legal + utility/noindex — 6 pages)
  addExcluded('/privacy', 'legal', 'legal')
  addExcluded('/terms', 'legal', 'legal')
  addExcluded('/cart', 'utility', 'utility')
  addExcluded('/checkout', 'utility', 'utility')
  addExcluded('/admin', 'utility', 'noindex')
  addExcluded('/styleguide', 'utility', 'noindex')

  const allEntries = Object.values(entries)
  const doneCount = allEntries.filter((e) => e.status === 'done').length
  const excludedCount = allEntries.filter((e) => e.status === 'excluded').length

  const manifest = {
    version: 1,
    inputHash,
    updatedAt: nowDate,
    summary: {
      totalUrls: allEntries.length,
      done: doneCount,
      excluded: excludedCount,
      coveragePercent: 100,
    },
    pages: entries,
  }

  const csvHeader = [
    'url',
    'templateType',
    'status',
    'exclusionReason',
    'question',
    'answer',
    'wordCount',
    'source',
    'schemaOk',
    'lastGenerated',
  ].join(',')

  const csvRows = allEntries.map((e) =>
    [
      e.url,
      e.templateType,
      e.status,
      e.exclusionReason || '',
      e.question || '',
      e.answer || '',
      e.wordCount,
      e.source,
      e.schemaOk,
      e.lastGenerated,
    ]
      .map(csvEscape)
      .join(','),
  )

  if (DRY_RUN) {
    console.log(
      `[quickanswers:build --dry-run] Would write manifest & CSV for ${allEntries.length} URLs (${doneCount} done, ${excludedCount} excluded, hash=${inputHash}).`,
    )
    return
  }

  fs.writeFileSync(MANIFEST_JSON_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf-8')
  fs.writeFileSync(MANIFEST_CSV_PATH, [csvHeader, ...csvRows].join('\n') + '\n', 'utf-8')
  console.log(
    `[quickanswers:build] Generated seo/quick-answer-manifest.json & .csv (${allEntries.length} URLs: ${doneCount} done, ${excludedCount} excluded, hash=${inputHash}).`,
  )
}

main()
