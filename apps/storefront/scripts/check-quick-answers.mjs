#!/usr/bin/env node
/* global process, console */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const MANIFEST_PATH = path.join(ROOT, 'seo', 'quick-answer-manifest.json')
const CSV_PATH = path.join(ROOT, 'seo', 'quick-answer-manifest.csv')
const CATALOG_PATH = path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json')

// Every qualifying page template or segment layout that MUST render <QuickAnswer
const REQUIRED_TEMPLATES = [
  'src/app/page.tsx',
  'src/app/shop/page.tsx',
  'src/app/wholesale/page.tsx',
  'src/app/lab-test/page.tsx',
  'src/app/batch-results/layout.tsx',
  'src/app/calculators/layout.tsx',
  'src/app/about/page.tsx',
  'src/app/shipping/page.tsx',
  'src/app/faq/layout.tsx',
  'src/app/contact/layout.tsx',
  'src/app/category/[slug]/page.tsx',
  'src/app/product/[handle]/page.tsx',
]

const FORBIDDEN_TEMPLATES = [
  'src/app/privacy/page.tsx',
  'src/app/terms/page.tsx',
  'src/app/cart/page.tsx',
  'src/app/checkout/page.tsx',
  'src/app/admin/page.tsx',
]

function main() {
  if (!fs.existsSync(MANIFEST_PATH) || !fs.existsSync(CSV_PATH)) {
    console.error(
      '[quickanswers:check] Missing manifest or CSV. Run `pnpm --filter storefront quickanswers:build` first.',
    )
    process.exit(1)
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'))
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'))
  const pages = manifest.pages || {}

  const errors = []
  const warnings = []

  // 1. Verify 100% inventory coverage (all static + categories + products + excluded)
  const expectedUrls = new Set([
    '/',
    '/shop',
    '/wholesale',
    '/lab-test',
    '/batch-results',
    '/calculators',
    '/about',
    '/shipping',
    '/faq',
    '/contact',
    '/privacy',
    '/terms',
    '/cart',
    '/checkout',
    '/admin',
    '/styleguide',
    ...catalog.meta.categories.map((c) => `/category/${c.slug}`),
    ...catalog.products.map((p) => `/product/${p.slug}`),
  ])

  for (const url of expectedUrls) {
    if (!pages[url]) {
      errors.push(`Missing URL in manifest: ${url}`)
    }
  }

  const seenQuestions = new Set()
  const seenAnswers = new Set()
  let doneCount = 0
  let excludedCount = 0

  for (const [url, entry] of Object.entries(pages)) {
    if (entry.status === 'excluded') {
      excludedCount += 1
      if (!entry.exclusionReason) {
        errors.push(`${url}: excluded without exclusionReason`)
      }
      continue
    }

    if (entry.status !== 'done') {
      errors.push(`${url}: invalid status "${entry.status}" (must be done or excluded)`)
      continue
    }

    doneCount += 1
    const q = String(entry.question || '').trim()
    const a = String(entry.answer || '').trim()
    const wc = a.split(/\s+/).filter(Boolean).length

    if (!q.endsWith('?')) {
      errors.push(`${url}: question must end with "?"`)
    }
    if (wc < 35 || wc > 75) {
      errors.push(`${url}: answer word count ${wc} outside allowed [35..75]`)
    } else if (wc < 40 || wc > 65) {
      warnings.push(`${url}: answer word count ${wc} slightly outside ideal [40..60]`)
    }
    if (a.includes('...') || a.includes('…')) {
      errors.push(`${url}: ellipsis/truncation detected in answer`)
    }
    if (a.includes('7447') || a.includes('7456')) {
      errors.push(`${url}: raw WhatsApp phone number leaked into answer text`)
    }
    if (/\b(100% genuine|guaranteed results|best in the world)\b/i.test(a)) {
      errors.push(`${url}: unproven superlative detected in answer`)
    }

    const normQ = q.toLowerCase()
    const normA = a.toLowerCase()
    if (seenQuestions.has(normQ)) {
      errors.push(`${url}: duplicate question "${q}"`)
    }
    if (seenAnswers.has(normA)) {
      errors.push(`${url}: duplicate answer detected`)
    }
    seenQuestions.add(normQ)
    seenAnswers.add(normA)

    if (!entry.link || !entry.link.href || !entry.link.anchor) {
      errors.push(`${url}: missing internal link metadata`)
    } else {
      if (entry.link.href === url) {
        errors.push(`${url}: self-link inside Quick Answer`)
      }
      if (!a.includes(entry.link.anchor)) {
        errors.push(`${url}: link anchor "${entry.link.anchor}" not found inside answer text`)
      }
    }
  }

  // 2. Build-time template gate: ensure every qualifying template mounts <QuickAnswer
  for (const rel of REQUIRED_TEMPLATES) {
    const full = path.join(ROOT, rel)
    if (!fs.existsSync(full)) {
      errors.push(`Required template missing: ${rel}`)
      continue
    }
    const src = fs.readFileSync(full, 'utf-8')
    if (!src.includes('<QuickAnswer')) {
      errors.push(`Build gate failed: ${rel} does not render <QuickAnswer />`)
    }
  }

  // 3. Ensure excluded legal/utility templates do NOT mount <QuickAnswer
  for (const rel of FORBIDDEN_TEMPLATES) {
    const full = path.join(ROOT, rel)
    if (!fs.existsSync(full)) continue
    const src = fs.readFileSync(full, 'utf-8')
    if (src.includes('<QuickAnswer')) {
      errors.push(`Excluded template ${rel} must not render <QuickAnswer />`)
    }
  }

  console.log(
    `[quickanswers:check] Audited ${Object.keys(pages).length} URLs (${doneCount} done, ${excludedCount} excluded, 100% mapped) | errors=${errors.length} | warnings=${warnings.length}`,
  )
  if (warnings.length > 0) {
    console.warn(
      '[quickanswers:check] Warnings (first 10):\n  - ' + warnings.slice(0, 10).join('\n  - '),
    )
  }
  if (errors.length > 0) {
    console.error('[quickanswers:check] Errors:\n  - ' + errors.join('\n  - '))
    process.exit(1)
  }
}

main()
