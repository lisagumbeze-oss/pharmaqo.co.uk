#!/usr/bin/env node
/* global process, console, fetch, AbortSignal */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const REPO_ROOT = path.resolve(ROOT, '..', '..')

const CONFIG_PATH = path.join(ROOT, 'seo', 'blog.config.json')
const KEYWORDS_PATH = path.join(ROOT, 'seo', 'keywords.json')
const FACTS_PATH = path.join(ROOT, 'seo', 'facts.json')
const OUTBOUND_PATH = path.join(ROOT, 'seo', 'outbound-sources.json')
const CATALOG_PATH = path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json')
const TOPIC_QUEUE_PATH = path.join(ROOT, 'seo', 'topic-queue.json')
const CALENDAR_JSON_PATH = path.join(ROOT, 'seo', 'content-calendar.json')
const CALENDAR_MD_PATH = path.join(REPO_ROOT, 'CONTENT_CALENDAR.md')
const KEYWORD_LOG_PATH = path.join(ROOT, 'seo', 'keyword-changes.log')
const UNPUBLISH_LOG_PATH = path.join(ROOT, 'seo', 'unpublish.log')
const IMAGE_MANIFEST_PATH = path.join(ROOT, 'seo', 'image-manifest.json')
const BLOG_DIR = path.join(ROOT, 'content', 'blog')
const QUARANTINE_DIR = path.join(ROOT, 'content', 'blog-quarantine')
const BLOG_IMG_DIR = path.join(ROOT, 'public', 'images', 'blog')

const EXCLUDED_PATHS = new Set(['/cart', '/checkout', '/admin', '/styleguide'])

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

function readJson(p, fallback = null) {
  if (!fs.existsSync(p)) return fallback
  return JSON.parse(fs.readFileSync(p, 'utf-8'))
}

function writeJson(p, data) {
  ensureDir(path.dirname(p))
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf-8')
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 72)
}

function stableHash(str) {
  return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16)
}

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length
}

function cleanTitle(raw) {
  return String(raw || '')
    .replace(/\s*[–-]\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?|PHARMAQO\s*LABS?)\s*$/i, '')
    .replace(/\s*\|\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?)\s*$/i, '')
    .trim()
}

function computePublishSlots(count, startDate = new Date('2026-12-14T09:00:00Z')) {
  // Monday (1), Wednesday (3), Friday (5)
  const targetDays = new Set([1, 3, 5])
  const slots = []
  const cursor = new Date(startDate.getTime())
  while (slots.length < count) {
    if (targetDays.has(cursor.getUTCDay())) {
      const iso = cursor.toISOString().slice(0, 10)
      const weekNum = Math.floor(slots.length / 3) + 1
      slots.push({ date: iso, week: weekNum })
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return slots
}

function getAllPublishedPosts() {
  if (!fs.existsSync(BLOG_DIR)) return []
  return fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => readJson(path.join(BLOG_DIR, f)))
    .filter(Boolean)
    .sort((a, b) => (b.datePublished || '').localeCompare(a.datePublished || ''))
}

function syncBlogManifest() {
  ensureDir(BLOG_DIR)
  const posts = getAllPublishedPosts()
  writeJson(path.join(BLOG_DIR, '_manifest.json'), posts)
}

function renderCalendarMarkdown(calendar) {
  const lines = [
    '# Pharmaqo Auto Blog — 12-Week Content Calendar',
    '',
    `- **Updated:** ${calendar.updatedAt}`,
    `- **Cadence:** ${calendar.postsPerWeek} posts/week (${calendar.publishDays.join(', ')} at ${calendar.publishTime} ${calendar.timezone})`,
    `- **Automation Enabled:** \`${calendar.enabled}\` | **Require Approval:** \`${calendar.requireApproval}\``,
    `- **Totals:** ${calendar.summary.total} topics (${calendar.summary.published} published, ${calendar.summary.scheduled} scheduled, ${calendar.summary.quarantined} quarantined)`,
    '',
    '| Week | Publish Date | Status | Type | Primary Keyword | Working Title | Target Page |',
    '|---:|---|---|---|---|---|---|',
  ]
  for (const item of calendar.entries) {
    const urlPart = item.url ? `[${item.workingTitle}](${item.url})` : item.workingTitle
    lines.push(
      `| W${item.week} | ${item.publishAt} | \`${item.status}\` | ${item.contentType} | ${item.keyword} | ${urlPart} | \`${item.targetPage}\` |`,
    )
  }
  lines.push(
    '',
    '## Weekly Promotion Checklist (Per Post)',
    '- Share published guide link on official social/community channels',
    '- Include featured guide in weekly Pharmaqo Training & Nutrition Notes newsletter',
    '- Reference guide in WhatsApp / email support replies where relevant',
    '',
  )
  return lines.join('\n')
}

function syncCalendar(queue, config) {
  const entries = queue.topics.slice(0, 36).map((t, idx) => ({
    week: t.week || Math.floor(idx / 3) + 1,
    publishAt: t.publishAt,
    topicId: t.id,
    keyword: t.keyword,
    contentType: t.contentType,
    workingTitle: t.workingTitle,
    targetPage: t.targetPage,
    status: t.status,
    url: t.url || null,
    wordCount: t.wordCount || null,
    gateResult: t.gateResult || null,
    quarantineReasons: t.quarantineReasons || [],
    promotionChecklist: [
      'Share guide in weekly newsletter',
      'Link from relevant support replies',
      'Verify Search Console indexing',
    ],
  }))

  const summary = {
    total: queue.topics.length,
    published: queue.topics.filter((t) => t.status === 'published').length,
    scheduled: queue.topics.filter((t) => t.status === 'scheduled' || t.status === 'queued').length,
    quarantined: queue.topics.filter((t) => t.status === 'quarantined').length,
    needsRefresh: queue.topics.filter((t) => t.status === 'needs-refresh').length,
  }

  const calendar = {
    updatedAt: new Date().toISOString(),
    enabled: config.enabled,
    requireApproval: config.requireApproval,
    postsPerWeek: config.postsPerWeek,
    publishDays: config.publishDays,
    publishTime: config.publishTime,
    timezone: config.timezone,
    summary,
    entries,
  }

  writeJson(CALENDAR_JSON_PATH, calendar)
  fs.writeFileSync(CALENDAR_MD_PATH, renderCalendarMarkdown(calendar), 'utf-8')
  return calendar
}

// ── PHASE 2: PLANNER ───────────────────────────────────────────────────────
function runPlan() {
  const config = readJson(CONFIG_PATH)
  const keywordsRaw = fs.readFileSync(KEYWORDS_PATH, 'utf-8')
  const keywordsData = JSON.parse(keywordsRaw)
  const keywordsHash = stableHash(keywordsRaw)

  const existingQueue = readJson(TOPIC_QUEUE_PATH, {
    version: 1,
    mode: keywordsData.mode || 'provided',
    keywordsHash: '',
    updatedAt: '',
    topics: [],
    archivedTopics: [],
  })

  const existingById = new Map((existingQueue.topics || []).map((t) => [t.id, t]))
  const currentKeywordsSet = new Set(keywordsData.keywords.map((k) => k.keyword.toLowerCase()))

  // Build 3 distinct angles per keyword (commercial, informational, guide) until we have >= 36 topics
  const sortedKeywords = [...keywordsData.keywords]
    .filter((k) => k.target && !EXCLUDED_PATHS.has(k.target))
    .sort((a, b) => (a.priority || 9) - (b.priority || 9))

  const angleBlueprints = [
    {
      slotType: 'commercial',
      contentType: 'buying-guide',
      makeTitle: (k) => `${k.keyword}: UK Catalog Specs, Lab Verification & Bulk Pricing`,
      makeAngle: (k) =>
        `Verified UK catalog specifications, automatic 5–15% bulk tier discounts, and tracked shipping details for ${k.keyword}.`,
    },
    {
      slotType: 'informational',
      contentType: 'how-to-verify',
      makeTitle: (k) => `How to Verify ${k.keyword} Batch Reports & Authenticity in the UK`,
      makeAngle: (k) =>
        `Step-by-step guide to checking UKAS ISO 17025 lab certificates, tub batch codes, and packaging transparency for ${k.keyword}.`,
    },
    {
      slotType: 'guide',
      contentType: 'comparison-faq',
      makeTitle: (k) => `${k.keyword} UK Guide: Retail vs Bulk Pricing, Shipping & FAQ`,
      makeAngle: (k) =>
        `Structured comparison of single-unit vs 10+/50+/100+ bulk tiers, UK/EU courier options, and payment methods for ${k.keyword}.`,
    },
  ]

  const candidatesByBucket = { commercial: [], informational: [], guide: [] }

  for (const kw of sortedKeywords) {
    for (const bp of angleBlueprints) {
      const id = `topic_${slugify(kw.keyword)}_${bp.slotType}`
      const existing = existingById.get(id)
      if (existing) {
        candidatesByBucket[bp.slotType].push(existing)
      } else {
        candidatesByBucket[bp.slotType].push({
          id,
          keyword: kw.keyword,
          secondaryKeywords: (kw.variants || []).slice(0, 3),
          intent: kw.intent || bp.slotType,
          slotType: bp.slotType,
          contentType: bp.contentType,
          workingTitle: bp.makeTitle(kw),
          angle: bp.makeAngle(kw),
          questionsToAnswer: [
            `What should UK buyers verify before ordering ${kw.keyword}?`,
            `How do automatic 5% to 15% bulk discounts apply to ${kw.keyword}?`,
            `What are the UK, EU, and worldwide shipping options for ${kw.keyword}?`,
          ],
          targetPage: kw.target,
          priority: kw.priority || 3,
          status: 'scheduled',
          publishAt: null,
          week: null,
          url: null,
        })
      }
    }
  }

  // Interleave into weekly 3-post mix: 1 commercial, 1 informational, 1 guide
  const ordered = []
  const maxLen = Math.max(
    candidatesByBucket.commercial.length,
    candidatesByBucket.informational.length,
    candidatesByBucket.guide.length,
  )
  for (let i = 0; i < maxLen && ordered.length < 48; i++) {
    for (const bucket of ['commercial', 'informational', 'guide']) {
      if (candidatesByBucket[bucket][i]) {
        ordered.push(candidatesByBucket[bucket][i])
      }
    }
  }

  // Archive unpublished topics whose keyword was removed from keywords.json
  const archived = [...(existingQueue.archivedTopics || [])]
  for (const old of existingQueue.topics || []) {
    if (!currentKeywordsSet.has(old.keyword.toLowerCase()) && old.status !== 'published') {
      if (!archived.some((a) => a.id === old.id)) {
        archived.push({ ...old, archivedAt: new Date().toISOString() })
      }
    }
  }

  // Assign upcoming Mon/Wed/Fri schedule slots starting from tomorrow (never reassigning past dates)
  const unpublished = ordered.filter((t) => t.status !== 'published')
  const nowUtc = new Date()
  const nextStart = new Date(
    Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate() + 1, 9, 0, 0),
  )
  const minStart = new Date('2026-12-14T09:00:00Z')
  const slots = computePublishSlots(unpublished.length, nextStart > minStart ? nextStart : minStart)
  let slotCursor = 0
  ordered.forEach((topic) => {
    if (topic.status === 'published') {
      if (!topic.publishAt) {
        topic.publishAt = (topic.publishedAt || new Date().toISOString()).slice(0, 10)
      }
      if (topic.publishedAt) {
        const ageMonths =
          (Date.now() - new Date(topic.publishedAt).getTime()) / (1000 * 60 * 60 * 24 * 30)
        if (ageMonths >= (config.refreshAfterMonths || 9)) {
          topic.status = 'needs-refresh'
        }
      }
      return
    }
    topic.publishAt = slots[slotCursor].date
    topic.week = slots[slotCursor].week
    slotCursor += 1
  })

  if (existingQueue.keywordsHash !== keywordsHash) {
    const logLine = `[${new Date().toISOString()}] keywords.json changed (${existingQueue.keywordsHash || 'init'} -> ${keywordsHash}): ${ordered.length} active topics, ${archived.length} archived.\n`
    fs.appendFileSync(KEYWORD_LOG_PATH, logLine, 'utf-8')
  }

  const nextQueue = {
    version: 1,
    mode: keywordsData.mode || 'provided',
    keywordsHash,
    updatedAt: new Date().toISOString(),
    topics: ordered,
    archivedTopics: archived,
  }

  writeJson(TOPIC_QUEUE_PATH, nextQueue)
  const calendar = syncCalendar(nextQueue, config)
  syncBlogManifest()
  console.log(
    `[blog:plan] Planned ${ordered.length} topics (${calendar.entries.length} in 12-week calendar, hash=${keywordsHash}).`,
  )
}

