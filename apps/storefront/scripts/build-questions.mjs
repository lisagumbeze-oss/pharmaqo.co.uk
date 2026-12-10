#!/usr/bin/env node
/* global process, console */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const FACTS_PATH = path.join(ROOT, 'seo', 'facts.json')
const QUESTIONS_PATH = path.join(ROOT, 'seo', 'questions.json')
const CATALOG_PATH = path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json')
const OUTPUT_PATH = path.join(ROOT, 'seo', 'question-plan.json')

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

function stableHash(parts) {
  const h = crypto.createHash('sha256')
  for (const p of parts) h.update(String(p))
  return h.digest('hex').slice(0, 16)
}

function hashInt(str) {
  const hex = crypto.createHash('sha256').update(String(str)).digest('hex').slice(0, 8)
  return Number.parseInt(hex, 16)
}

function formatGbp(pence) {
  return `£${(Number(pence || 0) / 100).toFixed(2)}`
}

function discountedUnitPence(pricePence, discountPercent) {
  return Math.round((Number(pricePence || 0) * (100 - discountPercent)) / 100)
}

function normalizeSpecs(specs) {
  const map = new Map()
  for (const item of specs || []) {
    if (!item || !item.key || !item.value) continue
    const k = String(item.key).trim().toLowerCase()
    const v = String(item.value).replace(/\s+/g, ' ').trim()
    if (!v || v.toLowerCase() === 'details') continue
    if (!map.has(k)) map.set(k, v)
  }
  return map
}

function pickSpec(specMap, keys) {
  for (const key of keys) {
    const val = specMap.get(key.toLowerCase())
    if (val) return val
  }
  return null
}

