/* eslint-disable no-undef, no-empty */
/**
 * ──────────────────────────────────────────────────────
 * Direct PostgreSQL Product Seeder for Medusa v2
 * Imports all 96 Pharmaqo Labs products into Neon PostgreSQL
 * Uses autocommit (no BEGIN/COMMIT) to avoid Neon pooler ECONNRESET
 * ──────────────────────────────────────────────────────
 */

const { Client } = require('pg')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

function genId(prefix) {
  return `${prefix}_${crypto.randomBytes(13).toString('hex').slice(0, 26)}`
}

function cleanTitle(raw) {
  return raw
    .replace(/\s*[–-]\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?|PHARMAQO\s*LABS?)\s*$/i, '')
    .replace(/\s*\|\s*(Pharmaqo\s*Labs?|PharmaQo\s*Labs?)\s*$/i, '')
    .trim()
}

function buildDescription(product) {
  const lines = []
  if (product.short_description && product.short_description !== 'Category') {
    lines.push(product.short_description)
    lines.push('')
  }
  for (const spec of product.specs || []) {
    if (!['Product Name', 'Manufacturer Information'].includes(spec.key)) {
      lines.push(`${spec.key}: ${spec.value.replace(/\n+/g, ', ')}`)
    }
  }
  return lines.join('\n').trim() || cleanTitle(product.title)
}

function specsToMetadata(specs) {
  const meta = {}
  for (const s of specs || []) {
    const key = s.key
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/(^_|_$)/g, '')
    if (key && s.value) {
      meta[key] = s.value
    }
  }
  return meta
}