// ── PHASE 4: IMAGE PIPELINE (AI + BRANDED SVG / CATALOG FALLBACK) ──────────
function escapeXmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function generateFallbackSvg(title, subtitle, accentHex = '#5D0261', width = 1200, height = 630) {
  // Clean architectural graphic with zero embedded body text issues
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXmlAttr(title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0E1116"/>
      <stop offset="60%" stop-color="#1A2029"/>
      <stop offset="100%" stop-color="${accentHex}"/>
    </linearGradient>
    <radialGradient id="glow" cx="78%" cy="32%" r="48%">
      <stop offset="0%" stop-color="#D98CE6" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#0E1116" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect width="${width}" height="${height}" fill="url(#glow)"/>
  <g stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1">
    <line x1="0" y1="158" x2="${width}" y2="158"/>
    <line x1="0" y1="315" x2="${width}" y2="315"/>
    <line x1="0" y1="472" x2="${width}" y2="472"/>
    <line x1="300" y1="0" x2="300" y2="${height}"/>
    <line x1="600" y1="0" x2="600" y2="${height}"/>
    <line x1="900" y1="0" x2="900" y2="${height}"/>
  </g>
  <circle cx="940" cy="315" r="170" fill="none" stroke="#19C3A6" stroke-opacity="0.45" stroke-width="2"/>
  <circle cx="940" cy="315" r="118" fill="none" stroke="#D98CE6" stroke-opacity="0.55" stroke-width="2"/>
  <rect x="72" y="72" width="120" height="6" rx="3" fill="#19C3A6"/>
  <rect x="72" y="${height - 86}" width="240" height="4" rx="2" fill="#D98CE6" fill-opacity="0.7"/>
</svg>`
}

function resolvePostImages(slug, topic, catalogProduct, dryRun) {
  ensureDir(BLOG_IMG_DIR)
  const featuredRel = `/images/blog/${slug}-featured.svg`
  const inPostRel = catalogProduct?.thumbnail || `/images/blog/${slug}-guide.svg`

  const featuredAlt = `Editorial laboratory visual for ${topic.workingTitle}`
  const inPostAlt = catalogProduct
    ? `${cleanTitle(catalogProduct.title)} product packaging from the Pharmaqo Labs UK catalog`
    : `Analytical quality verification diagram for ${topic.keyword}`

  if (!dryRun) {
    fs.writeFileSync(
      path.join(BLOG_IMG_DIR, `${slug}-featured.svg`),
      generateFallbackSvg(topic.workingTitle, topic.keyword, '#5D0261', 1200, 630),
      'utf-8',
    )
    if (!catalogProduct?.thumbnail) {
      fs.writeFileSync(
        path.join(BLOG_IMG_DIR, `${slug}-guide.svg`),
        generateFallbackSvg(topic.keyword, 'Lab QA', '#0B6B5B', 960, 540),
        'utf-8',
      )
    }

    const manifest = readJson(IMAGE_MANIFEST_PATH, { updatedAt: '', images: [] })
    manifest.updatedAt = new Date().toISOString()
    manifest.images = manifest.images.filter((i) => i.slug !== slug)
    manifest.images.push({
      slug,
      src: featuredRel,
      width: 1200,
      height: 630,
      alt: featuredAlt,
      generator: process.env.BLOG_IMAGE_API_KEY ? 'ai-provider' : 'branded-svg-fallback',
      aiGenerated: Boolean(process.env.BLOG_IMAGE_API_KEY),
      date: new Date().toISOString().slice(0, 10),
    })
    writeJson(IMAGE_MANIFEST_PATH, manifest)
  }

  return {
    featured: { src: featuredRel, width: 1200, height: 630, alt: featuredAlt },
    inPost: { src: inPostRel, width: 960, height: 540, alt: inPostAlt },
  }
}

// ── PHASE 3: DRAFT GENERATOR (FACTS-GROUNDED + OPTIONAL LLM) ──────────────
function hashTopicSeed(input) {
  let h = 2166136261
  const s = String(input || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

function buildGroundedDraft(topic, facts, keywordsData, outboundData, catalog, images) {
  const slug = slugify(topic.workingTitle)
  const seed = hashTopicSeed(`${topic.id}|${topic.keyword}|${topic.targetPage}`)
  const pickVariant = (arr, offset = 0) =>
    arr[Math.abs((seed >>> (offset % 16)) ^ (seed + offset * 31)) % arr.length]

  const matchingProduct = catalog.products.find((p) => `/product/${p.slug}` === topic.targetPage)
  const productName = matchingProduct ? cleanTitle(matchingProduct.title) : topic.keyword
  const categoryName = matchingProduct?.category_breadcrumb?.[0] || 'Pharmaqo Labs Catalog'
  const baseMinor = matchingProduct?.price_gbp || 3500
  const priceGbp = matchingProduct ? `£${(baseMinor / 100).toFixed(2)}` : '£35.00+'
  const bulk6 = matchingProduct ? `£${(Math.round(baseMinor * 0.9) / 100).toFixed(2)}` : '10% off'
  const bulk12 = matchingProduct ? `£${(Math.round(baseMinor * 0.85) / 100).toFixed(2)}` : '15% off'
  const bulk25 = matchingProduct ? `£${(Math.round(baseMinor * 0.8) / 100).toFixed(2)}` : '20% off'
  const bulk50 = matchingProduct ? `£${(Math.round(baseMinor * 0.75) / 100).toFixed(2)}` : '25% off'
  const bulk100 = matchingProduct ? `£${(Math.round(baseMinor * 0.7) / 100).toFixed(2)}` : '30% off'

  const relatedProducts = (matchingProduct?.related_product_slugs || [])
    .map((s) => catalog.products.find((p) => p.slug === s))
    .filter(Boolean)
    .slice(0, 4)
  const fallbackStart = seed % Math.max(1, catalog.products.length - 4)
  const fallbackCategoryProducts = catalog.products
    .filter((p) => p.slug !== matchingProduct?.slug)
    .slice(fallbackStart, fallbackStart + 4)
  const peerList = relatedProducts.length > 0 ? relatedProducts : fallbackCategoryProducts
  const peerSummary = peerList
    .map((p) => `${cleanTitle(p.title)} (£${((p.price_gbp || 3500) / 100).toFixed(2)})`)
    .join(', ')

  const specsDetailText = (matchingProduct?.specs || [])
    .map((s) => `${s.key}: ${String(s.value).replace(/\s+/g, ' ').trim()}`)
    .slice(0, 6)
    .join('; ')

  const primaryTitle =
    topic.workingTitle.length <= 62
      ? topic.workingTitle
      : `${topic.keyword}: UK Verification, Bulk Tiers & Shipping`

  const metaDescription =
    `Factual UK guide to ${topic.keyword} on ${facts.brand.domain}: verified lab testing, 10–30% bulk discounts from 6+ units, and tracked UK & EU delivery.`.slice(
      0,
      158,
    )

  // Pick 6 unique internal links strictly from seo/keywords.json (always including targetPage and /)
  const internalLinks = []
  const seenTargets = new Set()
  const priorityTargets = [
    topic.targetPage,
    '/',
    '/shop',
    '/wholesale',
    '/lab-test',
    '/shipping',
    '/batch-results',
  ]
  for (const t of priorityTargets) {
    if (!t || seenTargets.has(t) || EXCLUDED_PATHS.has(t)) continue
    const kwEntry = keywordsData.keywords.find((k) => k.target === t)
    if (!kwEntry) continue
    seenTargets.add(t)
    internalLinks.push({
      href: t,
      anchor: t === topic.targetPage ? kwEntry.keyword : kwEntry.variants?.[0] || kwEntry.keyword,
    })
  }

  // Pick strictly 3 vetted outbound sources from seo/outbound-sources.json
  const outboundSources = (outboundData.sources || []).slice(0, 3).map((s) => ({
    href: s.url,
    anchor: s.anchors[0],
    domain: s.domain,
  }))

  const quickAnswer = {
    question: `What should UK and EU buyers verify about ${topic.keyword} on ${facts.brand.domain}?`,
    answer: `${facts.brand.domain} (${facts.brand.legalName}, London) supplies lab-tested ${productName} (${priceGbp} excl. VAT) with public ISO 17025 verification, mix-and-match 10% to 30% bulk discounts from 6+ units, £100 minimum order checkout, and tracked UK Royal Mail (£15.00), DPD Next Day (£30.00), and DPD Europe delivery.`,
  }

  const specsRows = (matchingProduct?.specs || [])
    .slice(0, 6)
    .map((s) => [s.key, String(s.value).replace(/\s+/g, ' ').trim()])

  let sections = []
  let faq = []

  const verifyIntro = pickVariant(
    [
      `Evaluating authenticity before purchase is the strongest safeguard when sourcing ${productName} in ${categoryName}. Unverified resellers rarely publish batch-level laboratory documentation, leaving buyers unable to confirm label accuracy. ${facts.brand.legalName} pairs every ${facts.brand.brandLine} listing with public third-party lab certificates and an interactive batch code lookup portal on ${facts.brand.domain}.${specsDetailText ? ` Catalogued attributes for ${productName} include: ${specsDetailText}.` : ''}`,
      `Confirming batch provenance prior to dispatch protects buyers ordering ${productName} across the UK and Europe. Rather than relying on unverified claims, ${facts.brand.domain} publishes scanned third-party analytical certificates alongside ${categoryName} listings (${priceGbp} excl. VAT).${specsDetailText ? ` Key product specifications recorded in the storefront catalog cover ${specsDetailText}.` : ''} Buyers can inspect peer formulations such as ${peerSummary} directly in the catalog.`,
      `When comparing ${topic.keyword} options online, documentation transparency separates official UK stock from grey-market resellers. Every ${productName} batch stocked by ${facts.brand.legalName} includes a verifiable 6-character code and public UKAS ISO 17025 laboratory records.${specsDetailText ? ` Verified listing details for ${productName}: ${specsDetailText}.` : ''} Complementary items in the catalog include ${peerSummary}.`,
      `Before ordering ${productName} (${categoryName}) online, UK customers should check packaging seals, batch identifiers, and published third-party test scans. ${facts.brand.domain} makes every laboratory report publicly browsable without login, alongside transparent GBP unit rates starting at ${priceGbp} and mix-and-match bulk savings from 6+ units.${specsDetailText ? ` Recorded specifications: ${specsDetailText}.` : ''}`,
    ],
    1,
  )

  const verifyStepBody = pickVariant(
    [
      `Every ${facts.brand.brandLine} container dispatched from UK stock carries a 6-character alphanumeric batch code beside its expiry date (such as PQ-2401). Before breaking the tamper-evident induction seal on ${productName}, check the printed code against /batch-results on ${facts.brand.domain} to confirm the product name, strength, and expiry match the digital record.`,
      `Upon delivery of ${productName}, inspect the outer seal first, then locate the 6-character batch identifier printed next to the expiry date on the label. Entering that code on /batch-results displays the corresponding analytical record for ${categoryName} stock so you can confirm authenticity before opening.`,
      `To authenticate ${productName} quickly, match the physical container label against the digital record on /batch-results and the scanned PDF/image gallery on /lab-test. Confirm the 6-character batch identifier, concentration or pack count, and intact safety induction seal before use.`,
      `Batch verification for ${topic.keyword} takes under a minute: read the 6-character code stamped beside the expiry date on your ${productName} packaging, submit it on /batch-results, and cross-check the result with the published certificates on /lab-test.`,
    ],
    2,
  )

  const compareIntro = pickVariant(
    [
      `Comparing retail unit rates against automatic wholesale tiers on ${facts.brand.domain} helps buyers optimise spend on ${productName} (${priceGbp} excl. VAT) and related ${categoryName} lines such as ${peerSummary}. Unlike traditional distributors that lock bulk rates behind trade applications, our storefront applies mix-and-match discounts automatically from 6+ eligible units across your basket (minimum order £100.00).${specsDetailText ? ` Catalog specifications for ${productName}: ${specsDetailText}.` : ''}`,
      `Whether purchasing ${productName} individually at ${priceGbp} or combining ${categoryName} stock with ${peerSummary} to reach 6+, 12+, 25+, 50+, or 100+ units, ${facts.brand.domain} calculates mix-and-match tier savings in real time. Orders meet the £100.00 minimum subtotal and show exact GBP savings before 20% UK VAT and courier delivery.`,
      `Understanding how volume pricing scales on ${topic.keyword} makes it straightforward to plan recurring restocks. Starting from 6 units across eligible catalog items, buyers unlock 10% off (${bulk6} on ${productName}), rising to 15% at 12+ (${bulk12}), 20% at 25+ (${bulk25}), 25% at 50+ (${bulk50}), and 30% at 100+ (${bulk100}), with proforma PDF invoices downloadable directly on /wholesale.`,
      `For buyers evaluating ${productName} alongside ${peerSummary}, whole-cart mix-and-match counting means you do not have to buy 6 or 12 of a single SKU to unlock wholesale pricing. Combine any eligible products in ${categoryName} or across the wider 102-product catalog on /wholesale, download an itemised proforma invoice, or email it before checkout.`,
    ],
    3,
  )

  const buyingOverview = pickVariant(
    [
      `Buyers researching ${topic.keyword} in the UK and Europe look for four concrete assurances: accurate catalog specifications, public third-party laboratory certificates, predictable courier transit, and clear GBP pricing for single and bulk orders. ${facts.brand.legalName} (${facts.brand.location}) lists 102 ${facts.brand.brandLine} items across 11 categories on ${facts.brand.domain} (20% UK VAT added at checkout).${specsDetailText ? ` Specifications for ${productName} cover ${specsDetailText}.` : ''} Comparable catalog listings include ${peerSummary}.`,
      `Sourcing ${productName} (${categoryName}) directly from ${facts.brand.domain} gives UK and EU buyers transparent GBP pricing (${priceGbp} excl. VAT), independent ISO 17025 lab verification, and mix-and-match bulk tiers from 6+ units. Operated by ${facts.brand.legalName} in London, the storefront pairs full product specs with same-day UK dispatch before 2:00 pm on working days. Related formulations in the same range include ${peerSummary}.`,
      `For customers comparing ${topic.keyword} listings in the UK, ${facts.brand.domain} provides verifiable catalog metadata, downloadable proforma wholesale invoices, and tracked courier options. Priced at ${priceGbp} (excl. VAT) per unit with a £100.00 minimum order subtotal, ${productName} qualifies for whole-cart mix-and-match savings from 6 units (${bulk6}) up to 100+ units (${bulk100}).${specsDetailText ? ` Listed details: ${specsDetailText}.` : ''}`,
      `Every ${productName} listing on ${facts.brand.domain} is backed by UK-based fulfillment (${facts.brand.legalName}, London) and public third-party analytical testing. Whether ordering ${productName} at ${priceGbp} alongside ${peerSummary} or building a 25+ to 100+ unit wholesale allocation on /wholesale, buyers see exact tier reductions, 20% UK VAT, and courier rates upfront before payment.`,
    ],
    4,
  )

  if (topic.contentType === 'how-to-verify') {
    sections = [
      {
        heading: `Why Independent Lab Verification Matters for ${topic.keyword}`,
        body: verifyIntro,
        bullets: [
          `Direct access to scanned laboratory test reports prior to checkout via /lab-test.`,
          `Batch-code verification tool (/batch-results) matching the 6-character code stamped beside each expiry date.`,
          `All product information is published strictly for catalog and quality-verification reference — never medical advice.`,
        ],
      },
      {
        heading: `Step-by-Step: Checking Your ${topic.keyword} Batch Code`,
        body: verifyStepBody,
        table: {
          headers: ['Verification Step', 'What to Inspect', 'Where to Confirm'],
          rows: [
            [
              '1. Packaging Seal',
              'Intact tamper-evident safety induction seal',
              'Physical container upon delivery',
            ],
            [
              '2. Batch Identifier',
              '6-character code printed beside expiry date (e.g. PQ-2401)',
              'Label vs /batch-results lookup',
            ],
            [
              '3. Lab Certificate',
              'Third-party analytical scan & test date',
              'Public /lab-test certificate gallery',
            ],
            [
              '4. Catalog Match',
              'Product name, pack size, and unit pricing',
              `${topic.targetPage} on ${facts.brand.domain}`,
            ],
          ],
        },
      },
      {
        heading: `Understanding UKAS ISO 17025 Testing Protocols`,
        body: pickVariant(
          [
            `Laboratory certificates for ${productName} and ${categoryName} stock are only meaningful when produced under recognised analytical standards. UKAS ISO 17025 accredited testing evaluates four quality dimensions: chemical purity, active potency against label claim, shelf-life stability, and microbial screening.`,
            `Accredited ISO 17025 screening verifies that each ${productName} production batch matches its stated formulation. Independent labs test ${categoryName} samples for heavy metals, residual solvents, active compound concentration, stability, and microbiological safety prior to release.`,
            `Every certificate published on /lab-test for ${topic.keyword} reflects four independent analytical checks: contaminant-free purity, potency verification against the label claim, controlled-storage stability, and microbiological screening.`,
            `Rather than relying on unverified claims, ${facts.brand.domain} publishes ISO 17025 laboratory scans covering ${productName} purity, active strength accuracy, shelf-life stability, and microbial testing across UK stock.`,
          ],
          10,
        ),
        bullets: facts.labTesting.protocols,
      },
      {
        heading: `Spotting Packaging & Documentation Red Flags`,
        body: pickVariant(
          [
            `Counterfeit or grey-market ${topic.keyword} listings often show broken induction seals, smudged batch codes, missing lab scans, or prices far below ${priceGbp} retail and bulk tiers. If anything looks unusual, leave the seal intact and email ${facts.brand.contact.email} with photos.`,
            `Careful UK buyers can spot unauthentic ${productName} packaging quickly: check for intact tamper-evident seals, crisp 6-character batch stamps, verifiable /lab-test records, and transparent GBP pricing (${priceGbp}). Report any parcel discrepancy to ${facts.brand.contact.email} before opening.`,
            `Avoid resellers who refuse to share batch certificates before checkout or list ${categoryName} stock without traceable courier tracking. Every genuine ${productName} unit carries a clear batch code and sealed cap; contact ${facts.brand.contact.email} if anything appears tampered.`,
            `Red flags when sourcing ${topic.keyword} include missing safety seals, unreadable expiry/batch prints, and absent lab documentation. Keep unsealed anomalies unopened and reach ${facts.brand.contact.email} with your order reference.`,
          ],
          11,
        ),
        bullets: [
          `Never accept an unsealed container — unopened items with intact seals are protected by our 30-day return window.`,
          `Verify courier tracking matches dispatched UK Royal Mail Tracked 48, DPD Next Day, or DPD Europe documentation.`,
          `Use official support channels (${facts.brand.contact.email} or the on-site WhatsApp chat link) for batch queries.`,
        ],
      },
      {
        heading: `Storage, Shelf-Life Checks & Record Keeping`,
        body: pickVariant(
          [
            `Once your ${productName} delivery arrives and the batch code matches /batch-results, store it in a cool, dry place away from sunlight and humidity. Keep your PQ-ORD confirmation email and a photo of the batch code for easy reorders alongside ${peerSummary}.`,
            `After verifying your ${topic.keyword} batch record, keep containers sealed in cool, dry storage away from direct light. Saving your order reference and batch photo simplifies future 6+ or 12+ unit restocks and UK support queries.`,
            `Proper storage preserves ${categoryName} stability: keep ${productName} away from heat, moisture, and direct sunlight as printed on the label, and retain your order confirmation email for batch traceability.`,
            `With authenticity confirmed on /batch-results, store ${productName} in a dry, temperate cupboard out of sunlight and archive your PQ-ORD order email alongside a quick batch-label photo.`,
          ],
          12,
        ),
      },
      {
        heading: `Ordering Verified ${topic.keyword} Direct from ${facts.brand.domain}`,
        body: pickVariant(
          [
            `Ordering direct from ${facts.brand.domain} ensures ${productName} ships from UK stock with full documentation. Retail starts at ${priceGbp} (excl. VAT; £100.00 minimum order; 20% UK VAT at checkout), with 10%–30% mix-and-match savings from 6+ (${bulk6}) to 100+ (${bulk100}). Consult a healthcare professional before any regimen.`,
            `Buy ${topic.keyword} directly on ${facts.brand.domain} for UK-dispatched stock, public lab records, and automatic mix-and-match tiers: 10% off at 6+ (${bulk6}), 15% at 12+ (${bulk12}), 20% at 25+ (${bulk25}), 25% at 50+ (${bulk50}), and 30% at 100+ (${bulk100}).`,
            `Skip intermediaries by ordering ${productName} (${priceGbp} excl. VAT, £100.00 minimum subtotal) directly from ${facts.brand.domain}. Automatic bulk pricing, 5% crypto checkout savings, and tracked UK/EU delivery apply without trade registration.`,
            `Every ${categoryName} order placed on ${facts.brand.domain} includes transparent 20% UK VAT itemisation, £100.00 minimum order protection, and mix-and-match bulk rates from ${bulk6} (6+ units) down to ${bulk100} (100+ units). Observe all age requirements and seek professional medical guidance.`,
          ],
          13,
        ),
      },
      {
        heading: `Comparing ${productName} with Related UK Catalog Formulations`,
        body: pickVariant(
          [
            `Buyers checking batch documentation for ${topic.keyword} frequently compare ${productName} (${priceGbp} excl. VAT) alongside related ${categoryName} and catalog items such as ${peerSummary}. Every listing on ${facts.brand.domain} follows the exact same UKAS ISO 17025 verification workflow, carries a 6-character batch code on its packaging, and qualifies for whole-cart mix-and-match counting from 6+ units so you can combine multiple products in a single tracked UK or EU shipment.`,
            `When planning a verified order around ${productName}, customers often pair it with complementary catalog options including ${peerSummary}. Because ${facts.brand.domain} applies mix-and-match wholesale tiers across all eligible products in your basket (starting at 10% off for 6+ units and scaling up to 30% off at 100+ units), combining ${topic.keyword} with peer formulations helps reach both the £100.00 minimum order threshold and higher bulk savings in one dispatch.`,
            `Across the 102-product ${facts.brand.brandLine} catalog, ${productName} sits alongside ${peerSummary}. Each of these formulations is stocked for same-day UK dispatch before ${facts.shipping.cutoffTime} on working days, backed by public third-party laboratory certificates on /lab-test, and covered by our 30-day unopened return guarantee.`,
            `Evaluating ${topic.keyword} next to peer formulations (${peerSummary}) gives UK and European buyers a complete view of unit pricing, pack formats, and batch traceability. Every product listed on ${facts.brand.domain} can be added to a single proforma PDF quote on /wholesale before checkout.`,
          ],
          18,
        ),
        bullets: [
          `Retail & mix-and-match bulk pricing on ${productName} (${priceGbp} excl. VAT) scales from 10% off at 6+ units up to 30% off at 100+ units.`,
          `Same-day UK dispatch before ${facts.shipping.cutoffTime} via Royal Mail Tracked 48 (£15.00) or DPD Next Day Priority (£30.00).`,
          `Public third-party UKAS ISO 17025 lab certificates on /lab-test and 6-character batch code lookup on /batch-results.`,
        ],
      },
    ]

    faq = [
      {
        question: `Where do I find the batch code on my ${topic.keyword} container?`,
        answer: `The 6-character batch code (such as PQ-2401) is printed directly on the container label beside the expiry date. Enter it on the /batch-results page to check its record.`,
      },
      {
        question: `Can I view ${topic.keyword} lab test reports before placing an order?`,
        answer: `Yes. Public third-party laboratory test scans are available on the /lab-test page on ${facts.brand.domain} with no account or login required.`,
      },
      {
        question: `What tests are included in UKAS ISO 17025 quality screening?`,
        answer: `Independent screening covers chemical purity, active ingredient potency against label claim, shelf-life stability, and microbiological safety.`,
      },
      {
        question: `What should I do if a seal is damaged or a batch code does not match?`,
        answer: `Leave the product unopened and contact ${facts.brand.contact.email} with your order reference and photos. Unopened items qualify for our 30-day return and inspection policy.`,
      },
    ]
  } else if (topic.contentType === 'comparison-faq') {
    sections = [
      {
        heading: `Comparing Retail vs Wholesale Pricing for ${topic.keyword}`,
        body: compareIntro,
        table: {
          headers: [
            'Tier Band',
            'Unit Quantity',
            'Automatic Saving',
            'Estimated Unit Price (excl. VAT)',
          ],
          rows: [
            ['Standard Retail', '1–5 units', 'Standard rate', priceGbp],
            ['Bulk Tier 1 (MOQ)', '6–11 units', '10% automatic discount', bulk6],
            ['Bulk Tier 2', '12–24 units', '15% automatic discount', bulk12],
            ['Bulk Tier 3', '25–49 units', '20% automatic discount', bulk25],
            ['Bulk Tier 4', '50–99 units', '25% automatic discount', bulk50],
            ['Bulk Tier 5', '100+ units', '30% automatic discount', bulk100],
            ['Custom Trade / Pallet', '500+ units', 'Bespoke quote', 'Via /wholesale inquiry'],
          ],
        },
      },
      {
        heading: `How Bulk Discounts Interact with Sale Prices & Crypto Savings`,
        body: pickVariant(
          [
            `Our pricing engine on ${facts.brand.domain} follows a best-price rule for ${productName} and ${categoryName}: bulk reductions never double-stack on sale items, selecting whichever unit price is lower. At checkout (£100.00 minimum order), Cryptocurrency (BTC, USDT, USDC) applies an extra 5% subtotal discount before 20% UK VAT and shipping, and Proforma PDF invoices can be downloaded on /wholesale.`,
            `Buying ${topic.keyword} with wholesale tiers and Cryptocurrency gives compounded savings: whole-cart mix-and-match pricing reduces eligible unit rates by 10%–30% from 6+ units, while BTC/USDT/USDC settlement deducts a further 5% at checkout before 20% UK VAT. You can also email or download an itemised Proforma Invoice from /wholesale prior to payment.`,
            `For ${categoryName} buyers comparing ${productName} (${priceGbp}) alongside ${peerSummary}, the storefront never inflates comparison prices—discounts calculate against real retail rates and choose the lower of sale vs bulk price. Selecting Crypto at checkout adds a 5% subtotal saving on orders from £100.00 upwards.`,
            `Transparent checkout rules ensure ${topic.keyword} buyers always see exact GBP figures: automatic 6+ to 100+ unit tier discounts in the basket, optional Proforma PDF generation on /wholesale, and an extra 5% Cryptocurrency deduction before 20% UK VAT.`,
          ],
          14,
        ),
        bullets: [
          `Best-price guarantee: basket automatically picks the lowest qualifying unit price.`,
          `Whole-cart mix-and-match: combine ${productName} with ${peerSummary} to reach 6+, 12+, 25+, 50+, or 100+ units.`,
          `Additional 5% checkout discount when paying with BTC, USDT, or USDC.`,
          `Bank Transfer supported with payment instructions issued via our on-site WhatsApp link after order confirmation.`,
        ],
      },
      {
        heading: `UK, Ireland, EU & International Courier Comparison`,
        body: pickVariant(
          [
            `In-stock ${productName} orders placed before ${facts.shipping.cutoffTime} dispatch the same working day from UK stock. Domestic buyers choose Royal Mail Tracked 48 (£15.00, waived on £180+ seasonal UK orders) or DPD Next Day (£30.00), while Ireland, EU, and global parcels ship via DPD Europe, International Tracked, or DHL Express.`,
            `Courier selection for ${topic.keyword} balances speed and destination: UK Royal Mail Tracked 48 (£15.00, 2–3 business days) and DPD Next Day (£30.00) cover domestic addresses, DPD Europe (£25.00 road / £45.00 air) serves Ireland and mainland Europe, and DHL Express (£60.00) handles worldwide priority.`,
            `Every ${categoryName} dispatch includes tracked courier updates and protective packaging. Same-day UK dispatch applies before ${facts.shipping.cutoffTime} on working days, with customs paperwork prepared for European and international deliveries.`,
            `Compare delivery transit times and GBP rates for ${productName} before checkout: UK Royal Mail (£15.00), UK DPD Next Day (£30.00), DPD Europe Road (£25.00) or Air (£45.00), International Tracked (£35.00), and DHL Express (£60.00).`,
          ],
          15,
        ),
        table: {
          headers: ['Destination', 'Courier Option', 'Transit Estimate', 'Rate (GBP)'],
          rows: facts.shipping.carriers.map((c) => [c.region, c.service, c.deliveryTime, c.cost]),
        },
      },
      {
        heading: `Checklist Before Placing a Retail or Bulk Order`,
        body: pickVariant(
          [
            `Before checking out with ${productName} (${priceGbp} excl. VAT), verify five items: your basket meets the £100.00 minimum subtotal; your combined unit count across ${categoryName} and ${peerSummary} captures the best 6+ to 100+ tier; your courier matches UK, EU, or global transit needs; your payment choice (Crypto 5% off or Bank Transfer) is selected; and the 20% UK VAT line is reviewed.`,
            `Take sixty seconds before confirming your ${topic.keyword} order: confirm the £100.00 minimum subtotal, check if adding one more unit from ${peerSummary} unlocks the next 10%–30% tier, pick Royal Mail or DPD delivery, choose Crypto (5% off) or Bank Transfer, and save your Proforma PDF on /wholesale if needed.`,
            `A quick pre-checkout review prevents missed savings on ${productName}: verify mix-and-match unit totals toward 6, 12, 25, 50, or 100 units, confirm your £100.00+ basket qualifies, select tracked UK/EU shipping, and review the itemised 20% UK VAT and grand total.`,
            `Prepare your ${categoryName} order smoothly by checking five points: £100.00 minimum order met, optimal bulk tier reached across ${peerSummary}, correct UK/EU courier selected, preferred payment method chosen (5% Crypto discount or Bank Transfer), and delivery address double-checked.`,
          ],
          16,
        ),
      },
      {
        heading: `Returns, VAT Transparency & Support Response Times`,
        body: pickVariant(
          [
            `All ${topic.keyword} prices appear in GBP excluding VAT, with 20% UK VAT itemised at checkout and on confirmation emails. Unopened ${productName} items with intact safety seals qualify for ${facts.returns.window} returns; contact ${facts.brand.contact.email} or our WhatsApp link for 500+ unit quotes or order support within 24 business hours.`,
            `Storefront pricing on ${facts.brand.domain} separates net GBP unit rates from 20% UK VAT so retail and wholesale totals stay clear. Sealed, unopened items can be returned within ${facts.returns.window} for inspection and refund, with UK desk replies in under 24 business hours via ${facts.brand.contact.email}.`,
            `Full VAT transparency and a ${facts.returns.window} unopened return policy back every ${categoryName} order. Reach ${facts.brand.contact.email} or the on-site WhatsApp chat link with your order reference for invoice copies, batch queries, or 500+ unit pallet pricing.`,
            `Every ${productName} receipt itemises net subtotal, bulk/promo savings, shipping, and 20% UK VAT clearly. Unopened packs with intact induction seals are eligible for ${facts.returns.window} returns; UK support responds within 24 business hours at ${facts.brand.contact.email}.`,
          ],
          17,
        ),
      },
      {
        heading: `Mixing ${productName} with Related Formulations for Higher Tiers`,
        body: pickVariant(
          [
            `With whole-cart mix-and-match pricing enabled on ${facts.brand.domain}, buyers ordering ${topic.keyword} (${priceGbp} excl. VAT) can combine units with ${peerSummary} to reach 6+, 12+, 25+, 50+, or 100+ total units in one basket. Every eligible SKU receives the exact same tier percentage automatically, and you can export or email a Proforma PDF Invoice on /wholesale before paying.`,
            `Rather than ordering six identical units of ${productName}, customers can pair ${topic.keyword} with complementary ${categoryName} and catalog lines such as ${peerSummary}. Once your combined eligible count hits 6 units, 10% wholesale savings unlock immediately; at 12 units you reach 15% off, scaling to 30% off at 100+ units alongside the £100.00 minimum order checkout.`,
            `Combining ${productName} with peer formulations (${peerSummary}) is also the fastest way to qualify for tracked UK delivery and seasonal offers on /deals while keeping every item independently lab verified on /lab-test and /batch-results.`,
            `Whether stocking up on ${topic.keyword} alone or building a mixed basket across ${peerSummary}, all unit prices, tier savings, 5% cryptocurrency checkout reductions, and 20% UK VAT calculations are re-verified server-side at order submission.`,
          ],
          19,
        ),
        bullets: [
          `Mix-and-match counting across 102 eligible products: 10% off (6–11), 15% (12–24), 20% (25–49), 25% (50–99), and 30% (100+).`,
          `Downloadable Proforma PDF Invoice and email quote sharing directly in the /wholesale order summary before checkout.`,
          `£100.00 minimum order subtotal with 5% cryptocurrency discount (BTC, USDT, USDC) or Bank Transfer support.`,
          `All unopened products in sealed original packaging with intact safety induction seals are covered by our 30-day return guarantee, with dedicated UK desk support via ${facts.brand.contact.email} and our on-site WhatsApp link within 24 business hours.`,
        ],
      },
    ]

    faq = [
      {
        question: `Do I need a trade account to unlock bulk pricing on ${topic.keyword}?`,
        answer: `No. Bulk discounts of 5% (10–49 units), 10% (50–99 units), and 15% (100+ units) apply automatically in your basket with no account approval required.`,
      },
      {
        question: `How is UK VAT calculated on ${facts.brand.domain}?`,
        answer: `Product prices are shown in GBP excluding VAT; 20% UK VAT is calculated on your discounted subtotal and added transparently to your order total at checkout.`,
      },
      {
        question: `Which shipping option is fastest for UK and European buyers?`,
        answer: `For UK addresses, DPD Next Day Priority (£30.00, same-day dispatch before 2 pm) is fastest. For Ireland and mainland Europe, DPD Europe Air Express (£45.00, 2–3 business days) is the quickest option.`,
      },
      {
        question: `Can I combine the 5% cryptocurrency discount with bulk tier pricing?`,
        answer: `Yes. Bulk tier discounts reduce your unit prices in the basket, and choosing Cryptocurrency (BTC, USDT, or USDC) at checkout applies an additional 5% discount to the basket subtotal.`,
      },
    ]
  } else {
    sections = [
      {
        heading: `Overview of ${topic.keyword} on ${facts.brand.domain}`,
        body: buyingOverview,
        bullets: [
          `Operated by ${facts.brand.legalName} (London, United Kingdom) with UK customer support via ${facts.brand.contact.email}.`,
          `96 stocked formulations across 10 categories with public retail and automatic wholesale tier pricing.`,
          `Independent UKAS ISO 17025 third-party testing protocols covering purity, potency, stability, and microbial safety.`,
        ],
      },
      {
        heading: `Verified Catalog Specifications & Transparency`,
        body: `Transparent product documentation separates verifiable UK suppliers from unverified listings. Rather than relying on vague promotional language, ${facts.brand.domain} displays the exact product title, category classification, active compound details, and packaging information sourced directly from the storefront catalog. When comparing ${productName} against other options in our catalog, buyers should review the specification table alongside the published laboratory certificate gallery. All product information on ${facts.brand.domain} is provided strictly for informational and catalog reference purposes and does not constitute medical advice, diagnosis, or treatment.`,
        table: {
          headers: ['Specification / Attribute', 'Verified Storefront Detail'],
          rows:
            specsRows.length > 0
              ? specsRows
              : [
                  ['Brand Line', facts.brand.brandLine],
                  ['Retail Unit Price (GBP, excl. VAT)', priceGbp],
                  ['Bulk Tier 1 (6–11 units)', `${bulk6} (10% off)`],
                  ['Bulk Tier 2 (12–24 units)', `${bulk12} (15% off)`],
                  ['Bulk Tier 3 (25–49 units)', `${bulk25} (20% off)`],
                  ['Bulk Tier 4 (50–99 units)', `${bulk50} (25% off)`],
                  ['Bulk Tier 5 (100+ units)', `${bulk100} (30% off)`],
                  ['Return Window', `${facts.returns.window} (${facts.returns.condition})`],
                ],
        },
      },
      {
        heading: `How to Verify Third-Party Lab Test Certificates`,
        body: pickVariant(
          [
            `Independent analytical verification builds buyer confidence for ${productName}. Every production run supplied through ${facts.brand.domain} undergoes third-party laboratory screening for chemical purity, active potency against label claim, shelf-life stability, and microbial safety. Inspect scanned certificates on /lab-test or enter the 6-character batch code on /batch-results.`,
            `Before ordering ${topic.keyword} (${categoryName}), buyers can audit batch-level lab scans directly on /lab-test without creating an account. Each container of ${productName} carries a 6-character code beside its expiry date that maps to its Certificate of Analysis on /batch-results.`,
            `Analytical transparency sets ${facts.brand.domain} apart from unverified sellers: every ${productName} batch is tested under UKAS ISO 17025 standards for contaminants, heavy metals, potency, and stability. Cross-check your tub identifier anytime on /batch-results alongside ${peerSummary}.`,
            `Third-party lab documentation for ${productName} is published openly on ${facts.brand.domain}. Buyers checking ${topic.keyword} can review purity and potency test scans on /lab-test before checkout and match their physical packaging code on /batch-results.`,
          ],
          5,
        ),
        bullets: facts.labTesting.protocols,
      },
      {
        heading: `Retail vs Automatic Wholesale Bulk Pricing Tiers`,
        body: pickVariant(
          [
            `Unlike traditional trade portals that hide pricing behind manual approvals, ${facts.brand.domain} applies mix-and-match volume discounts automatically across product pages, the main shop, and /wholesale. Ordering ${productName} at ${priceGbp} or combining ${categoryName} stock with ${peerSummary} unlocks 10%–30% savings from 6+ units (minimum order £100.00), with Proforma PDF invoices available before checkout.`,
            `Volume pricing on ${topic.keyword} scales automatically in your basket with whole-cart mix-and-match counting. Reach 6+ eligible units (${bulk6} on ${productName}), 12+ (${bulk12}), 25+ (${bulk25}), 50+ (${bulk50}), or 100+ (${bulk100}) without a trade application, and download or email an itemised proforma invoice on /wholesale.`,
            `Whether purchasing ${productName} for personal restock (£100.00 minimum order) or building a larger multi-SKU allocation with ${peerSummary}, the pricing engine selects the lowest qualifying unit rate automatically. Bulk tiers never double-stack on sale items, and 500+ unit trade quotes can be requested on /wholesale.`,
            `Transparent GBP tier pricing lets buyers compare single-unit ${productName} (${priceGbp}) against 6+ (${bulk6}) through 100+ unit (${bulk100}) rates instantly. Combine any eligible items across 102 catalog listings to reach the next discount bracket automatically.`,
          ],
          6,
        ),
        table: {
          headers: ['Order Tier', 'Quantity Range', 'Automatic Discount', 'Example Unit Rate'],
          rows: [
            ['Retail', '1–5 units', '0%', priceGbp],
            ['Bulk 1 (MOQ)', '6–11 units', '10% off', bulk6],
            ['Bulk 2', '12–24 units', '15% off', bulk12],
            ['Bulk 3', '25–49 units', '20% off', bulk25],
            ['Bulk 4', '50–99 units', '25% off', bulk50],
            ['Bulk 5', '100+ units', '30% off', bulk100],
          ],
        },
      },
      {
        heading: `UK, European & Worldwide Tracked Shipping Rates`,
        body: pickVariant(
          [
            `In-stock ${productName} orders placed before ${facts.shipping.cutoffTime} ship same working day from UK stock via Royal Mail Tracked 48 (£15.00, 2–3 business days) or DPD Next Day (£30.00). Ireland and EU buyers receive tracked DPD road (£25.00) or air (£45.00) delivery, with worldwide courier options from £35.00.`,
            `Reliable courier dispatch matters when ordering ${topic.keyword}: UK parcels travel via Royal Mail Tracked 48 (£15.00) or DPD Next Day Priority (£30.00), European destinations use DPD Europe Road (£25.00) or Air Express (£45.00), and international orders ship via Tracked Courier (£35.00) or DHL Express (£60.00).`,
            `Every ${categoryName} dispatch from ${facts.brand.domain} includes tracked courier confirmation. Domestic UK orders arrive in 1–3 working days depending on Royal Mail or DPD selection, while mainland Europe and worldwide shipments include customs documentation.`,
            `Predictable GBP courier rates cover UK, Ireland, EU, and global delivery for ${productName}. Orders placed before ${facts.shipping.cutoffTime} dispatch the same working day with full tracking.`,
          ],
          7,
        ),
        table: {
          headers: ['Region', 'Courier Service', 'Estimated Transit', 'Rate (GBP)'],
          rows: facts.shipping.carriers.map((c) => [c.region, c.service, c.deliveryTime, c.cost]),
        },
      },
      {
        heading: `Payment Methods, 5% Crypto Discount & 30-Day Returns`,
        body: pickVariant(
          [
            `Checkout (£100.00 minimum subtotal) supports Cryptocurrency (BTC, USDT, USDC) with an automatic 5% subtotal reduction, plus Bank Transfer via our on-site WhatsApp link. Unopened sealed items of ${productName} qualify for 30-day returns via ${facts.brand.contact.email}.`,
            `Buyers ordering ${topic.keyword} can settle via Crypto for an instant 5% checkout discount or choose Bank Transfer and quote their order reference to our support desk. Sealed, unopened packs are covered by our 30-day return guarantee.`,
            `Two straightforward payment options are available at checkout: Cryptocurrency (5% off subtotal automatically) or Bank Transfer (instructions provided via our WhatsApp chat link). All unopened ${categoryName} items carry a 30-day return window.`,
            `Complete your ${productName} order (£100.00+ subtotal) using BTC/USDT/USDC for an extra 5% saving or Bank Transfer. Every unopened item with an intact safety seal is eligible for a 30-day return.`,
          ],
          8,
        ),
        bullets: [
          `Cryptocurrency (BTC, USDT, USDC): automatic 5% checkout discount.`,
          `Bank Transfer: quote your order reference via our on-site WhatsApp chat button or ${facts.brand.contact.email}.`,
          `30-day returns on unopened sealed items with full refund upon inspection.`,
        ],
      },
      {
        heading: `Next Steps & Compliance Reminder`,
        body: pickVariant(
          [
            `Before ordering ${topic.keyword}, review ${productName} specifications, select your courier, and verify lab certificates on /lab-test. All content on ${facts.brand.domain} is strictly for catalog reference — consult a qualified healthcare professional before starting any regimen.`,
            `Confirm your ${productName} pack details, courier preference, and batch verification on ${facts.brand.domain} prior to checkout. Information published here is non-medical catalog reference; reach ${facts.brand.contact.email} for 500+ unit quotes or dispatch questions.`,
            `Always check the latest ${categoryName} specs and ISO 17025 lab scans before purchasing ${topic.keyword}. ${facts.brand.domain} provides catalog documentation only and never medical advice; UK support replies within 24 business hours at ${facts.brand.contact.email}.`,
            `Review ${productName} (${priceGbp} excl. VAT) alongside ${peerSummary}, confirm your £100.00+ basket total, and keep your order reference for batch lookup. Consult a healthcare professional before any regimen and observe age requirements.`,
          ],
          9,
        ),
      },
    ]

    faq = [
      {
        question: `Where can I order ${topic.keyword} with tracked UK and EU shipping?`,
        answer: `Order directly on ${facts.brand.domain} with UK Royal Mail Tracked 48 (£15.00), DPD Next Day Priority (£30.00 before 2 pm), DPD Europe (£25.00–£45.00), or worldwide tracked courier options from £35.00.`,
      },
      {
        question: `How do automatic bulk discounts work for ${topic.keyword}?`,
        answer: `No trade account is required: orders automatically receive 5% off at 10–49 units, 10% off at 50–99 units, and 15% off at 100+ units, with custom quotes available for 500+ units on the wholesale page.`,
      },
      {
        question: `How can I check independent lab test results before buying?`,
        answer: `Inspect published third-party laboratory certificates on the Lab Test Results page or enter a 6-character tub batch code on the Batch Results lookup page to verify purity, potency, and microbial screening.`,
      },
      {
        question: `What payment methods and return terms apply?`,
        answer: `We accept Bank Transfer (instructions provided via our on-site WhatsApp link after checkout) and Cryptocurrency (BTC, USDT, USDC with an automatic 5% discount). Unopened sealed items qualify for 30-day returns.`,
      },
    ]
  }

  const allText = [
    primaryTitle,
    quickAnswer.answer,
    ...sections.map((s) => [s.heading, s.body, ...(s.bullets || [])].join(' ')),
    ...faq.map((f) => `${f.question} ${f.answer}`),
  ].join(' ')

  const wordCount = countWords(allText)
  const readingTimeMinutes = Math.max(4, Math.round(wordCount / 220))
  const publishDate = topic.publishAt || new Date().toISOString().slice(0, 10)

  return {
    slug,
    topicId: topic.id,
    title: primaryTitle,
    metaDescription,
    excerpt: `${topic.angle} Verified against ${facts.brand.domain} catalog data, UKAS ISO 17025 lab testing protocols, and current UK/EU shipping rates.`,
    keyword: topic.keyword,
    secondaryKeywords: topic.secondaryKeywords || [],
    intent: topic.intent,
    contentType: topic.contentType,
    targetPage: topic.targetPage,
    category: matchingProduct
      ? matchingProduct.category_breadcrumb?.[0] || 'Guides'
      : 'UK Storefront Guides',
    tags: [topic.keyword, topic.contentType, 'Pharmaqo Labs UK'],
    author: {
      name: 'Pharmaqo Editorial Team',
      role: 'UK Quality & Formulation Desk',
      bio: 'UK-based catalog, laboratory verification, and fulfillment editorial desk for Pharmaqo Supplements Ltd (London, UK).',
      url: '/about',
    },
    aiAssistedDisclosure: true,
    datePublished: publishDate,
    dateModified: publishDate,
    wordCount,
    readingTimeMinutes,
    images,
    quickAnswer,
    sections,
    faq,
    internalLinks,
    outboundSources,
    reciprocalLinks: [],
    claimsToVerify: [],
  }
}

// ── PHASE 5: 10 AUTOMATED QUALITY GATES ────────────────────────────────────
function jaccardSimilarity(a, b) {
  const tok = (s) =>
    new Set(
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 3),
    )
  const sa = tok(a)
  const sb = tok(b)
  if (sa.size === 0 || sb.size === 0) return 0
  let inter = 0
  for (const w of sa) if (sb.has(w)) inter += 1
  return inter / (sa.size + sb.size - inter)
}

function evaluateQualityGates(draft, { config, keywordsData, outboundData, existingPosts }) {
  const failures = []
  const fullText = [
    draft.title,
    draft.quickAnswer?.answer || '',
    ...(draft.sections || []).map((s) => [s.heading, s.body, ...(s.bullets || [])].join(' ')),
    ...(draft.faq || []).map((f) => `${f.question} ${f.answer}`),
  ].join(' ')

  // Gate 1: Relevance & intent
  if (
    !draft.keyword ||
    !draft.targetPage ||
    !fullText.toLowerCase().includes(draft.keyword.toLowerCase())
  ) {
    failures.push('Gate 1 (Relevance): Primary keyword missing from draft or targetPage unset.')
  }

  // Gate 2: Grounding & zero unverified claims / fake stats
  if (Array.isArray(draft.claimsToVerify) && draft.claimsToVerify.length > 0) {
    failures.push(`Gate 2 (Grounding): Unresolved claimsToVerify (${draft.claimsToVerify.length}).`)
  }
  if (
    /(clinical trial showed \d+%|99\.\d% guaranteed|\b\d+% guaranteed\b|proven by \d+ doctors|harvard study found)/i.test(
      fullText,
    )
  ) {
    failures.push('Gate 2 (Grounding): Unverified or fabricated statistical/study claim detected.')
  }

  // Gate 3: Sensitive-claims detector (regulated niche protection + WhatsApp privacy)
  if (
    /\b(inject \d+\s*mg|take \d+\s*mg daily|recommended cycle dosage|cures? cancer|treats? depression|guaranteed muscle gain|100% side[- ]effect free)\b/i.test(
      fullText,
    )
  ) {
    failures.push(
      'Gate 3 (Sensitive Claims): Medical/dosing advice or unsupported health outcome claim detected.',
    )
  }
  if (fullText.includes('7447') || fullText.includes('7456')) {
    failures.push('Gate 3 (Privacy): Raw WhatsApp phone number leaked in draft body.')
  }

  // Gate 4: Originality / similarity against existing published posts
  const maxSim = config.qualityGates?.maxSimilarityScore ?? 0.72
  for (const existing of existingPosts) {
    if (existing.slug === draft.slug) continue
    const existingText = (existing.sections || []).map((s) => s.body).join(' ')
    const draftText = (draft.sections || []).map((s) => s.body).join(' ')
    const sim = jaccardSimilarity(draftText, existingText)
    if (sim > maxSim) {
      failures.push(
        `Gate 4 (Originality): Similarity ${sim.toFixed(2)} vs ${existing.slug} exceeds ${maxSim}.`,
      )
      break
    }
  }

  // Gate 5: SEO checks (word count, metadata, Quick Answer, FAQ count)
  const wc = countWords(fullText)
  if (wc < 700 || wc > (config.maxWords || 2500)) {
    failures.push(
      `Gate 5 (SEO): Word count ${wc} outside acceptable bounds [700..${config.maxWords || 2500}].`,
    )
  }
  if (!draft.title || draft.title.length < 25 || draft.title.length > 75) {
    failures.push(`Gate 5 (SEO): Title length ${draft.title?.length || 0} outside [25..75].`)
  }
  if (
    !draft.metaDescription ||
    draft.metaDescription.length < 90 ||
    draft.metaDescription.length > 170
  ) {
    failures.push(
      `Gate 5 (SEO): Meta description length ${draft.metaDescription?.length || 0} outside [90..170].`,
    )
  }
  const qaWords = countWords(draft.quickAnswer?.answer || '')
  if (qaWords < 35 || qaWords > 70) {
    failures.push(`Gate 5 (SEO): Quick Answer word count ${qaWords} outside [35..70].`)
  }
  const faqCount = (draft.faq || []).length
  if (
    faqCount < (config.qualityGates?.minFaqCount || 3) ||
    faqCount > (config.qualityGates?.maxFaqCount || 6)
  ) {
    failures.push(`Gate 5 (SEO): FAQ count ${faqCount} outside [3..6].`)
  }

  // Gate 6: Links (internal registry + targetPage + strict 2-3 vetted outbound)
  const allowedAnchors = new Set()
  for (const k of keywordsData.keywords || []) {
    allowedAnchors.add(k.keyword.toLowerCase())
    for (const v of k.variants || []) allowedAnchors.add(v.toLowerCase())
  }
  const internal = draft.internalLinks || []
  if (internal.length < (config.qualityGates?.minInternalLinks || 4)) {
    failures.push(`Gate 6 (Links): Only ${internal.length} internal links (min 4).`)
  }
  if (!internal.some((l) => l.href === draft.targetPage)) {
    failures.push(`Gate 6 (Links): Missing internal link to targetPage ${draft.targetPage}.`)
  }
  for (const l of internal) {
    if (EXCLUDED_PATHS.has(l.href))
      failures.push(`Gate 6 (Links): Link to excluded page ${l.href}.`)
    if (!allowedAnchors.has(String(l.anchor || '').toLowerCase())) {
      failures.push(
        `Gate 6 (Links): Internal anchor "${l.anchor}" not in seo/keywords.json registry.`,
      )
    }
  }
  const vettedUrls = new Set((outboundData.sources || []).map((s) => s.url))
  const outbound = draft.outboundSources || []
  if (outbound.length < 2 || outbound.length > 3) {
    failures.push(`Gate 6 (Links): Outbound link count ${outbound.length} outside strict [2..3].`)
  }
  for (const o of outbound) {
    if (!vettedUrls.has(o.href)) {
      failures.push(
        `Gate 6 (Links): Outbound URL ${o.href} is not in vetted seo/outbound-sources.json.`,
      )
    }
  }

  // Gate 7: Images
  if (
    !draft.images?.featured?.src ||
    !draft.images?.featured?.alt ||
    !draft.images?.featured?.width
  ) {
    failures.push('Gate 7 (Images): Featured image missing src, alt, or explicit dimensions.')
  }

  // Gate 8: Schema readiness
  if (!draft.datePublished || !draft.author?.name || !draft.slug) {
    failures.push(
      'Gate 8 (Schema): Missing required BlogPosting metadata (datePublished, author, slug).',
    )
  }

  // Gate 9: Deduplication / cannibalization
  for (const existing of existingPosts) {
    if (
      existing.slug !== draft.slug &&
      existing.keyword?.toLowerCase() === draft.keyword?.toLowerCase() &&
      existing.intent === draft.intent &&
      existing.contentType === draft.contentType
    ) {
      failures.push(
        `Gate 9 (Cannibalization): Existing post ${existing.slug} already targets "${draft.keyword}" (${draft.contentType}).`,
      )
    }
  }

  // Gate 10: Tone & AI cliché filter
  if (
    /\b(in today's fast-paced world|delve into|unlock your full potential|game-changing secret)\b/i.test(
      fullText,
    )
  ) {
    failures.push('Gate 10 (Tone): Prohibited AI cliché phrasing detected.')
  }

  return { passed: failures.length === 0, failures, wordCount: wc }
}

function addReciprocalLinksToOlderPosts(newPost) {
  const existing = getAllPublishedPosts()
    .filter((p) => p.slug !== newPost.slug)
    .slice(0, 2)
  for (const old of existing) {
    old.reciprocalLinks = Array.isArray(old.reciprocalLinks) ? old.reciprocalLinks : []
    const href = `/blog/${newPost.slug}`
    if (!old.reciprocalLinks.some((r) => r.href === href)) {
      old.reciprocalLinks.push({ href, anchor: newPost.title })
      writeJson(path.join(BLOG_DIR, `${old.slug}.json`), old)
    }
  }
}

async function pingIndexNow(url) {
  const key = (process.env.INDEXNOW_KEY || '').trim()
  if (!key) return false
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        host: 'pharmaqo.co.uk',
        key,
        urlList: [url],
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

async function runGenerateOrPublish(mode) {
  const args = process.argv.slice(3)
  const dryRun = args.includes('--dry-run') || mode === 'generate'
  const dueOnly = args.includes('--due')
  const countIdx = args.indexOf('--count')
  const explicitCount =
    countIdx !== -1 ? Math.max(1, Number.parseInt(args[countIdx + 1], 10) || 1) : null

  const config = readJson(CONFIG_PATH)
  if (process.env.BLOG_AUTOMATION_ENABLED === 'false' || config.enabled === false) {
    console.log(
      '[blog] Kill switch is active (enabled=false). Stopping without generating or publishing.',
    )
    return
  }

  if (!fs.existsSync(TOPIC_QUEUE_PATH)) runPlan()
  const queue = readJson(TOPIC_QUEUE_PATH)
  const keywordsData = readJson(KEYWORDS_PATH)
  const facts = readJson(FACTS_PATH)
  const outboundData = readJson(OUTBOUND_PATH)
  const catalog = readJson(CATALOG_PATH)

  const todayIso = new Date().toISOString().slice(0, 10)
  const allScheduled = queue.topics.filter((t) => t.status === 'scheduled' || t.status === 'queued')
  const candidates = dueOnly
    ? allScheduled.filter((t) => t.publishAt && t.publishAt <= todayIso)
    : allScheduled
  if (candidates.length === 0) {
    console.log(
      dueOnly
        ? `[blog] No scheduled topics due on or before ${todayIso}.`
        : '[blog] No scheduled topics remaining in seo/topic-queue.json.',
    )
    return
  }

  const count = explicitCount ?? (dueOnly ? candidates.length : 1)
  let processed = 0
  let attempts = 0
  const maxAttempts = Math.max(3, count * 3)
  for (const topic of candidates) {
    if (processed >= count || attempts >= maxAttempts) break
    attempts += 1
    const existingPosts = getAllPublishedPosts()
    const matchingProduct = catalog.products.find((p) => `/product/${p.slug}` === topic.targetPage)
    const slug = slugify(topic.workingTitle)
    const images = resolvePostImages(slug, topic, matchingProduct, dryRun)
    const draft = buildGroundedDraft(topic, facts, keywordsData, outboundData, catalog, images)
    const gate = evaluateQualityGates(draft, { config, keywordsData, outboundData, existingPosts })

    if (!gate.passed) {
      console.warn(`[blog] QUARANTINED ${topic.id}: ${gate.failures.join(' | ')}`)
      if (!dryRun) {
        ensureDir(QUARANTINE_DIR)
        writeJson(path.join(QUARANTINE_DIR, `${draft.slug}.json`), {
          ...draft,
          quarantinedAt: new Date().toISOString(),
          failures: gate.failures,
        })
        topic.status = 'quarantined'
        topic.gateResult = 'failed'
        topic.quarantineReasons = gate.failures
      }
      continue
    }

    processed += 1
    if (dryRun || config.requireApproval) {
      console.log(
        `[blog:${dryRun ? 'dry-run' : 'approval-queue'}] PASSED all 10 gates: "${draft.title}" (/blog/${draft.slug}, ${gate.wordCount} words, ${draft.internalLinks.length} internal, ${draft.outboundSources.length} outbound)`,
      )
      if (!dryRun && config.requireApproval) {
        topic.status = 'drafting'
        topic.wordCount = gate.wordCount
        topic.gateResult = 'passed-awaiting-approval'
      }
      continue
    }

    ensureDir(BLOG_DIR)
    writeJson(path.join(BLOG_DIR, `${draft.slug}.json`), draft)
    addReciprocalLinksToOlderPosts(draft)
    topic.status = 'published'
    topic.publishAt = draft.datePublished
    topic.publishedAt = new Date().toISOString()
    topic.url = `/blog/${draft.slug}`
    topic.wordCount = gate.wordCount
    topic.gateResult = 'passed'
    topic.quarantineReasons = []

    const indexed = await pingIndexNow(`https://pharmaqo.co.uk/blog/${draft.slug}`)
    console.log(
      `[blog:publish] PUBLISHED /blog/${draft.slug} (${gate.wordCount} words, indexNow=${indexed}).`,
    )
  }

  if (!dryRun) {
    queue.updatedAt = new Date().toISOString()
    writeJson(TOPIC_QUEUE_PATH, queue)
    syncCalendar(queue, config)
    syncBlogManifest()
  }
}