function buildProductFaqEntry(qDef, product, facts, variantIndex) {
  const name = product.name
  const category = product.categoryName
  const price = formatGbp(product.pricePence)
  const bulk10 = formatGbp(discountedUnitPence(product.pricePence, 5))
  const bulk50 = formatGbp(discountedUnitPence(product.pricePence, 10))
  const bulk100 = formatGbp(discountedUnitPence(product.pricePence, 15))
  const cryptoPrice = formatGbp(discountedUnitPence(product.pricePence, 5))
  const specs = product.specMap

  const activeIngredient = pickSpec(specs, [
    'active ingredient',
    'active ingredients',
    'ingredients (per ml)',
    'main compounds',
    'compound',
    'chemical name',
    'active salt',
  ])
  const form = pickSpec(specs, ['form', 'type', 'classification'])
  const packaging = pickSpec(specs, ['packaging', 'pack contents'])
  const dosage = pickSpec(specs, [
    'dosage',
    'dosage strength',
    'concentration',
    'total strength',
    'recommended dosage',
  ])
  const admin = pickSpec(specs, ['administration', 'administration method', 'administration route'])
  const halfLife = pickSpec(specs, ['half-life', 'active half life'])
  const storage = pickSpec(specs, ['storage', 'storage instructions'])

  const question = qDef.question
    .replaceAll('{product}', name)
    .replaceAll('{category}', category)
    .replaceAll('{brand}', facts.brand.name)

  switch (qDef.id) {
    case 'q-0001': {
      const openings = [
        `You can order ${name} directly online from ${facts.brand.domain} at ${price} per unit with tracked UK and European delivery.`,
        `Ordering ${name} in the UK takes under two minutes on ${facts.brand.domain} (retail price ${price} per unit).`,
        `${name} is available to order online directly through ${facts.brand.domain} for ${price} per unit with no trade account required.`,
      ]
      const opening = openings[variantIndex % openings.length]
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `${opening} Select your quantity, add to basket, and complete checkout using Cryptocurrency (BTC, USDT, or USDC for an automatic 5% discount, bringing a single unit to ${cryptoPrice}) or Bank Transfer via WhatsApp.`,
        answerSource: qDef.answerSource,
        links: [
          { label: 'Shipping & Delivery Rates', href: '/shipping' },
          { label: `All ${category}`, href: `/category/${product.categorySlug}` },
        ],
      }
    }

    case 'q-0002': {
      const openings = [
        `${name} is stocked directly at ${facts.brand.domain} (${facts.brand.legalName}, London) for dispatch across the UK, Europe, and worldwide.`,
        `Buy ${name} (${category}) online at ${facts.brand.domain}, with UK same-working-day dispatch on in-stock orders placed before 2 pm.`,
        `UK and EU buyers can order ${name} directly from ${facts.brand.domain} at ${price} per unit with tracked courier delivery.`,
      ]
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `${openings[variantIndex % openings.length]} UK parcels ship via Royal Mail Tracked 48 (£15.00, 2–3 business days) or DPD Next Day Priority (£30.00), while European orders travel via DPD Europe (£25.00 road / £45.00 air).`,
        answerSource: qDef.answerSource,
        links: [{ label: 'Full UK & EU Shipping Table', href: '/shipping' }],
      }
    }

    case 'q-0003': {
      const openings = [
        `${name} is priced at ${price} for single retail units (1–9 units), with automatic wholesale tier discounts starting at 10 units.`,
        `A single unit of ${name} costs ${price} (incl. VAT), and bulk savings apply automatically in your basket from 10+ units.`,
        `Retail pricing for ${name} is ${price} per unit, dropping to ${bulk10} at 10+ units, ${bulk50} at 50+ units, and ${bulk100} at 100+ units.`,
      ]
      const tail =
        variantIndex % 3 === 2
          ? `No trade login is needed—simply adjust quantity on this page or use our Bulk Order Builder for multi-SKU orders.`
          : `Automatic tiers reduce the unit price to ${bulk10} (5% off at 10–49 units), ${bulk50} (10% off at 50–99 units), and ${bulk100} (15% off at 100+ units).`
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `${openings[variantIndex % openings.length]} ${tail}`,
        answerSource: qDef.answerSource,
        links: [{ label: 'Wholesale Bulk Order Builder', href: '/wholesale' }],
      }
    }

    case 'q-0004': {
      const openings = [
        `Every ${name} batch carries a 6-character batch code printed beside the expiry date so you can verify its third-party UKAS ISO 17025 Certificate of Analysis.`,
        `You can verify independent third-party lab testing for ${name} using the 6-character batch code printed on the packaging.`,
      ]
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `${openings[variantIndex % openings.length]} Enter your code on our Batch Results page or browse published purity, potency, stability, and microbial screening certificates on the Lab Test Results page.`,
        answerSource: qDef.answerSource,
        links: [
          { label: 'Lab Test Results', href: '/lab-test' },
          { label: 'Batch Results Lookup', href: '/batch-results' },
        ],
      }
    }

    case 'q-0005': {
      const details = []
      if (activeIngredient) details.push(`active ingredient: ${activeIngredient}`)
      if (form) details.push(`form: ${form}`)
      if (dosage) details.push(`listed strength/dosage: ${dosage}`)
      if (packaging) details.push(`packaging: ${packaging}`)
      if (halfLife) details.push(`half-life: ${halfLife}`)
      if (details.length === 0) return null
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Catalog specifications listed for ${name} (${category}) include ${details.join('; ')}. All specification details are provided for reference only—consult a qualified healthcare professional before use.`,
        answerSource: qDef.answerSource,
        links: [{ label: 'View Lab Testing Protocols', href: '/lab-test' }],
      }
    }

    case 'q-0006': {
      if (!storage) return null
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Listed storage guidance for ${name}: ${storage}. Keep original packaging sealed until use and check the printed expiry date and batch code on arrival.`,
        answerSource: qDef.answerSource,
      }
    }

    case 'q-0007': {
      if (!form && !packaging) return null
      const parts = []
      if (form) parts.push(`form: ${form}`)
      if (packaging) parts.push(`packaging: ${packaging}`)
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `${name} (${category}) is supplied as ${parts.join(', ')} by ${facts.brand.brandLine}. Each unit is priced at ${price} with automatic bulk savings starting at 10+ units.`,
        answerSource: qDef.answerSource,
      }
    }

    case 'q-0008': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `In-stock UK orders for ${name} placed before 2 pm are dispatched the same working day via Royal Mail Tracked 48 (2–3 business days, £15.00) or DPD Next Day Priority (next working day, £30.00). EU delivery takes 2–6 business days via DPD Europe.`,
        answerSource: qDef.answerSource,
        links: [{ label: 'Shipping & Returns Policy', href: '/shipping' }],
      }
    }

    case 'q-0009': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Yes. ${name} qualifies for automatic public wholesale pricing starting at 10 units (${bulk10}/unit at 10+, ${bulk50}/unit at 50+, and ${bulk100}/unit at 100+). For 500+ units or pallet loads, submit a custom quote request on our wholesale page.`,
        answerSource: qDef.answerSource,
        links: [
          {
            label: 'Request 500+ Unit Quote',
            href: `/wholesale?product=${encodeURIComponent(product.slug)}#wholesale-inquiry`,
          },
        ],
      }
    }

    case 'q-0010': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Select Cryptocurrency (BTC, USDT, or USDC) at checkout to receive an automatic 5% discount on ${name} (reducing a single unit from ${price} to ${cryptoPrice}). Ordering 10+ units unlocks an additional 5%–15% quantity tier discount.`,
        answerSource: qDef.answerSource,
      }
    }

    case 'q-0011': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Published third-party UKAS ISO 17025 lab reports for ${facts.brand.brandLine} ${category} are available on our Lab Test Results page, and individual batch certificates can be checked anytime on the Batch Results page using the 6-character code on your ${name} pack.`,
        answerSource: qDef.answerSource,
        links: [
          { label: 'Batch Results Lookup', href: '/batch-results' },
          { label: 'Lab Test Certificates', href: '/lab-test' },
        ],
      }
    }

    case 'q-0012': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Yes. Unopened ${name} items in their original sealed packaging with the safety induction seal intact can be returned within 30 days of receipt for a full refund. Email ${facts.brand.contact.email} with your order reference for return authorisation.`,
        answerSource: qDef.answerSource,
        links: [{ label: '30-Day Return Policy', href: '/shipping' }],
      }
    }

    case 'q-0013': {
      if (!dosage && !admin) return null
      const parts = []
      if (admin) parts.push(`administration: ${admin}`)
      if (dosage) parts.push(`listed specification: ${dosage}`)
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Catalog reference details for ${name} list ${parts.join('; ')}. This summary is strictly informational and is not medical advice—always consult a qualified healthcare professional before starting any regimen.`,
        answerSource: qDef.answerSource,
      }
    }

    case 'q-0014': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `Yes. Beyond the UK, ${facts.brand.name} ships ${name} across Europe via DPD Europe Tracked Road (£25.00, 4–6 business days) and DPD Europe Air Express (£45.00, 2–3 business days), plus worldwide via International Tracked Courier (£35.00) or DHL Express (£60.00).`,
        answerSource: qDef.answerSource,
        links: [{ label: 'International Shipping Rates', href: '/shipping' }],
      }
    }

    case 'q-0015': {
      return {
        id: qDef.id,
        type: qDef.type,
        question,
        answer: `${name} orders can be paid via Cryptocurrency (BTC, USDT, or USDC with an automatic 5% checkout discount) or Bank Transfer (place your order and message our support team on WhatsApp for bank transfer details).`,
        answerSource: qDef.answerSource,
        links: [{ label: 'Contact Support', href: '/contact' }],
      }
    }

    default:
      return null
  }
}

