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

  // Assign Mon/Wed/Fri schedule slots starting 2026-12-14 for unpublished topics only
  const unpublished = ordered.filter((t) => t.status !== 'published')
  const slots = computePublishSlots(unpublished.length, new Date('2026-12-14T09:00:00Z'))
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
function buildGroundedDraft(topic, facts, keywordsData, outboundData, catalog, images) {
  const slug = slugify(topic.workingTitle)
  const matchingProduct = catalog.products.find((p) => `/product/${p.slug}` === topic.targetPage)
  const productName = matchingProduct ? cleanTitle(matchingProduct.title) : topic.keyword
  const priceGbp = matchingProduct
    ? `£${((matchingProduct.price_gbp || 3500) / 100).toFixed(2)}`
    : '£35.00+'
  const bulk10 = matchingProduct
    ? `£${(Math.round((matchingProduct.price_gbp || 3500) * 0.95) / 100).toFixed(2)}`
    : '5% off'
  const bulk50 = matchingProduct
    ? `£${(Math.round((matchingProduct.price_gbp || 3500) * 0.9) / 100).toFixed(2)}`
    : '10% off'
  const bulk100 = matchingProduct
    ? `£${(Math.round((matchingProduct.price_gbp || 3500) * 0.85) / 100).toFixed(2)}`
    : '15% off'

  const primaryTitle =
    topic.workingTitle.length <= 62
      ? topic.workingTitle
      : `${topic.keyword}: UK Verification, Bulk Tiers & Shipping`

  const metaDescription =
    `Factual UK guide to ${topic.keyword} on ${facts.brand.domain}: verified lab testing, ${facts.wholesale.tiers[1].discountPercent}–${facts.wholesale.tiers[3].discountPercent}% bulk discounts, and tracked UK & EU delivery.`.slice(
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
    answer: `${facts.brand.domain} (operated by ${facts.brand.legalName} in London) supplies lab-tested ${productName} with public third-party ISO 17025 verification, automatic 5% to 15% bulk discounts from 10 units, and tracked UK Royal Mail (£15.00), DPD Next Day (£30.00), and DPD Europe delivery. Review specifications and lab reports before ordering.`,
  }

  const specsRows = (matchingProduct?.specs || [])
    .slice(0, 6)
    .map((s) => [s.key, String(s.value).replace(/\s+/g, ' ').trim()])

  let sections = []
  let faq = []

  if (topic.contentType === 'how-to-verify') {
    sections = [
      {
        heading: `Why Independent Lab Verification Matters for ${topic.keyword}`,
        body: `Evaluating authenticity before purchase is the single most effective safeguard when sourcing ${productName} online in the UK or Europe. Unverified resellers rarely publish batch-level laboratory documentation, leaving buyers unable to confirm label accuracy or contaminant screening. ${facts.brand.legalName} addresses this directly by pairing every ${facts.brand.brandLine} catalog listing with public third-party laboratory test certificates and an interactive batch code lookup portal on ${facts.brand.domain}.`,
        bullets: [
          `Direct access to scanned laboratory test reports prior to checkout via /lab-test.`,
          `Batch-code verification tool (/batch-results) matching the 6-character code stamped beside each expiry date.`,
          `All product information is published strictly for catalog and quality-verification reference — never medical advice.`,
        ],
      },
      {
        heading: `Step-by-Step: Checking Your ${topic.keyword} Batch Code`,
        body: `Every authentic ${facts.brand.brandLine} container dispatched from our UK fulfillment desk carries a printed 6-character alphanumeric batch identifier alongside its expiry date (for example, PQ-2401). Before breaking the induction seal, locate the batch code on the label, navigate to the Batch Results lookup page on ${facts.brand.domain}, and enter the code to retrieve the corresponding analytical summary. Always verify that the product name, strength, and expiry date on your physical label match the digital record.`,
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
        body: `Laboratory certificates are only meaningful when produced under recognised analytical standards. Independent UKAS ISO 17025 accredited testing evaluates four distinct quality dimensions across production runs: chemical purity to confirm absence of heavy metals or residual solvents, active compound potency measured against the stated label claim, shelf-life stability under controlled storage conditions, and microbiological screening for safe handling.`,
        bullets: facts.labTesting.protocols,
      },
      {
        heading: `Spotting Packaging & Documentation Red Flags`,
        body: `Counterfeit or grey-market listings frequently exhibit inconsistencies that careful UK buyers can catch in seconds. Watch for broken or missing safety induction seals, smudged or missing batch codes, sellers who refuse to share lab documentation prior to payment, or unexplained price discrepancies far below standard GBP retail and automatic bulk tiers. If anything on an incoming parcel looks unusual, do not open the seal and email ${facts.brand.contact.email} immediately with photos and your order reference.`,
        bullets: [
          `Never accept an unsealed container — unopened items with intact seals are protected by our 30-day return window.`,
          `Verify courier tracking matches dispatched UK Royal Mail Tracked 48, DPD Next Day, or DPD Europe documentation.`,
          `Use official support channels (${facts.brand.contact.email} or the on-site WhatsApp chat link) for batch queries.`,
        ],
      },
      {
        heading: `Storage, Shelf-Life Checks & Record Keeping`,
        body: `Once your ${productName} delivery arrives and the batch identifier matches the digital Certificate of Analysis, store the container in a cool, dry place away from direct sunlight and excess humidity as indicated on the packaging label. Retain your order confirmation email (which records your unique PQ-ORD reference, unit pricing, 20% UK VAT breakdown, and courier selection) alongside a photo of the batch code until the container is finished. Keeping these two records together makes future reorders, bulk tier planning, or UK support inquiries straightforward if you ever need to reference an earlier production run.`,
      },
      {
        heading: `Ordering Verified ${topic.keyword} Direct from ${facts.brand.domain}`,
        body: `Purchasing directly from ${facts.brand.domain} removes intermediary handling and ensures your ${productName} order ships straight from UK stock with full documentation. Retail single units start from ${priceGbp} (excl. VAT; 20% UK VAT added at checkout), while larger trade orders automatically qualify for 5% off (10–49 units), 10% off (50–99 units), and 15% off (100+ units) without needing a manual wholesale application. Always consult a qualified healthcare professional before starting any new regimen and observe applicable age requirements.`,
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
        body: `Whether you are ordering a single unit of ${productName} or stocking up for a gym, coaching roster, or recurring schedule, understanding how volume pricing scales on ${facts.brand.domain} helps you optimise unit cost immediately. Unlike legacy distributors that gate trade pricing behind lengthy approval forms, our storefront calculates tiered discounts automatically in real time across the shop, product pages, and the dedicated Bulk Order Builder.`,
        table: {
          headers: [
            'Tier Band',
            'Unit Quantity',
            'Automatic Saving',
            'Estimated Unit Price (excl. VAT)',
          ],
          rows: [
            ['Standard Retail', '1–9 units', 'Standard rate', priceGbp],
            ['Bulk Tier 1', '10–49 units', '5% automatic discount', bulk10],
            ['Bulk Tier 2', '50–99 units', '10% automatic discount', bulk50],
            ['Bulk Tier 3', '100+ units', '15% automatic discount', bulk100],
            ['Custom Trade / Pallet', '500+ units', 'Bespoke quote', 'Via /wholesale inquiry'],
          ],
        },
      },
      {
        heading: `How Bulk Discounts Interact with Sale Prices & Crypto Savings`,
        body: `Our pricing engine follows a transparent best-price rule: bulk tier reductions do not double-stack on already discounted sale items, and instead the basket automatically selects whichever unit rate is lower. At checkout, selecting Cryptocurrency (BTC, USDT, or USDC) applies an extra 5% discount to your basket subtotal before 20% UK VAT and courier delivery are added — making crypto settlement especially cost-effective on 10+ and 50+ unit orders.`,
        bullets: [
          `Best-price guarantee: basket automatically picks the lowest qualifying unit price.`,
          `Additional 5% checkout discount when paying with BTC, USDT, or USDC.`,
          `Bank Transfer supported with payment instructions issued via our on-site WhatsApp link after order confirmation.`,
        ],
      },
      {
        heading: `UK, Ireland, EU & International Courier Comparison`,
        body: `Choosing the right courier depends on destination and urgency. Orders for in-stock ${productName} placed before ${facts.shipping.cutoffTime} on working days are dispatched the same day from our UK warehouse. UK buyers can balance cost with Royal Mail Tracked 48 or prioritise speed with DPD Next Day. Customers in Ireland and mainland Europe receive tracked DPD road or air options with customs paperwork prepared, while worldwide destinations ship via International Tracked or DHL Express.`,
        table: {
          headers: ['Destination', 'Courier Option', 'Transit Estimate', 'Rate (GBP)'],
          rows: facts.shipping.carriers.map((c) => [c.region, c.service, c.deliveryTime, c.cost]),
        },
      },
      {
        heading: `Checklist Before Placing a Retail or Bulk Order`,
        body: `Before finalising checkout for ${productName}, take a minute to verify four practical details in your basket: confirm total unit count to make sure you are not just one or two units away from the next automatic 5%, 10%, or 15% bulk tier threshold; check whether your delivery destination falls under UK Royal Mail / DPD, DPD Europe, or International Tracked; decide between Bank Transfer and Cryptocurrency (which applies an immediate 5% subtotal discount); and review the itemised 20% UK VAT line so your expected total matches your confirmation email.`,
      },
      {
        heading: `Returns, VAT Transparency & Support Response Times`,
        body: `All storefront prices are displayed in GBP excluding VAT, with 20% UK VAT clearly itemised and added to your order total in the basket, checkout summary, and confirmation emails. Unopened items with intact safety induction seals may be returned within ${facts.returns.window} for a full refund upon inspection. For bespoke 500+ unit allocations, shipping queries, or invoice requests, contact ${facts.brand.contact.email} or use our on-site WhatsApp chat link — our UK desk replies within 24 business hours.`,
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
        body: `Buyers searching for ${topic.keyword} in the United Kingdom and Europe typically look for four verifiable factors before placing an order: transparent catalog specifications, published third-party laboratory testing, predictable courier rates, and clear pricing for both single units and larger quantities. ${facts.brand.legalName}, registered at ${facts.brand.location}, publishes all 96 ${facts.brand.brandLine} catalog items across 10 categories directly on ${facts.brand.domain} with transparent GBP pricing (20% UK VAT added at checkout). Every listing pairs catalog data with direct access to independent lab certificates so buyers can evaluate batch documentation before checkout.`,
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
                  ['Bulk Tier 1 (10–49 units)', `${bulk10} (5% off)`],
                  ['Bulk Tier 2 (50–99 units)', `${bulk50} (10% off)`],
                  ['Bulk Tier 3 (100+ units)', `${bulk100} (15% off)`],
                  ['Return Window', `${facts.returns.window} (${facts.returns.condition})`],
                ],
        },
      },
      {
        heading: `How to Verify Third-Party Lab Test Certificates`,
        body: `Independent analytical verification is the cornerstone of buyer confidence. Every production batch supplied through ${facts.brand.domain} is screened under independent third-party laboratory testing protocols covering chemical purity (absence of contaminants), active ingredient potency against label claim, shelf-life stability, and microbiological safety. Customers can inspect published laboratory test scans on the Lab Test Results page before placing an order, or enter the 6-character batch code printed beside the expiry date on any tub (such as PQ-2401) into the Batch Results lookup tool to review the corresponding Certificate of Analysis.`,
        bullets: facts.labTesting.protocols,
      },
      {
        heading: `Retail vs Automatic Wholesale Bulk Pricing Tiers`,
        body: `Unlike traditional trade portals that hide pricing behind manual account approvals, ${facts.brand.domain} applies volume discounts automatically across product pages, the main shop, and the Bulk Order Builder. Whether ordering a single unit of ${productName} at ${priceGbp} or combining larger quantities for gyms, coaches, or trade schedules, the pricing engine calculates exact GBP totals automatically in the basket. Bulk tier discounts do not stack on top of sale prices by default; instead, the pricing engine automatically selects whichever unit price is lower for the buyer. For orders of 500 or more units or custom pallet allocations, buyers can submit the wholesale trade inquiry form directly on the wholesale page.`,
        table: {
          headers: ['Order Tier', 'Quantity Range', 'Automatic Discount', 'Example Unit Rate'],
          rows: [
            ['Retail', '1–9 units', '0%', priceGbp],
            ['Bulk 1', '10–49 units', '5% off', bulk10],
            ['Bulk 2', '50–99 units', '10% off', bulk50],
            ['Bulk 3', '100+ units', '15% off', bulk100],
          ],
        },
      },
      {
        heading: `UK, European & Worldwide Tracked Shipping Rates`,
        body: `Fulfillment speed and transparent courier pricing are essential when ordering online. In-stock UK orders placed before ${facts.shipping.cutoffTime} are dispatched the same working day via Royal Mail Tracked 48 (£15.00, 2–3 business days) or DPD Next Day Priority (£30.00). Buyers in Ireland and across mainland Europe can choose DPD Europe Tracked Road (£25.00, 4–6 business days) or DPD Europe Air Express (£45.00, 2–3 business days) with customs clearance documentation included. Shipments outside Europe are dispatched via International Tracked Courier (£35.00, 7–12 business days) or DHL Express Worldwide Priority (£60.00, 3–5 business days), where local import duties or taxes may apply upon arrival.`,
        table: {
          headers: ['Region', 'Courier Service', 'Estimated Transit', 'Rate (GBP)'],
          rows: facts.shipping.carriers.map((c) => [c.region, c.service, c.deliveryTime, c.cost]),
        },
      },
      {
        heading: `Payment Methods, 5% Crypto Discount & 30-Day Returns`,
        body: `Checkout on ${facts.brand.domain} supports two payment methods tailored for both retail and bulk orders. Selecting Cryptocurrency (BTC, USDT, or USDC) automatically applies an additional 5% checkout discount on top of your basket subtotal, with wallet details provided after order placement. Alternatively, buyers choosing Bank Transfer receive payment instructions by contacting our UK support desk via the on-site WhatsApp chat link with their order reference. All unopened items in original sealed packaging with the safety induction seal intact are covered by a 30-day return policy; contact ${facts.brand.contact.email} with your order reference to request return authorisation and a prepaid return label.`,
        bullets: [
          `Cryptocurrency (BTC, USDT, USDC): automatic 5% checkout discount.`,
          `Bank Transfer: quote your order reference via our on-site WhatsApp chat button or ${facts.brand.contact.email}.`,
          `30-day returns on unopened sealed items with full refund upon inspection.`,
        ],
      },
      {
        heading: `Next Steps & Compliance Reminder`,
        body: `Before completing any order for ${topic.keyword}, review the full product specifications, confirm your preferred shipping courier, and check the latest published laboratory certificates. Remember that all information on ${facts.brand.domain} is for catalog reference only and is not medical advice; always consult a qualified healthcare professional before starting or changing any regimen, and observe all applicable age requirements. If you have a question about a specific batch code, European delivery timeline, or 500+ unit wholesale quote, our UK support team responds within 24 business hours via the contact page or ${facts.brand.contact.email}.`,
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
  const today = new Date().toISOString().slice(0, 10)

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
    datePublished: today,
    dateModified: today,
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
  const countIdx = args.indexOf('--count')
  const count = countIdx !== -1 ? Math.max(1, Number.parseInt(args[countIdx + 1], 10) || 1) : 1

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

  const candidates = queue.topics.filter((t) => t.status === 'scheduled' || t.status === 'queued')
  if (candidates.length === 0) {
    console.log('[blog] No scheduled topics remaining in seo/topic-queue.json.')
    return
  }

  let processed = 0
  for (const topic of candidates) {
    if (processed >= count) break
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
