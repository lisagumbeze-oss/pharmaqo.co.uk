/* eslint-disable no-undef */
/**
 * ──────────────────────────────────────────────────────
 * Reversible PostgreSQL Migration for Wholesale Engine
 * Usage:
 *   node src/scripts/migrate-wholesale.js up
 *   node src/scripts/migrate-wholesale.js down
 * ──────────────────────────────────────────────────────
 */

const fs = require('fs')
const path = require('path')
const { Client } = require('pg')

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL) {
    return process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  }
  const envPath = path.resolve(__dirname, '../../.env')
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf-8')
    const unpooled = content.match(/^DATABASE_URL_UNPOOLED=(.+)$/m)
    if (unpooled && unpooled[1]) return unpooled[1].trim()
    const pooled = content.match(/^DATABASE_URL=(.+)$/m)
    if (pooled && pooled[1]) return pooled[1].trim()
  }
  throw new Error('DATABASE_URL or DATABASE_URL_UNPOOLED is not configured.')
}

async function up(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS wholesale_settings (
      id TEXT PRIMARY KEY,
      enabled BOOLEAN NOT NULL DEFAULT true,
      moq INTEGER NOT NULL DEFAULT 10,
      currency TEXT NOT NULL DEFAULT 'GBP',
      locale TEXT NOT NULL DEFAULT 'en-GB',
      stack_with_sale BOOLEAN NOT NULL DEFAULT false,
      stack_with_coupon BOOLEAN NOT NULL DEFAULT false,
      count_across_variants BOOLEAN NOT NULL DEFAULT true,
      tiers JSONB NOT NULL,
      category_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
      product_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
      notification_email TEXT NOT NULL DEFAULT 'hello@pharmaqo.co.uk',
      whatsapp_number TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  const defaultTiers = [
    { id: 'retail', label: 'Retail', minQty: 1, maxQty: 9, discountPercent: 0 },
    { id: 'bulk-1', label: 'Bulk 1', minQty: 10, maxQty: 49, discountPercent: 5 },
    { id: 'bulk-2', label: 'Bulk 2', minQty: 50, maxQty: 99, discountPercent: 10 },
    { id: 'bulk-3', label: 'Bulk 3', minQty: 100, maxQty: null, discountPercent: 15 },
  ]

  await client.query(
    `
      INSERT INTO wholesale_settings (id, tiers)
      VALUES ('default', $1::jsonb)
      ON CONFLICT (id) DO NOTHING;
    `,
    [JSON.stringify(defaultTiers)],
  )

  await client.query(`
    CREATE TABLE IF NOT EXISTS wholesale_inquiry (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      product_interest TEXT NOT NULL DEFAULT '',
      estimated_quantity INTEGER NOT NULL DEFAULT 10,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  await client.query(`
    CREATE TABLE IF NOT EXISTS wholesale_order (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL UNIQUE,
      customer_email TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      address_line1 TEXT NOT NULL,
      city TEXT NOT NULL,
      postcode TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'GB',
      delivery_method TEXT NOT NULL,
      delivery_cost_minor INTEGER NOT NULL,
      vat_minor INTEGER NOT NULL,
      retail_subtotal_minor INTEGER NOT NULL,
      subtotal_minor INTEGER NOT NULL,
      savings_minor INTEGER NOT NULL DEFAULT 0,
      total_minor INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'GBP',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  await client.query(`
    CREATE TABLE IF NOT EXISTS wholesale_order_line (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES wholesale_order(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      variant TEXT NOT NULL DEFAULT 'Standard',
      quantity INTEGER NOT NULL,
      unit_price_minor INTEGER NOT NULL,
      regular_unit_price_minor INTEGER NOT NULL,
      line_total_minor INTEGER NOT NULL,
      savings_minor INTEGER NOT NULL DEFAULT 0,
      tier_snapshot JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `)

  console.log('✅ Wholesale migration UP complete (settings seeded + tables verified).')
}

async function down(client) {
  await client.query('DROP TABLE IF EXISTS wholesale_order_line;')
  await client.query('DROP TABLE IF EXISTS wholesale_order;')
  await client.query('DROP TABLE IF EXISTS wholesale_inquiry;')
  await client.query('DROP TABLE IF EXISTS wholesale_settings;')
  console.log('↩️ Wholesale migration DOWN complete (tables dropped).')
}

async function main() {
  const direction = (process.argv[2] || 'up').toLowerCase()
  if (direction !== 'up' && direction !== 'down') {
    console.error('Usage: node migrate-wholesale.js [up|down]')
    process.exit(1)
  }

  const client = new Client({
    connectionString: loadDatabaseUrl(),
    keepAlive: true,
    connectionTimeoutMillis: 15000,
  })
  await client.connect()
  try {
    if (direction === 'up') {
      await up(client)
    } else {
      await down(client)
    }
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error('Migration error:', err.message)
  process.exit(1)
})