function buildCategoryFaqEntries(category, catProducts, readyQuestions, facts) {
  const prices = catProducts.map((p) => p.pricePence).filter((n) => n > 0)
  const minPrice = prices.length ? formatGbp(Math.min(...prices)) : '£0.00'
  const maxPrice = prices.length ? formatGbp(Math.max(...prices)) : '£0.00'
  const sampleNames = catProducts
    .slice(0, 4)
    .map((p) => p.name)
    .join(', ')
  const seed = hashInt(category.slug)

  const pool = readyQuestions.filter((q) => q.appliesTo.includes('category'))
  const out = []

  for (const qDef of pool) {
    const question = qDef.question
      .replaceAll('{category}', category.name)
      .replaceAll('{brand}', facts.brand.name)

    let answer = ''
    let links = []

    switch (qDef.id) {
      case 'q-0016':
        answer = `Compare the ${catProducts.length} UK-stocked ${category.name} formulations in this collection by reviewing each product's listed active ingredients, pack specifications, and independent batch certificates. Always consult a qualified healthcare professional before selecting any compound.`
        links = [{ label: 'Lab Test Certificates', href: '/lab-test' }]
        break
      case 'q-0017':
        answer = `Authentic ${facts.brand.brandLine} ${category.name} are available directly from ${facts.brand.domain} (${facts.brand.legalName}, London). Every batch is backed by independent UKAS ISO 17025 lab testing and ships tracked across the UK, EU, and worldwide.`
        links = [{ label: 'Batch Results Lookup', href: '/batch-results' }]
        break
      case 'q-0018':
        answer = `${category.name} retail prices range from ${minPrice} to ${maxPrice} per unit across ${catProducts.length} stocked ${catProducts.length === 1 ? 'item' : 'items'}. Automatic wholesale tiers apply without a trade account: 5% off at 10+ units, 10% off at 50+ units, and 15% off at 100+ units.`
        links = [{ label: 'Wholesale Bulk Builder', href: '/wholesale' }]
        break
      case 'q-0019':
        answer = `This ${category.name} category currently stocks ${catProducts.length} ${catProducts.length === 1 ? 'formulation' : 'formulations'}${sampleNames ? `, including ${sampleNames}${catProducts.length > 4 ? ', and more' : ''}` : ''}. Use the sort and search controls above to filter by price, name, or wholesale eligibility.`
        break
      case 'q-0020':
        answer = `${facts.brand.brandLine} ${category.name} undergo independent third-party UKAS ISO 17025 laboratory screening covering chemical purity, active potency against label claim, shelf-life stability, and microbiological safety.`
        links = [{ label: 'Inspect Lab Reports', href: '/lab-test' }]
        break
      case 'q-0021':
        answer = `UK ${category.name} orders placed before 2 pm dispatch the same working day via Royal Mail Tracked 48 (£15.00, 2–3 business days) or DPD Next Day Priority (£30.00). EU orders ship via DPD Europe (£25.00 road / £45.00 air), and worldwide orders via Tracked Courier (£35.00) or DHL Express (£60.00).`
        links = [{ label: 'Full Shipping & Returns Policy', href: '/shipping' }]
        break
      case 'q-0022':
        answer = `You can pay for ${category.name} orders using Cryptocurrency (BTC, USDT, or USDC for an automatic 5% checkout discount) or Bank Transfer (contact our support team on WhatsApp after placing your order for bank details).`
        break
      case 'q-0023':
        answer = `Yes. Public bulk pricing on ${facts.brand.domain} requires no trade account or approval—increase any ${category.name} product quantity to 10+, 50+, or 100+ units for instant 5%–15% discounts, or request a 500+ unit quote via our wholesale page.`
        links = [{ label: 'See Wholesale Pricing', href: '/wholesale' }]
        break
      default:
        continue
    }

    out.push({
      id: qDef.id,
      type: qDef.type,
      question,
      answer,
      answerSource: qDef.answerSource,
      ...(links.length ? { links } : {}),
    })
  }

  // Pick a unique 6-item subset per category (preserving top-priority how/where/what first)
  const core = out.slice(0, 4)
  const rotating = out.slice(4)
  const offset = rotating.length ? seed % rotating.length : 0
  const rotated = [...rotating.slice(offset), ...rotating.slice(0, offset)]
  return [...core, ...rotated.slice(0, 2)]
}

