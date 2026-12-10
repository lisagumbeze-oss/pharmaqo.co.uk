#!/usr/bin/env node
/* global process, console, fetch, AbortSignal */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PLAN_PATH = path.join(ROOT, 'seo', 'link-plan.json')
const OUTBOUND_PATH = path.join(ROOT, 'seo', 'outbound-sources.json')

const CHECK_OUTBOUND = process.argv.includes('--check-outbound')

// Core pages linked sitewide from Header + Footer navigation
const CORE_NAV_PAGES = new Set([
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
  '/category/injectable-steroids',
  '/category/oral-steroids',
  '/category/bundle-deals',
])

async function main() {
  if (!fs.existsSync(PLAN_PATH)) {
    console.error(
      '[links:check] Missing seo/link-plan.json. Run `pnpm --filter storefront links:build` first.',
    )
    process.exit(1)
  }

  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf-8'))
  const outboundConfig = JSON.parse(fs.readFileSync(OUTBOUND_PATH, 'utf-8'))
  const excluded = new Set(plan.excludedPaths || [])
  const pages = plan.pages || {}
  const allPaths = Object.keys(pages)
  const validPathSet = new Set(allPaths)

  const errors = []
  const warnings = []

  const inboundCount = new Map()
  for (const p of allPaths) inboundCount.set(p, 0)

  // Sitewide nav/footer counts toward reachability & baseline inbound for core pages
  // Catalog/category pages also render product cards linking to all products in their category
  const catalog = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'src', 'lib', 'pharmaqo_catalog.json'), 'utf-8'),
  )
  const adj = new Map()
  for (const p of allPaths) adj.set(p, new Set())

  // Add core nav links from every page
  for (const p of allPaths) {
    for (const core of CORE_NAV_PAGES) {
      if (core !== p && validPathSet.has(core)) {
        adj.get(p).add(core)
      }
    }
  }
  // Shop lists all products and categories; categories list all their products
  for (const c of catalog.meta.categories) {
    const catPath = `/category/${c.slug}`
    if (validPathSet.has(catPath)) {
      adj.get('/shop')?.add(catPath)
      adj.get('/')?.add(catPath)
      inboundCount.set(catPath, (inboundCount.get(catPath) || 0) + 2)
    }
  }
  for (const prod of catalog.products) {
    const prodPath = `/product/${prod.slug}`
    const catSlug = String(prod.category_breadcrumb?.[0] || 'Injectable Steroids')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
    const catPath = `/category/${catSlug}`
    if (validPathSet.has(prodPath)) {
      adj.get('/shop')?.add(prodPath)
      adj.get(catPath)?.add(prodPath)
      inboundCount.set(prodPath, (inboundCount.get(prodPath) || 0) + 2)
    }
  }

  // Track anchor distribution & cannibalization
  const anchorToTargets = new Map()
  const targetAnchorStats = new Map()

  for (const [pagePath, entry] of Object.entries(pages)) {
    const contextual = entry.contextualLinks || []
    const related = entry.relatedLinks || []
    const outbound = entry.outboundLinks || []

    if (contextual.length > 15) {
      errors.push(`${pagePath}: contextualLinks=${contextual.length} exceeds cap 15`)
    }
    if (related.length < 3 || related.length > 6) {
      errors.push(`${pagePath}: relatedLinks=${related.length} outside [3..6]`)
    }
    if (outbound.length < 2 || outbound.length > 3) {
      errors.push(`${pagePath}: outboundLinks=${outbound.length} outside strict [2..3]`)
    }

    const seenTargets = new Set()
    for (const link of [...contextual, ...related]) {
      if (link.href === pagePath) {
        errors.push(`${pagePath}: self-link detected`)
      }
      if (excluded.has(link.href)) {
        errors.push(`${pagePath}: links to excluded/noindex path ${link.href}`)
      }
      if (!validPathSet.has(link.href)) {
        errors.push(`${pagePath}: links to unknown/non-canonical path ${link.href}`)
      }
      if (seenTargets.has(link.href)) {
        errors.push(`${pagePath}: duplicate target ${link.href}`)
      }
      seenTargets.add(link.href)
      adj.get(pagePath)?.add(link.href)
      inboundCount.set(link.href, (inboundCount.get(link.href) || 0) + 1)

      const normAnchor = link.anchor.trim().toLowerCase()
      if (!anchorToTargets.has(normAnchor)) anchorToTargets.set(normAnchor, new Set())
      anchorToTargets.get(normAnchor).add(link.href)

      if (!targetAnchorStats.has(link.href)) {
        targetAnchorStats.set(link.href, { total: 0, primary: 0, variant: 0 })
      }
      const st = targetAnchorStats.get(link.href)
      st.total += 1
      if (link.anchorType === 'primary') st.primary += 1
      else st.variant += 1
    }
  }

  // Check cannibalization (same exact anchor pointing to >1 URL)
  for (const [anchor, targets] of anchorToTargets.entries()) {
    if (targets.size > 1) {
      errors.push(`Anchor cannibalization: "${anchor}" points to ${[...targets].join(', ')}`)
    }
  }

  // Check anchor over-optimization (>55% exact primary when total >= 4)
  for (const [target, st] of targetAnchorStats.entries()) {
    if (st.total >= 4 && st.primary / st.total > 0.55) {
      warnings.push(
        `High exact-anchor ratio on ${target}: ${st.primary}/${st.total} (${Math.round((st.primary / st.total) * 100)}%)`,
      )
    }
  }

  // Check orphans (every indexable page must have >= 3 inbound internal links)
  const orphans = []
  for (const p of allPaths) {
    const coreBonus = CORE_NAV_PAGES.has(p) ? allPaths.length - 1 : 0
    const totalInbound = (inboundCount.get(p) || 0) + coreBonus
    if (totalInbound < 3) {
      orphans.push(`${p} (${totalInbound} inbound)`)
    }
  }
  if (orphans.length > 0) {
    errors.push(`Pages with < 3 inbound internal links: ${orphans.slice(0, 10).join(', ')}`)
  }

  // BFS reachability from homepage `/` (must be <= 3 clicks)
  const dist = new Map([['/', 0]])
  const queue = ['/']
  while (queue.length > 0) {
    const cur = queue.shift()
    const d = dist.get(cur)
    for (const nxt of adj.get(cur) || []) {
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1)
        queue.push(nxt)
      }
    }
  }

  let maxDepth = 0
  for (const p of allPaths) {
    const d = dist.get(p)
    if (d === undefined) {
      errors.push(`Unreachable from homepage: ${p}`)
    } else {
      if (d > maxDepth) maxDepth = d
      if (d > 3) errors.push(`Click depth > 3 from homepage: ${p} (depth=${d})`)
    }
  }

  // Optional live outbound URL check
  if (CHECK_OUTBOUND) {
    for (const src of outboundConfig.sources || []) {
      try {
        const res = await fetch(src.url, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(8000),
          headers: { 'User-Agent': 'Mozilla/5.0' },
        })
        if (res.status !== 200) {
          errors.push(`Outbound source ${src.id} (${src.url}) returned HTTP ${res.status}`)
        }
      } catch (err) {
        errors.push(`Outbound source ${src.id} (${src.url}) failed: ${err.message}`)
      }
    }
  }

  console.log(
    `[links:check] Audited ${allPaths.length} indexable pages | maxClickDepthFromHome=${maxDepth} | orphans=${orphans.length} | errors=${errors.length} | warnings=${warnings.length}`,
  )
  if (warnings.length > 0) {
    console.warn('[links:check] Warnings:\n  - ' + warnings.join('\n  - '))
  }
  if (errors.length > 0) {
    console.error('[links:check] Errors:\n  - ' + errors.join('\n  - '))
    process.exit(1)
  }
}

main()
