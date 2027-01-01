/* global console, process */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const STOREFRONT_ROOT = path.resolve(import.meta.dirname, '..')
const REPO_ROOT = path.resolve(STOREFRONT_ROOT, '..', '..')
const SEO_DIR = path.join(STOREFRONT_ROOT, 'seo')
const CONFIG_PATH = path.join(SEO_DIR, 'price-cut.config.json')
const STOREFRONT_CATALOG_PATH = path.join(STOREFRONT_ROOT, 'src', 'lib', 'pharmaqo_catalog.json')
const BACKEND_CATALOG_PATH = path.join(
  REPO_ROOT,
  'apps',
  'backend',
  'src',
  'data',
  'pharmaqo_catalog.json',
)
const ADJUSTMENTS_PATH = path.join(SEO_DIR, 'price-adjustments.json')

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8')
}

function formatGbp(pence) {
  return `£${(pence / 100).toFixed(2)}`
}

function deriveFamilyKey(product) {
  const slug = String(product.slug || product.id || '').toLowerCase()
  const base = slug
    .replace(/-pharmaqo-labs?/g, '')
    .replace(/-pharmaqo/g, '')
    .replace(/-online-uk/g, '')
    .replace(/-amps?/g, '')
    .replace(/-inject/g, '')
    .replace(/-\d+(?:mg|mcg|iu|ml|tab|tabs|pills|g)(?:-\d+(?:mg|mcg|iu|ml|tab|tabs|pills|g))*/g, '')
    .replace(/-\d+tab\d+mg/g, '')
    .replace(/-\d+tabs?/g, '')
    .replace(/-\d+-\d+mg/g, '')
    .replace(/-x-\d+-pills/g, '')
    .replace(/-+/g, '-')
    .replace(/(^-|-$)/g, '')

  // Explicit family groupings for multi-strength or multi-form compounds
  if (base.startsWith('anavar')) return 'anavar'
  if (base.startsWith('winstrol')) return 'winstrol'
  if (base.startsWith('sustanon-250')) return 'sustanon-250'
  if (base.startsWith('testosterone-e-300') || base.startsWith('testosterone-e'))
    return 'testosterone-e'
  if (base.startsWith('trenbolone-e-200') || base.startsWith('trenbolone-e')) return 'trenbolone-e'
  if (base.startsWith('trenbolone-hex')) return 'trenbolone-hex'
  if (base.startsWith('trenbolone-ace') || base.startsWith('trenabolone-ace'))
    return 'trenbolone-ace'
  if (base.startsWith('masteron-p')) return 'masteron-p'
  if (base.startsWith('drostanolone-e')) return 'drostanolone-e'
  if (base.startsWith('qomatropin')) return 'qomatropin'
  if (base.startsWith('superdrol')) return 'superdrol'
  if (base.startsWith('igf1-')) return 'igf1'
  return base || slug
}

function deterministicUnit(seed, groupKey) {
  const digest = crypto.createHash('sha256').update(`${seed}:${groupKey}`).digest()
  // Use first 48 bits for uniform [0, 1) mapping
  const intVal = digest.readUIntBE(0, 6)
  return intVal / 2 ** 48
}

function pickPercent(config, groupKey) {
  const u = deterministicUnit(config.seed, groupKey)
  const steps = Math.round((u * (config.maxPercent - config.minPercent)) / config.stepPercent)
  const pct = config.minPercent + steps * config.stepPercent
  return Math.min(config.maxPercent, Math.max(config.minPercent, Number(pct.toFixed(2))))
}