function buildStaticPageFaqs(pageType, readyQuestions, facts) {
  const pool = readyQuestions.filter((q) => q.appliesTo.includes(pageType))
  const out = []

  for (const qDef of pool) {
    const question = qDef.question.replaceAll('{brand}', facts.brand.name)
    let answer = ''
    let links = []

    switch (qDef.id) {
      case 'q-0024':
        answer = `Browse all ${facts.catalog.totalProducts} ${facts.brand.brandLine} products across ${facts.catalog.totalCategories} categories using the Category and Sort by dropdowns, keyword search, and Wholesale / Bulk toggle. Adjust quantities directly on any card to see live tier discounts.`
        links = [{ label: 'Open Bulk Order Builder', href: '/wholesale' }]
        break
      case 'q-0025':
        answer = `${facts.brand.legalName} operates from London (${facts.brand.location}) and delivers across the United Kingdom, European Union, and worldwide. UK orders ship via Royal Mail Tracked 48 (£15.00) or DPD Next Day (£30.00), EU via DPD Europe (£25.00/£45.00), and worldwide via Tracked Courier (£35.00) or DHL Express (£60.00).`
        links = [{ label: 'Shipping & Returns', href: '/shipping' }]
        break
      case 'q-0026':
        answer = `Wholesale tier discounts apply automatically across the shop with no trade login required: save 5% at 10–49 units, 10% at 50–99 units, and 15% at 100+ units. Orders of 500+ units or pallet loads can request a bespoke quote on the wholesale page.`
        links = [{ label: 'Wholesale Pricing', href: '/wholesale' }]
        break
      case 'q-0027':
        answer = `We accept Cryptocurrency (BTC, USDT, and USDC)—which applies an automatic 5% discount at checkout—and Bank Transfer (contact our team via WhatsApp after placing your order for payment details).`
        break
      case 'q-0028':
        answer = `Every production batch is independently screened under UKAS ISO 17025 standards for purity, potency, stability, and microbial safety. Review certificates on our Lab Test Results page or enter your 6-character batch code on the Batch Results lookup page.`
        links = [
          { label: 'Lab Test Results', href: '/lab-test' },
          { label: 'Batch Results Lookup', href: '/batch-results' },
        ]
        break
      case 'q-0029':
        answer = `Unopened items in their original sealed packaging with the safety induction seal intact can be returned within 30 days of receipt for a full refund. Email ${facts.brand.contact.email} with your order reference to request return authorisation.`
        links = [{ label: 'Full Return Policy', href: '/shipping' }]
        break
      case 'q-0030':
        answer = `${facts.brand.name} combines UK-stocked ${facts.brand.brandLine} formulations across ${facts.catalog.totalCategories} categories with public UKAS ISO 17025 third-party lab certificates, transparent retail and automatic bulk pricing up to 15% off, and tracked UK, EU, and worldwide couriers.`
        links = [{ label: 'Explore the Shop', href: '/shop' }]
        break
      case 'q-0031':
        answer = `${facts.brand.domain} is operated by ${facts.brand.legalName}, registered at ${facts.brand.location}. You can reach our support team at ${facts.brand.contact.email} or via WhatsApp on ${facts.brand.contact.phone}.`
        links = [{ label: 'Contact Support', href: '/contact' }]
        break
      case 'q-0032':
        answer = `Every batch is tested by independent UKAS ISO 17025 laboratories across four protocols: chemical purity, active potency against label claim, stability over shelf life, and microbiological safety. Reports are published on /lab-test and searchable by batch code on /batch-results.`
        links = [{ label: 'View Lab Test Results', href: '/lab-test' }]
        break
      case 'q-0033':
        answer = `Contact ${facts.brand.name} support via our online contact form, by email at ${facts.brand.contact.email}, or directly on WhatsApp (${facts.brand.contact.phone}). Our UK support team responds within 24 business hours.`
        links = [{ label: 'Contact Page', href: '/contact' }]
        break
      case 'q-0034':
        answer = `UK shipping is £15.00 via Royal Mail Tracked 48 (2–3 business days) or £30.00 via DPD Next Day Priority. European delivery is £25.00 via DPD Europe Road (4–6 business days) or £45.00 via DPD Air Express (2–3 business days). Worldwide delivery is £35.00 (International Tracked) or £60.00 (DHL Express).`
        break
      case 'q-0035':
        answer = `In-stock UK orders placed before 2:00 pm UK time are dispatched the same working day for Royal Mail Tracked 48 and DPD Next Day Priority delivery.`
        break
      case 'q-0036':
        answer = `Outside the UK, ${facts.brand.name} delivers across the European Union and Europe (DPD Europe Road & Air with customs clearance documentation included) and worldwide (International Tracked Courier and DHL Express Worldwide Priority; local import duties or taxes may apply).`
        break
      case 'q-0037':
        answer = `To return an unopened item with its safety induction seal intact within 30 days of receipt, email ${facts.brand.contact.email} with your order reference to receive return authorisation and a prepaid return label for a full refund.`
        break
      case 'q-0038':
        answer = `UK parcels ship with Royal Mail Tracked 48 and DPD Next Day Priority. European orders ship via DPD Europe Tracked Road and DPD Europe Air Express, while worldwide orders use International Tracked Courier and DHL Express.`
        break
      case 'q-0039':
        answer = `Our UK support team responds to email (${facts.brand.contact.email}) and contact form submissions within 24 business hours, and you can also message us directly on WhatsApp (${facts.brand.contact.phone}) for fast order or bank transfer assistance.`
        break
      case 'q-0040':
        answer = `Yes. After placing your order on ${facts.brand.domain}, message our support team on WhatsApp (${facts.brand.contact.phone}) with your order reference to receive Bank Transfer payment details, or ask product questions directly from any product page.`
        break
      case 'q-0041':
        answer = `For bulk orders of 500+ units or pallet loads, visit our Wholesale page and submit the wholesale inquiry form with your target SKUs and quantities, or message our team via WhatsApp for bespoke dispatch scheduling.`
        links = [{ label: 'Wholesale Inquiry Form', href: '/wholesale#wholesale-inquiry' }]
        break
      case 'q-0042':
        answer = `Yes. ${facts.brand.name} publishes independent UKAS ISO 17025 lab test certificates for its batches. Locate the 6-character batch code printed beside the expiry date (for example PQ-2401) and enter it on our Batch Results page to inspect the Certificate of Analysis.`
        links = [{ label: 'Check Batch Results', href: '/batch-results' }]
        break
      default:
        continue
    }

    out.push({
      id: qDef.id,
      type: qDef.type,
      question,
      answer,
      answerSource: qDef.answerSource,
      ...(links.length ? { links } : {}),
    })
  }

  // Keep within clean per-page limits
  return out.slice(0, 6)
}