async function main() {
  console.log('═══════════════════════════════════════════')
  console.log('  Direct Pharmaqo Labs Database Seeder')
  console.log('═══════════════════════════════════════════')

  const catalogPath = path.resolve(__dirname, '..', 'data', 'pharmaqo_catalog.json')
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'))
  console.log(
    `📁 Loaded catalog: ${catalog.products.length} products, ${catalog.meta.categories.length} categories`,
  )

  // Use UNPOOLED connection (direct) to avoid PgBouncer issues
  const client = new Client({
    connectionString:
      'postgresql://neondb_owner:npg_rjOEWpKv5F6R@ep-square-resonance-b7x4707j.c-13.us-east-1.aws.neon.tech/neondb?sslmode=require',
    keepAlive: true,
    connectionTimeoutMillis: 15000,
    query_timeout: 30000,
  })

  await client.connect()
  console.log('🔌 Connected to Neon PostgreSQL (unpooled/direct)')

  // 1. Get sales channel
  const scRes = await client.query('SELECT id FROM sales_channel LIMIT 1')
  const salesChannelId = scRes.rows[0].id
  console.log(`📺 Sales Channel ID: ${salesChannelId}`)

  // 2. Map & create any missing categories by handle
  const now = new Date().toISOString()
  const catMap = {}
  const catRes = await client.query('SELECT id, handle FROM product_category')
  for (const row of catRes.rows) {
    catMap[row.handle] = row.id
  }

  let nextRank = catRes.rows.length
  for (const c of catalog.meta.categories) {
    if (!catMap[c.slug]) {
      const catId = genId('pcat')
      await client.query(
        `
        INSERT INTO product_category (
          id, name, description, handle, mpath, is_active, is_internal, rank, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT DO NOTHING
      `,
        [
          catId,
          c.name,
          `Official Pharmaqo Labs ${c.name}`,
          c.slug,
          catId,
          true,
          false,
          c.slug === 'pharmagrade' ? 0 : nextRank++,
          now,
          now,
        ],
      )
      catMap[c.slug] = catId
      console.log(`➕ Created category in DB: ${c.name} (${c.slug}) => ${catId}`)
    }
  }

  console.log(
    `📁 Categories in DB: ${Object.keys(catMap).length} — [${Object.keys(catMap).join(', ')}]`,
  )

  // Build name→slug for matching breadcrumbs
  const catNameToSlug = {}
  for (const c of catalog.meta.categories) {
    catNameToSlug[c.name] = c.slug
  }

  // 3. Import each product (autocommit, no BEGIN/COMMIT)
  let created = 0
  let skipped = 0
  let errors = 0

  for (let i = 0; i < catalog.products.length; i++) {
    const p = catalog.products[i]

    // Check if product already exists
    const existing = await client.query('SELECT id FROM product WHERE handle = $1', [p.slug])
    if (existing.rows.length > 0) {
      skipped++
      continue
    }

    const productId = genId('prod')
    const variantId = genId('variant')
    const priceSetId = genId('pset')
    const priceId = genId('price')
    const pscId = genId('psc')
    const pvpSetId = genId('pvpset')

    const title = cleanTitle(p.title)
    const desc = buildDescription(p)
    const metadata = JSON.stringify({
      ...specsToMetadata(p.specs),
      brand: 'Pharmaqo Labs',
      source_url: p.url,
      images: p.images || [],
    })

    const priceAmount = (p.price_gbp / 100).toFixed(2)

    try {
      // 1. Insert product (autocommit)
      await client.query(
        `
        INSERT INTO product (
          id, title, handle, description, status, thumbnail,
          is_giftcard, discountable, metadata, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      `,
        [
          productId,
          title,
          p.slug,
          desc,
          'published',
          p.thumbnail || (p.images && p.images[0]) || '',
          false,
          true,
          metadata,
          now,
          now,
        ],
      )

      // 2. Insert variant (autocommit)
      await client.query(
        `
        INSERT INTO product_variant (
          id, title, sku, manage_inventory, allow_backorder,
          product_id, variant_rank, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
        [variantId, 'Standard', p.slug, false, false, productId, 0, now, now],
      )

      // 3. Insert price_set (autocommit)
      await client.query(
        `
        INSERT INTO price_set (id, created_at, updated_at)
        VALUES ($1, $2, $3)
      `,
        [priceSetId, now, now],
      )

      // 4. Link variant → price_set (autocommit)
      await client.query(
        `
        INSERT INTO product_variant_price_set (id, variant_id, price_set_id, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5)
      `,
        [pvpSetId, variantId, priceSetId, now, now],
      )

      // 5. Insert price (autocommit)
      await client.query(
        `
        INSERT INTO price (
          id, price_set_id, currency_code, amount, raw_amount,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
        [priceId, priceSetId, 'gbp', priceAmount, JSON.stringify({ value: priceAmount }), now, now],
      )

      // 6. Link to categories (autocommit)
      for (const breadcrumb of p.category_breadcrumb) {
        const catSlug = (catNameToSlug[breadcrumb] || breadcrumb)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')
        const catId = catMap[catSlug]
        if (catId) {
          await client.query(
            `
            INSERT INTO product_category_product (product_id, product_category_id)
            VALUES ($1, $2)
            ON CONFLICT DO NOTHING
          `,
            [productId, catId],
          )
        }
      }

      // 7. Link to sales channel (autocommit)
      await client.query(
        `
        INSERT INTO product_sales_channel (id, product_id, sales_channel_id, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT DO NOTHING
      `,
        [pscId, productId, salesChannelId, now, now],
      )

      created++
      console.log(
        `  [${created + skipped}/${catalog.products.length}] 📦 ${title} — £${priceAmount}`,
      )
    } catch (err) {
      errors++
      console.error(
        `  ❌ [${created + skipped + errors}/${catalog.products.length}] Failed: ${p.title} — ${err.message}`,
      )
      // Try to clean up partial inserts (best-effort, autocommit)
      try {
        await client.query('DELETE FROM product_sales_channel WHERE product_id = $1', [productId])
      } catch {}
      try {
        await client.query('DELETE FROM product_category_product WHERE product_id = $1', [
          productId,
        ])
      } catch {}
      try {
        await client.query('DELETE FROM price WHERE price_set_id = $1', [priceSetId])
      } catch {}
      try {
        await client.query('DELETE FROM product_variant_price_set WHERE variant_id = $1', [
          variantId,
        ])
      } catch {}
      try {
        await client.query('DELETE FROM price_set WHERE id = $1', [priceSetId])
      } catch {}
      try {
        await client.query('DELETE FROM product_variant WHERE id = $1', [variantId])
      } catch {}
      try {
        await client.query('DELETE FROM product WHERE id = $1', [productId])
      } catch {}
    }
  }

  console.log('\n═══════════════════════════════════════════')
  console.log(`  ✅ Successfully created: ${created}`)
  console.log(`  ⏭️  Skipped (existing): ${skipped}`)
  console.log(`  ❌ Errors: ${errors}`)
  console.log('═══════════════════════════════════════════')

  // Verify final counts
  const finalProduct = await client.query('SELECT count(*) FROM product')
  const finalVariant = await client.query('SELECT count(*) FROM product_variant')
  const finalPrice = await client.query('SELECT count(*) FROM price')
  const finalPSC = await client.query('SELECT count(*) FROM product_sales_channel')
  const finalPCP = await client.query('SELECT count(*) FROM product_category_product')

  console.log(`\n📊 Final database counts:`)
  console.log(`   Products: ${finalProduct.rows[0].count}`)
  console.log(`   Variants: ${finalVariant.rows[0].count}`)
  console.log(`   Prices: ${finalPrice.rows[0].count}`)
  console.log(`   Product↔SalesChannel: ${finalPSC.rows[0].count}`)
  console.log(`   Product↔Category: ${finalPCP.rows[0].count}`)

  await client.end()
}

main().catch((err) => {
  console.error('Fatal error:', err)
  process.exit(1)
})