function roundPriceWithGuardrails(originalMinor, targetPercent, config) {
  const rawNew = Math.round(originalMinor * (1 - targetPercent / 100))
  const minMinor = Math.round((config.minimumPrice || 0) * 100)
  const maxAllowedMinor = Math.floor(originalMinor * (1 - config.minPercent / 100))
  const minAllowedMinor = Math.ceil(originalMinor * (1 - config.maxPercent / 100))

  const endings = config.rounding?.endings || []
  const increment = config.rounding?.increment || 0

  let candidate = rawNew
  if (endings.length > 0 || increment > 0) {
    const candidates = []
    if (increment > 0) {
      candidates.push(Math.round(rawNew / increment) * increment)
      candidates.push(Math.floor(rawNew / increment) * increment)
      candidates.push(Math.ceil(rawNew / increment) * increment)
    }
    for (const ending of endings) {
      const suffixPence = Math.round(parseFloat(ending) * 100)
      if (!Number.isNaN(suffixPence) && suffixPence >= 0 && suffixPence < 100) {
        const basePounds = Math.floor(rawNew / 100) * 100
        candidates.push(basePounds + suffixPence)
        candidates.push(basePounds - 100 + suffixPence)
        candidates.push(basePounds + 100 + suffixPence)
      }
    }
    const valid = candidates
      .filter((c) => c > 0 && c >= minMinor && c <= maxAllowedMinor && c >= minAllowedMinor)
      .sort((a, b) => Math.abs(a - rawNew) - Math.abs(b - rawNew))
    if (valid.length > 0) {
      candidate = valid[0]
    }
  }

  if (candidate <= 0 || candidate < minMinor) {
    candidate = Math.max(1, minMinor, rawNew)
  }

  // Strictly enforce [minPercent, maxPercent] in integer minor units
  if (candidate > maxAllowedMinor && maxAllowedMinor >= minMinor && maxAllowedMinor > 0) {
    candidate = maxAllowedMinor
  } else if (candidate < minAllowedMinor && minAllowedMinor >= minMinor) {
    candidate = minAllowedMinor
  }

  const effectivePercent = Number((((originalMinor - candidate) / originalMinor) * 100).toFixed(2))
  return { newPriceMinor: candidate, effectivePercent }
}

function buildPlan(config, catalog, existingAdjustments) {
  const excludedCategories = new Set((config.excludeCategories || []).map((s) => s.toLowerCase()))
  const excludedProducts = new Set((config.excludeProducts || []).map((s) => s.toLowerCase()))

  // Map previously recorded original prices for idempotency
  const priorOriginalBySlug = new Map()
  if (existingAdjustments && Array.isArray(existingAdjustments.items)) {
    for (const item of existingAdjustments.items) {
      if (item.productId && typeof item.originalPrice === 'number') {
        priorOriginalBySlug.set(item.productId, item.originalPrice)
      }
    }
  }

  const rows = []
  for (const p of catalog.products) {
    const slug = p.slug
    const category = p.category_breadcrumb?.[0] || 'Uncategorized'
    const catSlug = category.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const currentMinor = p.price_gbp
    const originalMinor =
      typeof p.original_price_gbp === 'number'
        ? p.original_price_gbp
        : (priorOriginalBySlug.get(slug) ?? currentMinor)

    const flags = []
    if (!originalMinor || originalMinor <= 0) flags.push('invalid_price')
    if (excludedCategories.has(catSlug) || excludedCategories.has(category.toLowerCase())) {
      flags.push('excluded_category')
    }
    if (excludedProducts.has(slug.toLowerCase())) {
      flags.push('excluded_product')
    }
    if (p.priceAdjustmentId) {
      flags.push('already_adjusted')
    }

    const groupKey = config.groupBy === 'familyKey' ? deriveFamilyKey(p) : slug

    if (flags.some((f) => f !== 'already_adjusted')) {
      rows.push({
        slug,
        title: p.title,
        category,
        groupKey,
        originalMinor,
        currentMinor,
        targetPercent: 0,
        newMinor: currentMinor,
        effectivePercent: 0,
        marginBefore: null,
        marginAfter: null,
        status: 'skipped',
        flags,
      })
      continue
    }

    const targetPercent = pickPercent(config, groupKey)
    let { newPriceMinor, effectivePercent } = roundPriceWithGuardrails(
      originalMinor,
      targetPercent,
      config,
    )

    // Margin floor check when cost data exists
    const costMinor =
      typeof p.cost_gbp === 'number' ? p.cost_gbp : typeof p.cost === 'number' ? p.cost : null
    let marginBefore = null
    let marginAfter = null
    if (costMinor !== null && costMinor > 0) {
      marginBefore = Number((((originalMinor - costMinor) / originalMinor) * 100).toFixed(2))
      const floorPrice = Math.ceil(costMinor / (1 - config.marginFloorPercent / 100))
      if (newPriceMinor < floorPrice) {
        flags.push('margin_limited')
        if (floorPrice >= originalMinor) {
          rows.push({
            slug,
            title: p.title,
            category,
            groupKey,
            originalMinor,
            currentMinor,
            targetPercent,
            newMinor: originalMinor,
            effectivePercent: 0,
            marginBefore,
            marginAfter: marginBefore,
            status: 'skipped',
            flags,
          })
          continue
        }
        newPriceMinor = floorPrice
        effectivePercent = Number(
          (((originalMinor - newPriceMinor) / originalMinor) * 100).toFixed(2),
        )
      }
      marginAfter = Number((((newPriceMinor - costMinor) / newPriceMinor) * 100).toFixed(2))
    }

    rows.push({
      slug,
      title: p.title,
      category,
      groupKey,
      originalMinor,
      currentMinor,
      targetPercent,
      newMinor: newPriceMinor,
      effectivePercent,
      marginBefore,
      marginAfter,
      status: p.priceAdjustmentId ? 'already_adjusted' : 'changed',
      flags,
    })
  }

  return rows
}