function selectProductFaqs(product, readyProductQuestions, facts) {
  const seed = hashInt(product.slug)
  const candidates = []

  for (const qDef of readyProductQuestions) {
    const built = buildProductFaqEntry(qDef, product, facts, seed + candidates.length)
    if (built) candidates.push({ ...built, priority: qDef.priority })
  }

  // Separate product-spec-specific items from general-with-product-context items
  const specIds = new Set(['q-0005', 'q-0006', 'q-0007', 'q-0013'])
  const specItems = candidates.filter((c) => specIds.has(c.id))
  const nonSpecItems = candidates.filter((c) => !specIds.has(c.id))

  // Always include price/bulk (q-0003) as a product-specific pricing answer, plus up to 2 spec items if available
  const selected = []
  const usedIds = new Set()

  const addItem = (item) => {
    if (!item || usedIds.has(item.id)) return
    usedIds.add(item.id)
    selected.push(item)
  }

  // Pick 1 primary buying question (rotate between q-0001 and q-0002)
  const primaryBuy = nonSpecItems.find((c) => c.id === (seed % 2 === 0 ? 'q-0001' : 'q-0002'))
  addItem(primaryBuy)

  // Always include exact product price & bulk tiers (q-0003)
  addItem(nonSpecItems.find((c) => c.id === 'q-0003'))

  // Include verified product spec Q&As when available (up to 2)
  for (const s of specItems.slice(0, 2)) {
    addItem(s)
  }

  // Rotate remaining non-spec questions deterministically so each product page has a unique mix of how/where/can/does/which
  const remaining = nonSpecItems.filter((c) => !usedIds.has(c.id))
  const rotOffset = remaining.length ? seed % remaining.length : 0
  const rotated = [...remaining.slice(rotOffset), ...remaining.slice(0, rotOffset)]

  for (const item of rotated) {
    if (selected.length >= 5) break
    addItem(item)
  }

  // Description Q&A: 2 concise product-specific question-led blocks (first 2 selected that don't duplicate)
  const descQa = [
    selected.find((s) => s.id === 'q-0005') || selected[0],
    selected.find((s) => s.id === 'q-0003') || selected[1],
  ]
    .filter(Boolean)
    .slice(0, 2)
    .map(({ id, type, question, answer, answerSource }) => ({
      id,
      type,
      question,
      answer,
      answerSource,
    }))

  const faqs = selected.map((item) => ({
    id: item.id,
    type: item.type,
    question: item.question,
    answer: item.answer,
    answerSource: item.answerSource,
    ...(item.links ? { links: item.links } : {}),
  }))
  return { faqs, descriptionQa: descQa }
}

