#!/usr/bin/env node
/* global process, console */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PLAN_PATH = path.join(ROOT, 'seo', 'question-plan.json')
const QUESTIONS_PATH = path.join(ROOT, 'seo', 'questions.json')
const CATALOG_PATH = path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json')

function main() {
  if (!fs.existsSync(PLAN_PATH)) {
    console.error('[questions:check] Missing seo/question-plan.json. Run questions:build first.')
    process.exit(1)
  }

  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf-8'))
  const bank = JSON.parse(fs.readFileSync(QUESTIONS_PATH, 'utf-8'))
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'))

  const needsFactIds = new Set(bank.questions.filter((q) => q.status !== 'ready').map((q) => q.id))

  const validPaths = new Set([
    '/',
    '/shop',
    '/wholesale',
    '/shipping',
    '/about',
    '/contact',
    '/lab-test',
    '/batch-results',
    '/faq',
    '/calculators',
    '/privacy',
    '/terms',
  ])
  for (const c of catalog.meta.categories) validPaths.add(`/category/${c.slug}`)
  for (const p of catalog.products) validPaths.add(`/product/${p.slug}`)

  const errors = []
  const answerTexts = new Map()
  const productSigCounts = new Map()

  for (const [pagePath, entry] of Object.entries(plan.pages || {})) {
    const count = entry.faqs?.length || 0

    // 1. Range checks
    if (entry.pageType === 'product' && (count < 4 || count > 8)) {
      errors.push(`${pagePath}: expected 4-8 product FAQs, got ${count}`)
    }
    if (entry.pageType === 'category' && (count < 5 || count > 10)) {
      errors.push(`${pagePath}: expected 5-10 category FAQs, got ${count}`)
    }
    if (!['product', 'category'].includes(entry.pageType) && (count < 3 || count > 8)) {
      errors.push(`${pagePath}: expected 3-8 sitewide FAQs, got ${count}`)
    }

    // 2. Accuracy & needs-fact checks
    for (const faq of entry.faqs || []) {
      if (needsFactIds.has(faq.id)) {
        errors.push(`${pagePath}: published needs-fact question ${faq.id}`)
      }
      if (!faq.answerSource) {
        errors.push(`${pagePath}: FAQ ${faq.id} missing answerSource`)
      }
      if (!faq.question || !faq.answer || faq.answer.length < 40) {
        errors.push(`${pagePath}: FAQ ${faq.id} has empty or too-short answer`)
      }
      if (faq.question.includes('{') || faq.answer.includes('{')) {
        errors.push(`${pagePath}: FAQ ${faq.id} has unresolved placeholder`)
      }
      for (const link of faq.links || []) {
        const cleanHref = String(link.href || '')
          .split('?')[0]
          .split('#')[0]
        if (!validPaths.has(cleanHref)) {
          errors.push(`${pagePath}: FAQ ${faq.id} has broken internal link ${link.href}`)
        }
      }

      // Track verbatim answer reuse across product pages
      if (entry.pageType === 'product') {
        const prev = answerTexts.get(faq.answer)
        if (prev && prev !== pagePath) {
          errors.push(`${pagePath}: duplicate verbatim answer also used on ${prev} (${faq.id})`)
        } else {
          answerTexts.set(faq.answer, pagePath)
        }
      }
    }

    if (entry.pageType === 'product') {
      const sig = (entry.faqs || []).map((f) => f.id).join(',')
      productSigCounts.set(sig, (productSigCounts.get(sig) || 0) + 1)
    }
  }

  if (errors.length > 0) {
    console.error(`[questions:check] FAILED with ${errors.length} error(s):`)
    for (const err of errors.slice(0, 20)) console.error(`  - ${err}`)
    process.exit(1)
  }

  console.log(
    `[questions:check] PASSED: ${Object.keys(plan.pages).length} pages, ${plan.stats.totalRenderedFaqs} FAQs, 0 needs-fact leaks, 0 broken links, 0 verbatim duplicate product answers, ${productSigCounts.size} distinct product FAQ combinations.`,
  )
}

main()