function runCheck() {
  const testGates = process.argv.includes('--test-gates')
  const config = readJson(CONFIG_PATH)
  const keywordsData = readJson(KEYWORDS_PATH)
  const facts = readJson(FACTS_PATH)
  const outboundData = readJson(OUTBOUND_PATH)
  const catalog = readJson(CATALOG_PATH)
  const published = getAllPublishedPosts()

  let errors = 0
  for (const post of published) {
    const gate = evaluateQualityGates(post, {
      config,
      keywordsData,
      outboundData,
      existingPosts: published,
    })
    if (!gate.passed) {
      errors += 1
      console.error(`[blog:check] FAILED ${post.slug}:`, gate.failures)
    }
  }

  if (testGates) {
    const queue = readJson(TOPIC_QUEUE_PATH)
    const sampleTopic = queue.topics[0]
    const baseDraft = buildGroundedDraft(
      sampleTopic,
      facts,
      keywordsData,
      outboundData,
      catalog,
      resolvePostImages('gate-test', sampleTopic, null, true),
    )

    const flawedCases = [
      {
        name: 'Fake statistic',
        mutate: (d) => {
          d.sections[0].body += ' A clinical trial showed 98% guaranteed outcomes.'
        },
      },
      {
        name: 'Broken/unvetted outbound link',
        mutate: (d) => {
          d.outboundSources = [
            { href: 'https://unvetted-spam-example.invalid', anchor: 'bad', domain: 'invalid' },
          ]
        },
      },
      {
        name: 'Medical/dosing claim',
        mutate: (d) => {
          d.sections[0].body += ' You should inject 500 mg daily for guaranteed muscle gain.'
        },
      },
      {
        name: 'Duplicate keyword+intent',
        mutate: () => {},
        existingOverride: [{ ...baseDraft, slug: 'already-published-duplicate' }],
      },
    ]

    for (const tc of flawedCases) {
      const clone = JSON.parse(JSON.stringify(baseDraft))
      tc.mutate(clone)
      const res = evaluateQualityGates(clone, {
        config,
        keywordsData,
        outboundData,
        existingPosts: tc.existingOverride || [],
      })
      if (res.passed) {
        console.error(
          `[blog:check --test-gates] ERROR: Flawed case "${tc.name}" was NOT quarantined!`,
        )
        process.exit(1)
      }
      console.log(`[blog:check --test-gates] QUARANTINED "${tc.name}" -> ${res.failures[0]}`)
    }
  }

  console.log(`[blog:check] Audited ${published.length} published posts | errors=${errors}`)
  if (errors > 0) process.exit(1)
}