function main() {
  const factsRaw = fs.readFileSync(FACTS_PATH, 'utf-8')
  const questionsRaw = fs.readFileSync(QUESTIONS_PATH, 'utf-8')
  const catalogRaw = fs.readFileSync(CATALOG_PATH, 'utf-8')

  const facts = JSON.parse(factsRaw)
  const questionsBank = JSON.parse(questionsRaw)
  const catalog = JSON.parse(catalogRaw)

  const inputHash = stableHash([factsRaw, questionsRaw, String(catalog.products.length)])

  if (!FORCE && !DRY_RUN && fs.existsSync(OUTPUT_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf-8'))
      if (existing.inputHash === inputHash) {
        console.log(`[questions:build] seo/question-plan.json is up to date (hash=${inputHash}).`)
        return
      }
    } catch {
      // Regenerate if unreadable
    }
  }

  const readyQuestions = questionsBank.questions.filter((q) => q.status === 'ready')
  const needsFactQuestions = questionsBank.questions.filter((q) => q.status === 'needs-fact')
  const readyProductQuestions = readyQuestions.filter((q) => q.appliesTo.includes('product'))

  const products = catalog.products.map((p) => {
    const categoryName = p.category_breadcrumb?.[0] || 'Injectable Steroids'
    return {
      slug: p.slug,
      path: `/product/${p.slug}`,
      name: cleanTitle(p.title),
      pricePence: Number(p.price_gbp || 0),
      categoryName,
      categorySlug: slugify(categoryName),
      specMap: normalizeSpecs(p.specs),
    }
  })

  const productsByCategory = new Map()
  for (const c of catalog.meta.categories) {
    productsByCategory.set(c.slug, [])
  }
  for (const p of products) {
    if (!productsByCategory.has(p.categorySlug)) productsByCategory.set(p.categorySlug, [])
    productsByCategory.get(p.categorySlug).push(p)
  }

  const pages = {}

  // 1. Static pages (excluding /wholesale and /lab-test which already have dedicated hand-written FAQs + FAQPage schema)
  const staticTargets = [
    { path: '/', type: 'home', heading: 'Frequently Asked Questions About Pharmaqo UK' },
    { path: '/shop', type: 'shop', heading: 'How to Shop, Save & Order on Pharmaqo UK' },
    { path: '/shipping', type: 'shipping', heading: 'Shipping, Delivery & Return Questions' },
    { path: '/about', type: 'about', heading: 'Questions About Pharmaqo Standards & Testing' },
    { path: '/contact', type: 'contact', heading: 'Support, Orders & WhatsApp Questions' },
  ]

  for (const target of staticTargets) {
    const faqs = buildStaticPageFaqs(target.type, readyQuestions, facts)
    pages[target.path] = {
      path: target.path,
      pageType: target.type,
      heading: target.heading,
      faqs,
    }
  }

  // 2. Category pages
  for (const c of catalog.meta.categories) {
    const catProducts = productsByCategory.get(c.slug) || []
    const faqs = buildCategoryFaqEntries(c, catProducts, readyQuestions, facts)
    pages[`/category/${c.slug}`] = {
      path: `/category/${c.slug}`,
      pageType: 'category',
      heading: `${c.name}: Frequently Asked Questions`,
      faqs,
    }
  }

  // 3. Product pages
  for (const p of products) {
    const { faqs, descriptionQa } = selectProductFaqs(p, readyProductQuestions, facts)
    pages[p.path] = {
      path: p.path,
      pageType: 'product',
      heading: `Questions & Answers About ${p.name}`,
      faqs,
      descriptionQa,
    }
  }

  const byTypeCounts = {}
  for (const q of questionsBank.questions) {
    byTypeCounts[q.type] = (byTypeCounts[q.type] || 0) + 1
  }

  const output = {
    generatedAt: new Date().toISOString(),
    inputHash,
    stats: {
      bankTotal: questionsBank.questions.length,
      bankReady: readyQuestions.length,
      bankNeedsFact: needsFactQuestions.length,
      bankByType: byTypeCounts,
      pagesCovered: Object.keys(pages).length,
      totalRenderedFaqs: Object.values(pages).reduce((sum, p) => sum + p.faqs.length, 0),
    },
    pages,
  }

  if (DRY_RUN) {
    console.log('[questions:build] --dry-run stats:', JSON.stringify(output.stats, null, 2))
    return
  }

  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf-8')
  console.log(
    `[questions:build] Generated seo/question-plan.json (hash=${inputHash}, pages=${output.stats.pagesCovered}, renderedFaqs=${output.stats.totalRenderedFaqs}, bankReady=${output.stats.bankReady}/${output.stats.bankTotal}).`,
  )
}

main()