function summarize(rows) {
  const changed = rows.filter((r) => r.status === 'changed' || r.status === 'already_adjusted')
  const skipped = rows.filter((r) => r.status === 'skipped')
  const marginLimited = rows.filter((r) => r.flags.includes('margin_limited'))
  const pcts = changed.map((r) => r.effectivePercent).sort((a, b) => a - b)
  const avg = pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : 0
  const median = pcts.length
    ? pcts.length % 2 === 1
      ? pcts[(pcts.length - 1) / 2]
      : (pcts[pcts.length / 2 - 1] + pcts[pcts.length / 2]) / 2
    : 0
  const totalBefore = rows.reduce((s, r) => s + r.originalMinor, 0)
  const totalAfter = rows.reduce((s, r) => s + r.newMinor, 0)

  const histogram = {}
  for (const r of changed) {
    const bucket = r.targetPercent.toFixed(1) + '%'
    histogram[bucket] = (histogram[bucket] || 0) + 1
  }

  const priceMap = new Map()
  for (const r of changed) {
    const key = `${r.category}::${r.newMinor}`
    if (!priceMap.has(key)) priceMap.set(key, [])
    priceMap.get(key).push(r.slug)
  }
  const collisions = [...priceMap.entries()]
    .filter(([, slugs]) => slugs.length > 1)
    .map(([key, slugs]) => ({ key, slugs }))

  return {
    totalProducts: rows.length,
    changedCount: rows.filter((r) => r.status === 'changed').length,
    alreadyAdjustedCount: rows.filter((r) => r.status === 'already_adjusted').length,
    skippedCount: skipped.length,
    marginLimitedCount: marginLimited.length,
    minEffectivePercent: pcts.length ? pcts[0] : 0,
    maxEffectivePercent: pcts.length ? pcts[pcts.length - 1] : 0,
    avgEffectivePercent: Number(avg.toFixed(2)),
    medianEffectivePercent: Number(median.toFixed(2)),
    totalCatalogBeforeMinor: totalBefore,
    totalCatalogAfterMinor: totalAfter,
    totalSavingsMinor: totalBefore - totalAfter,
    histogram,
    collisionsCount: collisions.length,
  }
}