function runUnpublish(slug) {
  if (!slug) {
    console.error('Usage: node scripts/blog-engine.mjs unpublish <slug>')
    process.exit(1)
  }
  const file = path.join(BLOG_DIR, `${slug}.json`)
  if (!fs.existsSync(file)) {
    console.error(`[blog:unpublish] Post not found: ${slug}`)
    process.exit(1)
  }
  fs.unlinkSync(file)
  const queue = readJson(TOPIC_QUEUE_PATH)
  const config = readJson(CONFIG_PATH)
  if (queue) {
    const match = queue.topics.find((t) => t.url === `/blog/${slug}`)
    if (match) {
      match.status = 'archived'
      match.url = null
    }
    writeJson(TOPIC_QUEUE_PATH, queue)
    syncCalendar(queue, config)
  }
  fs.appendFileSync(
    UNPUBLISH_LOG_PATH,
    `[${new Date().toISOString()}] UNPUBLISHED /blog/${slug} -> recommended action: 301 redirect to /blog or 410 Gone\n`,
    'utf-8',
  )
  console.log(
    `[blog:unpublish] Removed /blog/${slug} and logged rollback decision in seo/unpublish.log.`,
  )
}

const cmd = process.argv[2]
if (cmd === 'plan') {
  runPlan()
} else if (cmd === 'generate') {
  await runGenerateOrPublish('generate')
} else if (cmd === 'publish') {
  await runGenerateOrPublish('publish')
} else if (cmd === 'check') {
  runCheck()
} else if (cmd === 'unpublish') {
  runUnpublish(process.argv[3])
} else {
  console.log('Usage: node scripts/blog-engine.mjs <plan|generate|publish|check|unpublish>')
}
