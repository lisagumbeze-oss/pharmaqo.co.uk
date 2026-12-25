import * as fs from 'node:fs'
import * as path from 'node:path'
import { Pool } from 'pg'

declare global {
  var __pharmaqoPgPool: Pool | undefined
  var __pharmaqoPgSchemaReady: Promise<void> | undefined
}

export interface StoreStorageStatus {
  mode: 'postgres' | 'file'
  configured: boolean
}

function resolveDatabaseUrlFromEnvFiles(): string {
  const candidates = [
    path.join(process.cwd(), '.env.local'),
    path.join(process.cwd(), '.env'),
    path.join(process.cwd(), '..', '..', '.env.local'),
    path.join(process.cwd(), '..', '..', '.env'),
  ]
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue
      const content = fs.readFileSync(filePath, 'utf-8')
      const match = content.match(
        /^(?:DATABASE_URL|POSTGRES_URL|DATABASE_URL_UNPOOLED|POSTGRES_URL_NON_POOLING)\s*=\s*(.+)$/m,
      )
      if (match && match[1]) {
        const cleaned = match[1].trim().replace(/^["']|["']$/g, '')
        if (cleaned) return cleaned
      }
    } catch {
      // Ignore unreadable env files
    }
  }
  return ''
}

export function getStoreDatabaseUrl(): string {
  const direct = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ''
  ).trim()
  if (direct) return direct
  return resolveDatabaseUrlFromEnvFiles()
}

export function getStoreStorageStatus(): StoreStorageStatus {
  const configured = Boolean(getStoreDatabaseUrl())
  return {
    mode: configured ? 'postgres' : 'file',
    configured,
  }
}

export function getPgPool(): Pool | null {
  const connectionString = getStoreDatabaseUrl()
  if (!connectionString) return null

  if (!globalThis.__pharmaqoPgPool) {
    const pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 25_000,
      keepAlive: true,
    })
    // Guard against unhandled idle client errors crashing or poisoning the pool
    pool.on('error', (err) => {
      console.error('[store-db] Idle pool error:', err.message)
    })
    globalThis.__pharmaqoPgPool = pool
  }
  return globalThis.__pharmaqoPgPool
}

export async function ensureStoreTables(pool: Pool): Promise<void> {
  if (!globalThis.__pharmaqoPgSchemaReady) {
    globalThis.__pharmaqoPgSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS storefront_settings (
          id TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS storefront_orders (
          id TEXT PRIMARY KEY,
          reference TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending_payment',
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_orders_created_at
          ON storefront_orders (created_at DESC);

        CREATE TABLE IF NOT EXISTS storefront_inquiries (
          id TEXT PRIMARY KEY,
          status TEXT NOT NULL DEFAULT 'new',
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_inquiries_created_at
          ON storefront_inquiries (created_at DESC);

        CREATE TABLE IF NOT EXISTS storefront_contact_messages (
          id TEXT PRIMARY KEY,
          reference TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'new',
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_contact_messages_created_at
          ON storefront_contact_messages (created_at DESC);

        CREATE TABLE IF NOT EXISTS storefront_newsletter_subscribers (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_newsletter_created_at
          ON storefront_newsletter_subscribers (created_at DESC);

        CREATE TABLE IF NOT EXISTS storefront_admin_notifications (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          read BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_notifications_created_at
          ON storefront_admin_notifications (created_at DESC);

        CREATE TABLE IF NOT EXISTS storefront_order_updates (
          id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL,
          type TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'sent',
          resend_email_id TEXT,
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_order_updates_order_id
          ON storefront_order_updates (order_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_storefront_order_updates_resend_id
          ON storefront_order_updates (resend_email_id);

        CREATE TABLE IF NOT EXISTS storefront_email_logs (
          id TEXT PRIMARY KEY,
          order_id TEXT,
          unique_event_key TEXT UNIQUE,
          status TEXT NOT NULL DEFAULT 'sent',
          resend_email_id TEXT,
          created_at TIMESTAMPTZ NOT NULL,
          payload JSONB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_storefront_email_logs_order_id
          ON storefront_email_logs (order_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_storefront_email_logs_resend_id
          ON storefront_email_logs (resend_email_id);
      `)
    })().catch((err) => {
      globalThis.__pharmaqoPgSchemaReady = undefined
      throw err
    })
  }
  await globalThis.__pharmaqoPgSchemaReady
}