function escapeCsv(val) {
  const s = String(val ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function runPreview() {
  const config = readJson(CONFIG_PATH)
  const catalog = readJson(STOREFRONT_CATALOG_PATH)
  const existingAdjustments = fs.existsSync(ADJUSTMENTS_PATH) ? readJson(ADJUSTMENTS_PATH) : null

  const rows = buildPlan(config, catalog, existingAdjustments)
  const stats = summarize(rows)
  const dateStr = new Date().toISOString().slice(0, 10)

  const csvPath = path.join(SEO_DIR, `price-cut-preview-${dateStr}.csv`)
  const header = [
    'slug',
    'title',
    'category',
    'familyKey',
    'oldPrice',
    'targetPercent',
    'newPrice',
    'effectivePercent',
    'marginBefore',
    'marginAfter',
    'status',
    'flags',
  ].join(',')

  const lines = rows.map((r) =>
    [
      r.slug,
      r.title,
      r.category,
      r.groupKey,
      formatGbp(r.originalMinor),
      `${r.targetPercent.toFixed(1)}%`,
      formatGbp(r.newMinor),
      `${r.effectivePercent.toFixed(2)}%`,
      r.marginBefore == null ? '' : `${r.marginBefore}%`,
      r.marginAfter == null ? '' : `${r.marginAfter}%`,
      r.status,
      r.flags.join('|'),
    ]
      .map(escapeCsv)
      .join(','),
  )

  fs.writeFileSync(csvPath, [header, ...lines].join('\n') + '\n', 'utf8')

  const htmlPath = path.join(SEO_DIR, `price-cut-preview-${dateStr}.html`)
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Catalog Price Cut Dry-Run Preview (${dateStr})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem; color: #111827; }
    h1 { margin-bottom: .25rem; }
    .meta { color: #4b5563; margin-bottom: 1.5rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
    .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: .9rem; background: #f9fafb; }
    .card .label { font-size: .78rem; color: #6b7280; text-transform: uppercase; }
    .card .val { font-size: 1.25rem; font-weight: 700; margin-top: .25rem; }
    table { width: 100%; border-collapse: collapse; font-size: .9rem; }
    th, td { border: 1px solid #e5e7eb; padding: .5rem .65rem; text-align: left; }
    th { background: #f3f4f6; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <h1>Catalog Price Cut Dry-Run Preview (GBP)</h1>
  <p class="meta">Date: ${dateStr} · Mode: ${config.mode} · Seed: <code>${config.seed}</code> · Range: ${config.minPercent}%–${config.maxPercent}% (step ${config.stepPercent}%)</p>
  <div class="grid">
    <div class="card"><div class="label">Products Changed</div><div class="val">${stats.changedCount} / ${stats.totalProducts}</div></div>
    <div class="card"><div class="label">Skipped</div><div class="val">${stats.skippedCount}</div></div>
    <div class="card"><div class="label">Avg / Median Cut</div><div class="val">${stats.avgEffectivePercent}% / ${stats.medianEffectivePercent}%</div></div>
    <div class="card"><div class="label">Min / Max Cut</div><div class="val">${stats.minEffectivePercent}% / ${stats.maxEffectivePercent}%</div></div>
    <div class="card"><div class="label">Catalog Value Before</div><div class="val">${formatGbp(stats.totalCatalogBeforeMinor)}</div></div>
    <div class="card"><div class="label">Catalog Value After</div><div class="val">${formatGbp(stats.totalCatalogAfterMinor)}</div></div>
  </div>
  <table>
    <thead>
      <tr><th>Product</th><th>Category</th><th>Family Key</th><th class="num">Old Price</th><th class="num">Target %</th><th class="num">New Price</th><th class="num">Effective %</th><th>Status</th></tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (r) =>
            `<tr><td>${r.title}</td><td>${r.category}</td><td><code>${r.groupKey}</code></td><td class="num">${formatGbp(r.originalMinor)}</td><td class="num">${r.targetPercent.toFixed(1)}%</td><td class="num">${formatGbp(r.newMinor)}</td><td class="num">${r.effectivePercent.toFixed(2)}%</td><td>${r.status}</td></tr>`,
        )
        .join('\n      ')}
    </tbody>
  </table>
</body>
</html>
`
  fs.writeFileSync(htmlPath, html, 'utf8')

  console.log(JSON.stringify({ csvPath, htmlPath, stats }, null, 2))
}

function runApply(args, requireConfirm = false) {
  if (requireConfirm && !args.includes('--confirm')) {
    console.error('Refusing to apply without --confirm flag. Run --dry-run first and confirm.')
    process.exit(1)
  }

  const config = readJson(CONFIG_PATH)
  const storefrontCatalog = readJson(STOREFRONT_CATALOG_PATH)
  const backendCatalog = fs.existsSync(BACKEND_CATALOG_PATH) ? readJson(BACKEND_CATALOG_PATH) : null
  const existingAdjustments = fs.existsSync(ADJUSTMENTS_PATH) ? readJson(ADJUSTMENTS_PATH) : null

  const alreadyApplied = storefrontCatalog.products.every((p) => Boolean(p.priceAdjustmentId))
  if (alreadyApplied) {
    console.log(
      'Idempotent no-op: all products are already adjusted under existing priceAdjustmentId.',
    )
    return
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const adjustmentId = `adj-${timestamp}`
  const backupPath = path.join(SEO_DIR, `price-backup-${timestamp}.json`)

  // Full backup snapshot before any mutation
  writeJson(backupPath, {
    adjustmentId,
    createdAt: new Date().toISOString(),
    seed: config.seed,
    mode: config.mode,
    currency: 'GBP',
    products: storefrontCatalog.products.map((p) => ({
      slug: p.slug,
      price_gbp: p.price_gbp,
      price_raw: p.price_raw,
      original_price_gbp: p.original_price_gbp ?? null,
      priceAdjustmentId: p.priceAdjustmentId ?? null,
    })),
  })

  const rows = buildPlan(config, storefrontCatalog, existingAdjustments)
  const rowBySlug = new Map(rows.map((r) => [r.slug, r]))

  const applyToCatalog = (catalog) => {
    for (const p of catalog.products) {
      const r = rowBySlug.get(p.slug)
      if (!r || r.status !== 'changed') continue
      p.original_price_gbp = r.originalMinor
      p.price_gbp = r.newMinor
      p.price_raw = formatGbp(r.newMinor)
      p.priceAdjustmentId = adjustmentId
    }
  }

  applyToCatalog(storefrontCatalog)
  writeJson(STOREFRONT_CATALOG_PATH, storefrontCatalog)
  if (backendCatalog) {
    applyToCatalog(backendCatalog)
    writeJson(BACKEND_CATALOG_PATH, backendCatalog)
  }

  const adjustmentsRecord = {
    adjustmentId,
    appliedAt: new Date().toISOString(),
    mode: config.mode,
    seedId: config.seed,
    backupPath,
    items: rows.map((r) => ({
      adjustmentId,
      productId: r.slug,
      variantId: r.slug,
      currency: 'GBP',
      originalPrice: r.originalMinor,
      percent: r.targetPercent,
      newPrice: r.newMinor,
      effectivePercent: r.effectivePercent,
      appliedAt: new Date().toISOString(),
      mode: config.mode,
      seedId: config.seed,
      status: r.status,
    })),
  }
  writeJson(ADJUSTMENTS_PATH, adjustmentsRecord)

  console.log(
    JSON.stringify(
      {
        adjustmentId,
        backupPath,
        adjustmentsPath: ADJUSTMENTS_PATH,
        stats: summarize(rows),
      },
      null,
      2,
    ),
  )
}

function runRollback(args) {
  const targetArg = args[0]
  let backupFile = null

  if (targetArg && fs.existsSync(targetArg)) {
    backupFile = { file: path.basename(targetArg), data: readJson(targetArg) }
  } else if (targetArg && fs.existsSync(path.join(SEO_DIR, targetArg))) {
    backupFile = { file: targetArg, data: readJson(path.join(SEO_DIR, targetArg)) }
  } else {
    const backups = fs
      .readdirSync(SEO_DIR)
      .filter((f) => f.startsWith('price-backup-') && f.endsWith('.json'))
      .sort()
      .reverse()

    for (const file of backups) {
      const data = readJson(path.join(SEO_DIR, file))
      if (!targetArg || data.adjustmentId === targetArg) {
        backupFile = { file, data }
        break
      }
    }
  }

  if (!backupFile) {
    console.error(`No matching backup found${targetArg ? ` for ${targetArg}` : ''}.`)
    process.exit(1)
  }

  const bySlug = new Map(backupFile.data.products.map((p) => [p.slug, p]))
  const restoreCatalog = (catalog) => {
    for (const p of catalog.products) {
      const snap = bySlug.get(p.slug)
      if (!snap) continue
      p.price_gbp = snap.price_gbp
      p.price_raw = snap.price_raw
      if (snap.original_price_gbp == null) {
        delete p.original_price_gbp
      } else {
        p.original_price_gbp = snap.original_price_gbp
      }
      if (snap.priceAdjustmentId == null) {
        delete p.priceAdjustmentId
      } else {
        p.priceAdjustmentId = snap.priceAdjustmentId
      }
    }
  }

  const storefrontCatalog = readJson(STOREFRONT_CATALOG_PATH)
  restoreCatalog(storefrontCatalog)
  writeJson(STOREFRONT_CATALOG_PATH, storefrontCatalog)

  if (fs.existsSync(BACKEND_CATALOG_PATH)) {
    const backendCatalog = readJson(BACKEND_CATALOG_PATH)
    restoreCatalog(backendCatalog)
    writeJson(BACKEND_CATALOG_PATH, backendCatalog)
  }

  console.log(
    JSON.stringify(
      {
        rolledBackAdjustmentId: backupFile.data.adjustmentId,
        restoredFrom: backupFile.file,
        productsRestored: bySlug.size,
      },
      null,
      2,
    ),
  )
}

const [, , cmd = '--dry-run', ...rest] = process.argv
if (cmd === '--dry-run' || cmd === 'preview') {
  runPreview()
} else if (cmd === '--apply') {
  runApply(rest, false)
} else if (cmd === 'apply') {
  runApply(rest, true)
} else if (cmd === '--rollback' || cmd === 'rollback') {
  runRollback(rest)
} else {
  console.error(
    `Unknown command: ${cmd}. Use --dry-run | --apply | --rollback <backupFile> (or preview | apply --confirm | rollback [adjustmentId])`,
  )
  process.exit(1)
}
