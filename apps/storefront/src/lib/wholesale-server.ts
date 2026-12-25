import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import crypto from 'node:crypto'
import {
  defaultWholesaleConfig,
  type WholesaleConfig,
  type WholesaleTierRule,
  type WholesaleCategoryRule,
  type WholesaleProductOverride,
} from '@pharmaqo/config'
import type { OrderLineTierSnapshot, WholesalePricingConfig } from '@pharmaqo/calculators'
import { products, getProductByHandle } from './data'
import { getShippingDetails } from './countries'
import {
  MIN_ORDER_SUBTOTAL_MINOR,
  getStorefrontWholesaleConfig,
  priceStorefrontCart,
  resolveVariantBasePriceMinor,
  formatWholesalePrice,
} from './wholesale'
import {
  ensureStoreTables,
  getPgPool,
  getStoreStorageStatus,
  type StoreStorageStatus,
} from './store-db'
import {
  getAdminNotificationEmail,
  sendDualNotifications,
  sendResendEmail,
  type DualEmailDeliveryResult,
  type EmailDeliveryResult,
} from './email-service'
import {
  buildContactAdminEmail,
  buildContactCustomerEmail,
  buildNewsletterAdminEmail,
  buildNewsletterCustomerEmail,
  buildOrderAdminEmail,
  buildOrderCustomerEmail,
  buildOrderStatusCustomerEmail,
  buildWholesaleInquiryAdminEmail,
  buildWholesaleInquiryCustomerEmail,
  buildWholesaleInvoiceAdminEmail,
  buildWholesaleInvoiceCustomerEmail,
} from './email-templates'
import {
  buildWholesaleInvoiceData,
  buildWholesaleInvoicePdfBytes,
  formatInvoiceCurrency,
  type WholesaleInvoiceData,
} from './wholesale-invoice'
import {
  buildSocialProofFeed,
  getDefaultSocialProofConfig,
  sanitizeSocialProofConfig,
  type SocialProofConfig,
  type SocialProofFeedResult,
} from './social-proof'
import { evaluateSeasonalPromo, resolveShippingCostWithPromo } from './promo'

export interface WholesaleInquiryRecord {
  id: string
  name: string
  email: string
  phone: string
  productInterest: string
  estimatedQuantity: number
  message: string
  status: 'new' | 'contacted' | 'quoted' | 'closed'
  createdAt: string
}

export interface WholesaleOrderLineRecord {
  productId: string
  productName: string
  variant: string
  quantity: number
  unitPriceMinor: number
  regularUnitPriceMinor: number
  lineTotalMinor: number
  savingsMinor: number
  tierSnapshot: OrderLineTierSnapshot
}

export type OrderStatus = 'pending_payment' | 'paid' | 'processing' | 'shipped' | 'cancelled'

export interface OrderShipmentRecord {
  carrier: string
  trackingNumber: string
  trackingUrl?: string
  shippedDate?: string
  estimatedDelivery?: string
  shippedItemKeys?: string[]
  pickupLocation?: string
  pickupHours?: string
  delayReason?: string
  updatedAt: string
}

export interface OrderPaymentInstructionsRecord {
  paymentMethod: string
  bankName?: string
  accountName?: string
  accountNumber?: string
  sortCodeOrIban?: string
  paymentReference: string
  dueDate?: string
  instructions?: string
  sentAt: string
}

export interface WholesaleOrderRecord {
  id: string
  reference: string
  status?: OrderStatus
  customerEmail: string
  customerName: string
  customerPhone: string
  addressLine1: string
  city: string
  postcode: string
  country: string
  deliveryMethod: 'standard' | 'express'
  paymentMethod: 'bank_transfer' | 'crypto'
  deliveryCostMinor: number
  vatMinor: number
  retailSubtotalMinor: number
  subtotalMinor: number
  promoDiscountMinor?: number
  promoLabel?: string
  promoCampaignId?: string
  cryptoDiscountMinor: number
  savingsMinor: number
  totalMinor: number
  currency: string
  lines: WholesaleOrderLineRecord[]
  socialProofOptOut?: boolean
  shipment?: OrderShipmentRecord
  paymentInstructionsSent?: OrderPaymentInstructionsRecord
  emailBounced?: boolean
  emailBounceReason?: string
  createdAt: string
}

export interface ContactMessageRecord {
  id: string
  reference: string
  name: string
  email: string
  subject: string
  message: string
  status: 'new' | 'replied' | 'closed'
  createdAt: string
}

export interface NewsletterSubscriberRecord {
  id: string
  email: string
  source: string
  status: 'subscribed'
  createdAt: string
}

export type AdminNotificationType = 'order' | 'inquiry' | 'contact' | 'newsletter'

export interface AdminNotificationRecord {
  id: string
  type: AdminNotificationType
  title: string
  summary: string
  reference: string
  targetTab: 'orders' | 'inquiries' | 'messages'
  read: boolean
  emailDelivery?: {
    customerSent: boolean
    adminSent: boolean
    customerError?: string
    adminError?: string
  }
  createdAt: string
}

interface WholesaleStoreData {
  settings: WholesaleConfig
  inquiries: WholesaleInquiryRecord[]
  orders: WholesaleOrderRecord[]
  contactMessages: ContactMessageRecord[]
  newsletterSubscribers: NewsletterSubscriberRecord[]
  notifications: AdminNotificationRecord[]
}

function getDefaultStoreData(): WholesaleStoreData {
  return {
    settings: { ...defaultWholesaleConfig },
    inquiries: [],
    orders: [],
    contactMessages: [],
    newsletterSubscribers: [],
    notifications: [],
  }
}

function getStoreFilePath(): string {
  const storefrontSubdir = path.join(process.cwd(), 'apps', 'storefront')
  const baseDir = fs.existsSync(storefrontSubdir) ? storefrontSubdir : process.cwd()
  const cwdCandidate = path.join(baseDir, '.data', 'wholesale-store.json')
  try {
    const dir = path.dirname(cwdCandidate)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    return cwdCandidate
  } catch {
    return path.join(os.tmpdir(), 'pharmaqo-wholesale-store.json')
  }
}

function readFileStore(): WholesaleStoreData {
  try {
    const filePath = getStoreFilePath()
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<WholesaleStoreData>
      return {
        settings: {
          ...defaultWholesaleConfig,
          ...(parsed.settings || {}),
          tiers:
            parsed.settings?.tiers && parsed.settings.tiers.length > 0
              ? parsed.settings.tiers
              : defaultWholesaleConfig.tiers,
        },
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
        newsletterSubscribers: Array.isArray(parsed.newsletterSubscribers)
          ? parsed.newsletterSubscribers
          : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      }
    }
  } catch {
    // Fallback to empty store
  }
  return getDefaultStoreData()
}

function writeFileStore(next: WholesaleStoreData): void {
  try {
    const filePath = getStoreFilePath()
    fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf-8')
  } catch {
    // Ignore read-only filesystem errors
  }
}

function isTransientPgError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase()
  return (
    msg.includes('timeout') ||
    msg.includes('econnreset') ||
    msg.includes('terminated unexpectedly') ||
    msg.includes('connection ended') ||
    msg.includes('57p01') ||
    msg.includes('etimedout')
  )
}

async function withPg<T>(
  fn: (pool: NonNullable<ReturnType<typeof getPgPool>>) => Promise<T>,
  fallback: () => T | Promise<T>,
): Promise<T> {
  const pool = getPgPool()
  // Only use file fallback when Postgres is genuinely unconfigured
  if (!pool) return fallback()

  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await ensureStoreTables(pool)
      return await fn(pool)
    } catch (err) {
      lastError = err
      if (attempt === 0 && isTransientPgError(err)) {
        await new Promise((r) => setTimeout(r, 350))
        continue
      }
      break
    }
  }

  console.error('[wholesale-server] Postgres query failed:', lastError)
  throw lastError instanceof Error
    ? lastError
    : new Error('Database connection error while accessing storefront data.')
}

export interface AdminDashboardSnapshot {
  orders: WholesaleOrderRecord[]
  inquiries: WholesaleInquiryRecord[]
  contactMessages: ContactMessageRecord[]
  subscribers: NewsletterSubscriberRecord[]
  notifications: AdminNotificationRecord[]
  settings: WholesaleConfig
  storage: StoreStorageStatus
}

export async function loadAdminDashboardSnapshotServer(): Promise<AdminDashboardSnapshot> {
  const storage = getStoreStorageStatus()
  return withPg(
    async (pool) => {
      const [settingsRes, ordersRes, inquiriesRes, contactRes, subRes, notifRes] =
        await Promise.all([
          pool.query<{ payload: WholesaleConfig }>(
            `SELECT payload FROM storefront_settings WHERE id = 'default' LIMIT 1`,
          ),
          pool.query<{ payload: WholesaleOrderRecord }>(
            `SELECT payload FROM storefront_orders ORDER BY created_at DESC LIMIT 500`,
          ),
          pool.query<{ payload: WholesaleInquiryRecord }>(
            `SELECT payload FROM storefront_inquiries ORDER BY created_at DESC LIMIT 500`,
          ),
          pool.query<{ payload: ContactMessageRecord }>(
            `SELECT payload FROM storefront_contact_messages ORDER BY created_at DESC LIMIT 500`,
          ),
          pool.query<{ payload: NewsletterSubscriberRecord }>(
            `SELECT payload FROM storefront_newsletter_subscribers ORDER BY created_at DESC LIMIT 2000`,
          ),
          pool.query<{ payload: AdminNotificationRecord }>(
            `SELECT payload FROM storefront_admin_notifications ORDER BY created_at DESC LIMIT 200`,
          ),
        ])

      return {
        settings: normalizeSettings(settingsRes.rows[0]?.payload),
        orders: ordersRes.rows.map((r) => r.payload),
        inquiries: inquiriesRes.rows.map((r) => r.payload),
        contactMessages: contactRes.rows.map((r) => r.payload),
        subscribers: subRes.rows.map((r) => r.payload),
        notifications: notifRes.rows.map((r) => r.payload),
        storage,
      }
    },
    () => {
      const store = readFileStore()
      return {
        settings: store.settings,
        orders: store.orders,
        inquiries: store.inquiries,
        contactMessages: store.contactMessages,
        subscribers: store.newsletterSubscribers,
        notifications: store.notifications,
        storage,
      }
    },
  )
}

function isLegacyDefaultTiers(tiers?: WholesaleTierRule[] | null): boolean {
  if (!Array.isArray(tiers) || tiers.length !== 4) return false
  return (
    tiers[0]?.minQty === 1 &&
    tiers[0]?.discountPercent === 0 &&
    tiers[1]?.minQty === 10 &&
    tiers[1]?.discountPercent === 5 &&
    tiers[2]?.minQty === 50 &&
    tiers[2]?.discountPercent === 10 &&
    tiers[3]?.minQty === 100 &&
    tiers[3]?.discountPercent === 15
  )
}

function normalizeSettings(raw?: Partial<WholesaleConfig> | null): WholesaleConfig {
  const legacyDefaults = isLegacyDefaultTiers(raw?.tiers)
  return {
    ...defaultWholesaleConfig,
    ...(raw || {}),
    moq: legacyDefaults ? defaultWholesaleConfig.moq : (raw?.moq ?? defaultWholesaleConfig.moq),
    tiers:
      raw?.tiers && raw.tiers.length > 0 && !legacyDefaults
        ? raw.tiers
        : defaultWholesaleConfig.tiers,
    categoryRules: raw?.categoryRules ?? defaultWholesaleConfig.categoryRules,
    productOverrides: raw?.productOverrides ?? defaultWholesaleConfig.productOverrides,
  }
}

export async function getWholesaleSettingsServer(): Promise<WholesaleConfig> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: WholesaleConfig }>(
        `SELECT payload FROM storefront_settings WHERE id = 'default' LIMIT 1`,
      )
      return normalizeSettings(res.rows[0]?.payload)
    },
    () => readFileStore().settings,
  )
}

export async function getWholesalePricingConfigServer(): Promise<WholesalePricingConfig> {
  const settings = await getWholesaleSettingsServer()
  return getStorefrontWholesaleConfig(settings)
}

export async function updateWholesaleSettingsServer(
  patch: Partial<WholesaleConfig>,
): Promise<WholesaleConfig> {
  const currentSettings = await getWholesaleSettingsServer()

  const sanitizedTiers: WholesaleTierRule[] = Array.isArray(patch.tiers)
    ? patch.tiers
        .filter((t) => t && Number.isFinite(t.minQty) && t.minQty >= 1)
        .map((t, idx) => ({
          id: String(t.id || `tier-${idx + 1}`).slice(0, 40),
          label: String(t.label || `Tier ${idx + 1}`).slice(0, 60),
          minQty: Math.max(1, Math.floor(Number(t.minQty))),
          maxQty:
            t.maxQty === null || t.maxQty === undefined || t.maxQty === ('' as unknown)
              ? null
              : Math.max(1, Math.floor(Number(t.maxQty))),
          discountPercent: Math.max(0, Math.min(90, Number(t.discountPercent) || 0)),
          ...(t.fixedUnitPriceMinor !== undefined && Number.isFinite(t.fixedUnitPriceMinor)
            ? { fixedUnitPriceMinor: Math.max(0, Math.round(Number(t.fixedUnitPriceMinor))) }
            : {}),
        }))
        .sort((a, b) => a.minQty - b.minQty)
    : currentSettings.tiers

  const categoryRules: Record<string, WholesaleCategoryRule> =
    patch.categoryRules && typeof patch.categoryRules === 'object'
      ? patch.categoryRules
      : currentSettings.categoryRules

  const productOverrides: Record<string, WholesaleProductOverride> =
    patch.productOverrides && typeof patch.productOverrides === 'object'
      ? patch.productOverrides
      : currentSettings.productOverrides

  const nextSettings: WholesaleConfig = {
    ...currentSettings,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : currentSettings.enabled,
    moq:
      typeof patch.moq === 'number' && Number.isFinite(patch.moq) && patch.moq >= 1
        ? Math.floor(patch.moq)
        : currentSettings.moq,
    stackWithSale:
      typeof patch.stackWithSale === 'boolean'
        ? patch.stackWithSale
        : currentSettings.stackWithSale,
    stackWithCoupon:
      typeof patch.stackWithCoupon === 'boolean'
        ? patch.stackWithCoupon
        : currentSettings.stackWithCoupon,
    countAcrossVariants:
      typeof patch.countAcrossVariants === 'boolean'
        ? patch.countAcrossVariants
        : currentSettings.countAcrossVariants,
    tierCountingMode:
      patch.tierCountingMode === 'perProduct' ||
      patch.tierCountingMode === 'perCategory' ||
      patch.tierCountingMode === 'wholeCart'
        ? patch.tierCountingMode
        : currentSettings.tierCountingMode || 'wholeCart',
    tiers: sanitizedTiers.length > 0 ? sanitizedTiers : currentSettings.tiers,
    categoryRules,
    productOverrides,
    notificationEmail:
      typeof patch.notificationEmail === 'string' && patch.notificationEmail.trim()
        ? patch.notificationEmail.trim().slice(0, 160)
        : currentSettings.notificationEmail,
    whatsappNumber:
      typeof patch.whatsappNumber === 'string'
        ? patch.whatsappNumber.replace(/[^\d]/g, '').slice(0, 20)
        : currentSettings.whatsappNumber,
  }

  return withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_settings (id, payload, updated_at)
         VALUES ('default', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(nextSettings)],
      )
      return nextSettings
    },
    () => {
      const store = readFileStore()
      writeFileStore({ ...store, settings: nextSettings })
      return nextSettings
    },
  )
}

export async function listWholesaleInquiriesServer(): Promise<WholesaleInquiryRecord[]> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: WholesaleInquiryRecord }>(
        `SELECT payload FROM storefront_inquiries ORDER BY created_at DESC LIMIT 500`,
      )
      return res.rows.map((r) => r.payload)
    },
    () => readFileStore().inquiries,
  )
}

export async function createWholesaleInquiryServer(
  input: Omit<WholesaleInquiryRecord, 'id' | 'status' | 'createdAt'>,
): Promise<WholesaleInquiryRecord> {
  const record: WholesaleInquiryRecord = {
    id: `inq_${crypto.randomBytes(8).toString('hex')}`,
    ...input,
    status: 'new',
    createdAt: new Date().toISOString(),
  }

  return withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_inquiries (id, status, created_at, payload)
         VALUES ($1, $2, $3::timestamptz, $4::jsonb)`,
        [record.id, record.status, record.createdAt, JSON.stringify(record)],
      )
      return record
    },
    () => {
      const store = readFileStore()
      writeFileStore({
        ...store,
        inquiries: [record, ...store.inquiries].slice(0, 500),
      })
      return record
    },
  )
}

export async function updateInquiryStatusServer(
  id: string,
  status: WholesaleInquiryRecord['status'],
): Promise<WholesaleInquiryRecord | null> {
  return withPg(
    async (pool) => {
      const existing = await pool.query<{ payload: WholesaleInquiryRecord }>(
        `SELECT payload FROM storefront_inquiries WHERE id = $1 LIMIT 1`,
        [id],
      )
      const current = existing.rows[0]?.payload
      if (!current) return null
      const updated: WholesaleInquiryRecord = { ...current, status }
      await pool.query(
        `UPDATE storefront_inquiries SET status = $2, payload = $3::jsonb WHERE id = $1`,
        [id, status, JSON.stringify(updated)],
      )
      return updated
    },
    () => {
      const store = readFileStore()
      const idx = store.inquiries.findIndex((inq) => inq.id === id)
      const existing = idx >= 0 ? store.inquiries[idx] : undefined
      if (!existing) return null
      const updated: WholesaleInquiryRecord = { ...existing, status }
      const nextInquiries = [...store.inquiries]
      nextInquiries[idx] = updated
      writeFileStore({ ...store, inquiries: nextInquiries })
      return updated
    },
  )
}

export async function listAdminNotificationsServer(): Promise<AdminNotificationRecord[]> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: AdminNotificationRecord }>(
        `SELECT payload FROM storefront_admin_notifications ORDER BY created_at DESC LIMIT 200`,
      )
      return res.rows.map((r) => r.payload)
    },
    () => readFileStore().notifications,
  )
}

export async function createAdminNotificationServer(
  input: Omit<AdminNotificationRecord, 'id' | 'read' | 'createdAt'>,
): Promise<AdminNotificationRecord> {
  const record: AdminNotificationRecord = {
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    ...input,
    read: false,
    createdAt: new Date().toISOString(),
  }

  return withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_admin_notifications (id, type, read, created_at, payload)
         VALUES ($1, $2, FALSE, $3::timestamptz, $4::jsonb)`,
        [record.id, record.type, record.createdAt, JSON.stringify(record)],
      )
      return record
    },
    () => {
      const store = readFileStore()
      writeFileStore({
        ...store,
        notifications: [record, ...store.notifications].slice(0, 200),
      })
      return record
    },
  )
}

export async function markAdminNotificationReadServer(
  id: string,
): Promise<AdminNotificationRecord | null> {
  return withPg(
    async (pool) => {
      const existing = await pool.query<{ payload: AdminNotificationRecord }>(
        `SELECT payload FROM storefront_admin_notifications WHERE id = $1 LIMIT 1`,
        [id],
      )
      const current = existing.rows[0]?.payload
      if (!current) return null
      const updated: AdminNotificationRecord = { ...current, read: true }
      await pool.query(
        `UPDATE storefront_admin_notifications SET read = TRUE, payload = $2::jsonb WHERE id = $1`,
        [id, JSON.stringify(updated)],
      )
      return updated
    },
    () => {
      const store = readFileStore()
      const idx = store.notifications.findIndex((n) => n.id === id)
      const existing = idx >= 0 ? store.notifications[idx] : undefined
      if (!existing) return null
      const updated: AdminNotificationRecord = { ...existing, read: true }
      const next = [...store.notifications]
      next[idx] = updated
      writeFileStore({ ...store, notifications: next })
      return updated
    },
  )
}

export async function markAllAdminNotificationsReadServer(): Promise<number> {
  return withPg(
    async (pool) => {
      const res = await pool.query(
        `UPDATE storefront_admin_notifications
         SET read = TRUE,
             payload = jsonb_set(payload, '{read}', 'true'::jsonb)
         WHERE read = FALSE`,
      )
      return res.rowCount ?? 0
    },
    () => {
      const store = readFileStore()
      let count = 0
      const next = store.notifications.map((n) => {
        if (!n.read) {
          count += 1
          return { ...n, read: true }
        }
        return n
      })
      writeFileStore({ ...store, notifications: next })
      return count
    },
  )
}

function summarizeEmailDelivery(result: DualEmailDeliveryResult) {
  return {
    customerSent: result.customer.sent,
    adminSent: result.admin.sent,
    ...(result.customer.error ? { customerError: result.customer.error } : {}),
    ...(result.admin.error ? { adminError: result.admin.error } : {}),
  }
}

export async function notifyOwnerOfInquiry(
  inquiry: WholesaleInquiryRecord,
  notifyEmail: string,
): Promise<DualEmailDeliveryResult> {
  const settings = await getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(notifyEmail || settings.notificationEmail)
  const customerTemplate = buildWholesaleInquiryCustomerEmail(inquiry, settings)
  const adminTemplate = buildWholesaleInquiryAdminEmail(inquiry)

  const delivery = await sendDualNotifications({
    customer: {
      to: inquiry.email,
      replyTo: adminEmail,
      subject: customerTemplate.subject,
      html: customerTemplate.html,
      text: customerTemplate.text,
      tags: [{ name: 'category', value: 'wholesale_inquiry_customer' }],
    },
    admin: {
      to: adminEmail,
      replyTo: inquiry.email,
      subject: adminTemplate.subject,
      html: adminTemplate.html,
      text: adminTemplate.text,
      tags: [{ name: 'category', value: 'wholesale_inquiry_admin' }],
    },
    webhookEvent: {
      type: 'wholesale_inquiry',
      data: { notifyEmail: adminEmail, inquiry },
    },
  })

  await createAdminNotificationServer({
    type: 'inquiry',
    title: `New Wholesale Inquiry · ${inquiry.estimatedQuantity} units`,
    summary: `${inquiry.name} (${inquiry.email})${inquiry.productInterest ? ` · ${inquiry.productInterest}` : ''}`,
    reference: inquiry.id,
    targetTab: 'inquiries',
    emailDelivery: summarizeEmailDelivery(delivery),
  })

  return delivery
}

export async function notifyOrderParties(
  order: WholesaleOrderRecord,
): Promise<DualEmailDeliveryResult> {
  const settings = await getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildOrderCustomerEmail(order, settings)
  const adminTemplate = buildOrderAdminEmail(order, settings)

  const delivery = await sendDualNotifications({
    customer: {
      to: order.customerEmail,
      replyTo: adminEmail,
      subject: customerTemplate.subject,
      html: customerTemplate.html,
      text: customerTemplate.text,
      tags: [{ name: 'category', value: 'order_confirmation_customer' }],
    },
    admin: {
      to: adminEmail,
      replyTo: order.customerEmail,
      subject: adminTemplate.subject,
      html: adminTemplate.html,
      text: adminTemplate.text,
      tags: [{ name: 'category', value: 'order_confirmation_admin' }],
    },
    webhookEvent: {
      type: 'order_created',
      data: { notifyEmail: adminEmail, order },
    },
  })

  const pricingConfig = getStorefrontWholesaleConfig(settings)
  const totalFormatted = formatWholesalePrice(order.totalMinor, pricingConfig)
  const paymentLabel = order.paymentMethod === 'crypto' ? 'Crypto (-5%)' : 'Bank Transfer'

  await createAdminNotificationServer({
    type: 'order',
    title: `New Order ${order.reference} · ${totalFormatted}`,
    summary: `${order.customerName} (${order.customerEmail}) · ${paymentLabel}`,
    reference: order.reference,
    targetTab: 'orders',
    emailDelivery: summarizeEmailDelivery(delivery),
  })

  return delivery
}

export async function getOrderByIdServer(id: string): Promise<WholesaleOrderRecord | null> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: WholesaleOrderRecord }>(
        `SELECT payload FROM storefront_orders WHERE id = $1 LIMIT 1`,
        [id],
      )
      return res.rows[0]?.payload || null
    },
    () => readFileStore().orders.find((o) => o.id === id) || null,
  )
}

export async function saveOrderRecordServer(order: WholesaleOrderRecord): Promise<void> {
  await withPg(
    async (pool) => {
      await pool.query(
        `UPDATE storefront_orders SET status = $2, payload = $3::jsonb WHERE id = $1`,
        [order.id, order.status || 'pending_payment', JSON.stringify(order)],
      )
    },
    () => {
      const store = readFileStore()
      const idx = store.orders.findIndex((o) => o.id === order.id)
      if (idx !== -1) {
        store.orders[idx] = order
        writeFileStore(store)
      }
    },
  )
}

export async function notifyOrderStatusCustomer(
  order: WholesaleOrderRecord,
): Promise<EmailDeliveryResult> {
  const settings = await getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const template = buildOrderStatusCustomerEmail(order, settings)
  const status = order.status || 'pending_payment'
  const uniqueEventKey = `${order.id}:${status}:customer`

  // Suppress automatic duplicate if a linked manual update already sent for this event key
  const alreadySent = await withPg(
    async (pool) => {
      const res = await pool.query<{ id: string }>(
        `SELECT id FROM storefront_email_logs WHERE unique_event_key = $1 LIMIT 1`,
        [uniqueEventKey],
      )
      return res.rows.length > 0
    },
    () => false,
  )
  if (alreadySent) {
    return { sent: false, channel: 'skipped', error: 'Suppressed duplicate for linked update.' }
  }

  const res = await sendResendEmail({
    to: order.customerEmail,
    replyTo: adminEmail,
    subject: template.subject,
    html: template.html,
    text: template.text,
    tags: [{ name: 'category', value: 'order_status_update' }],
  })

  await withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_email_logs (id, order_id, unique_event_key, status, resend_email_id, created_at, payload)
         VALUES ($1, $2, $3, $4, $5, NOW(), $6::jsonb)
         ON CONFLICT (unique_event_key) DO NOTHING`,
        [
          `eml_${crypto.randomBytes(8).toString('hex')}`,
          order.id,
          res.sent ? uniqueEventKey : null,
          res.sent ? 'sent' : 'failed',
          res.id || null,
          JSON.stringify({
            source: 'automatic',
            type: 'status_change',
            subtype: status,
            subject: template.subject,
            recipient: order.customerEmail,
            status: res.sent ? 'sent' : 'failed',
            resendEmailId: res.id || null,
            lastError: res.error || null,
            createdAt: new Date().toISOString(),
          }),
        ],
      )
    },
    () => {},
  )

  return res
}

export async function listContactMessagesServer(): Promise<ContactMessageRecord[]> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: ContactMessageRecord }>(
        `SELECT payload FROM storefront_contact_messages ORDER BY created_at DESC LIMIT 500`,
      )
      return res.rows.map((r) => r.payload)
    },
    () => readFileStore().contactMessages,
  )
}

export async function createContactMessageServer(
  input: Omit<ContactMessageRecord, 'id' | 'reference' | 'status' | 'createdAt'>,
): Promise<ContactMessageRecord> {
  const record: ContactMessageRecord = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    reference: `PQ-MSG-${crypto.randomInt(10000, 99999)}`,
    ...input,
    status: 'new',
    createdAt: new Date().toISOString(),
  }

  return withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_contact_messages (id, reference, status, created_at, payload)
         VALUES ($1, $2, $3, $4::timestamptz, $5::jsonb)`,
        [record.id, record.reference, record.status, record.createdAt, JSON.stringify(record)],
      )
      return record
    },
    () => {
      const store = readFileStore()
      writeFileStore({
        ...store,
        contactMessages: [record, ...store.contactMessages].slice(0, 500),
      })
      return record
    },
  )
}

export async function updateContactMessageStatusServer(
  id: string,
  status: ContactMessageRecord['status'],
): Promise<ContactMessageRecord | null> {
  return withPg(
    async (pool) => {
      const existing = await pool.query<{ payload: ContactMessageRecord }>(
        `SELECT payload FROM storefront_contact_messages WHERE id = $1 LIMIT 1`,
        [id],
      )
      const current = existing.rows[0]?.payload
      if (!current) return null
      const updated: ContactMessageRecord = { ...current, status }
      await pool.query(
        `UPDATE storefront_contact_messages SET status = $2, payload = $3::jsonb WHERE id = $1`,
        [id, status, JSON.stringify(updated)],
      )
      return updated
    },
    () => {
      const store = readFileStore()
      const idx = store.contactMessages.findIndex((m) => m.id === id)
      const existing = idx !== -1 ? store.contactMessages[idx] : undefined
      if (!existing) return null
      const updated: ContactMessageRecord = { ...existing, status }
      const nextMessages = [...store.contactMessages]
      nextMessages[idx] = updated
      writeFileStore({ ...store, contactMessages: nextMessages })
      return updated
    },
  )
}

export async function notifyContactParties(
  record: ContactMessageRecord,
): Promise<DualEmailDeliveryResult> {
  const settings = await getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildContactCustomerEmail(record)
  const adminTemplate = buildContactAdminEmail(record)

  const delivery = await sendDualNotifications({
    customer: {
      to: record.email,
      replyTo: adminEmail,
      subject: customerTemplate.subject,
      html: customerTemplate.html,
      text: customerTemplate.text,
      tags: [{ name: 'category', value: 'contact_customer' }],
    },
    admin: {
      to: adminEmail,
      replyTo: record.email,
      subject: adminTemplate.subject,
      html: adminTemplate.html,
      text: adminTemplate.text,
      tags: [{ name: 'category', value: 'contact_admin' }],
    },
    webhookEvent: {
      type: 'contact_message',
      data: { notifyEmail: adminEmail, contactMessage: record },
    },
  })

  await createAdminNotificationServer({
    type: 'contact',
    title: `New Support Message ${record.reference}`,
    summary: `${record.name} (${record.email})${record.subject ? ` · ${record.subject}` : ''}`,
    reference: record.reference,
    targetTab: 'messages',
    emailDelivery: summarizeEmailDelivery(delivery),
  })

  return delivery
}

export async function listNewsletterSubscribersServer(): Promise<NewsletterSubscriberRecord[]> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: NewsletterSubscriberRecord }>(
        `SELECT payload FROM storefront_newsletter_subscribers ORDER BY created_at DESC LIMIT 2000`,
      )
      return res.rows.map((r) => r.payload)
    },
    () => readFileStore().newsletterSubscribers,
  )
}

export async function subscribeNewsletterServer(
  email: string,
  source = 'homepage',
): Promise<{ subscriber: NewsletterSubscriberRecord; alreadySubscribed: boolean; total: number }> {
  const normalized = email.trim().toLowerCase()
  const cleanSource = sanitizePlainText(source, 60) || 'homepage'

  return withPg(
    async (pool) => {
      const existing = await pool.query<{ payload: NewsletterSubscriberRecord }>(
        `SELECT payload FROM storefront_newsletter_subscribers WHERE email = $1 LIMIT 1`,
        [normalized],
      )
      if (existing.rows[0]?.payload) {
        const countRes = await pool.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM storefront_newsletter_subscribers`,
        )
        return {
          subscriber: existing.rows[0].payload,
          alreadySubscribed: true,
          total: Number.parseInt(countRes.rows[0]?.count || '1', 10) || 1,
        }
      }

      const record: NewsletterSubscriberRecord = {
        id: `sub_${crypto.randomBytes(8).toString('hex')}`,
        email: normalized,
        source: cleanSource,
        status: 'subscribed',
        createdAt: new Date().toISOString(),
      }
      await pool.query(
        `INSERT INTO storefront_newsletter_subscribers (id, email, created_at, payload)
         VALUES ($1, $2, $3::timestamptz, $4::jsonb)
         ON CONFLICT (email) DO NOTHING`,
        [record.id, record.email, record.createdAt, JSON.stringify(record)],
      )
      const countRes = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM storefront_newsletter_subscribers`,
      )
      return {
        subscriber: record,
        alreadySubscribed: false,
        total: Number.parseInt(countRes.rows[0]?.count || '1', 10) || 1,
      }
    },
    () => {
      const store = readFileStore()
      const existing = store.newsletterSubscribers.find((s) => s.email.toLowerCase() === normalized)
      if (existing) {
        return {
          subscriber: existing,
          alreadySubscribed: true,
          total: store.newsletterSubscribers.length,
        }
      }
      const record: NewsletterSubscriberRecord = {
        id: `sub_${crypto.randomBytes(8).toString('hex')}`,
        email: normalized,
        source: cleanSource,
        status: 'subscribed',
        createdAt: new Date().toISOString(),
      }
      const nextSubscribers = [record, ...store.newsletterSubscribers].slice(0, 2000)
      writeFileStore({
        ...store,
        newsletterSubscribers: nextSubscribers,
      })
      return {
        subscriber: record,
        alreadySubscribed: false,
        total: nextSubscribers.length,
      }
    },
  )
}

export async function notifyNewsletterParties(
  subscriber: NewsletterSubscriberRecord,
  totalSubscribers: number,
): Promise<DualEmailDeliveryResult> {
  const settings = await getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildNewsletterCustomerEmail(subscriber)
  const adminTemplate = buildNewsletterAdminEmail(subscriber, totalSubscribers)

  const delivery = await sendDualNotifications({
    customer: {
      to: subscriber.email,
      replyTo: adminEmail,
      subject: customerTemplate.subject,
      html: customerTemplate.html,
      text: customerTemplate.text,
      tags: [{ name: 'category', value: 'newsletter_customer' }],
    },
    admin: {
      to: adminEmail,
      replyTo: subscriber.email,
      subject: adminTemplate.subject,
      html: adminTemplate.html,
      text: adminTemplate.text,
      tags: [{ name: 'category', value: 'newsletter_admin' }],
    },
    webhookEvent: {
      type: 'newsletter_subscribed',
      data: { notifyEmail: adminEmail, subscriber, totalSubscribers },
    },
  })

  await createAdminNotificationServer({
    type: 'newsletter',
    title: 'New Newsletter Subscriber',
    summary: `${subscriber.email} (${subscriber.source})`,
    reference: subscriber.email,
    targetTab: 'messages',
    emailDelivery: summarizeEmailDelivery(delivery),
  })

  return delivery
}

// Simple in-memory sliding-window rate limiter per IP for inquiry spam defense
const inquiryRateMap = new Map<string, number[]>()

export function checkInquiryRateLimit(ip: string, maxRequests = 5, windowMs = 60_000): boolean {
  const now = Date.now()
  const history = (inquiryRateMap.get(ip) || []).filter((ts) => now - ts < windowMs)
  if (history.length >= maxRequests) {
    inquiryRateMap.set(ip, history)
    return false
  }
  history.push(now)
  inquiryRateMap.set(ip, history)
  return true
}

export function sanitizePlainText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength)
}

export interface CreateServerOrderInput {
  customerEmail: string
  customerName: string
  customerPhone?: string
  addressLine1: string
  city: string
  postcode: string
  country: string
  deliveryMethod: 'standard' | 'express'
  paymentMethod?: 'bank_transfer' | 'crypto'
  socialProofOptOut?: boolean
  items: { productId: string; variant?: string; quantity: number }[]
}

export async function createValidatedWholesaleOrderServer(input: CreateServerOrderInput): Promise<
  | {
      ok: true
      order: WholesaleOrderRecord
    }
  | {
      ok: false
      error: string
    }
> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, error: 'Basket is empty.' }
  }

  const pricingConfig = await getWholesalePricingConfigServer()

  const normalizedLines = input.items.map((item) => {
    const prod = getProductByHandle(item.productId) || products.find((p) => p.id === item.productId)
    if (!prod) {
      throw new Error(`Unknown product: ${item.productId}`)
    }
    const variantPriceMinor = resolveVariantBasePriceMinor(prod, item.variant)
    return {
      productId: prod.id,
      variantKey: item.variant || 'Standard',
      quantity: Math.max(1, Math.floor(item.quantity)),
      variantPriceMinor,
    }
  })

  const priced = priceStorefrontCart(normalizedLines, pricingConfig)

  if (priced.stockErrors.length > 0) {
    return {
      ok: false,
      error: priced.stockErrors[0]?.message || 'Requested quantity exceeds stock.',
    }
  }

  const countryCode = sanitizePlainText(input.country, 10).toUpperCase() || 'GB'
  const deliveryMethod = input.deliveryMethod === 'express' ? 'express' : 'standard'
  const shippingDetails = getShippingDetails(countryCode)
  const paymentMethod = input.paymentMethod === 'crypto' ? 'crypto' : 'bank_transfer'

  const promoEval = evaluateSeasonalPromo({
    lines: priced.lines.map((line) => {
      const prod =
        getProductByHandle(line.productId) || products.find((p) => p.id === line.productId)
      return {
        productId: line.productId,
        categorySlug: prod?.categorySlug || '',
        lineTotalMinor: line.lineTotalMinor,
        isBulkApplied: line.snapshot.effectiveDiscountPercent > 0,
      }
    }),
    cartSubtotalMinor: priced.subtotalMinor,
  })
  const promoDiscountMinor = promoEval.promoDiscountMinor
  const afterPromoSubtotalMinor = Math.max(0, priced.subtotalMinor - promoDiscountMinor)

  if (priced.subtotalMinor < MIN_ORDER_SUBTOTAL_MINOR) {
    return {
      ok: false,
      error:
        'Minimum order amount is £100.00 (excluding delivery and VAT). Please add more items to your basket.',
    }
  }

  if (paymentMethod === 'bank_transfer' && afterPromoSubtotalMinor < 10000) {
    return {
      ok: false,
      error:
        'Bank Transfer is only available on orders of £100.00 or more. Please select Cryptocurrency for orders under £100.00.',
    }
  }
  const cryptoDiscountMinor =
    paymentMethod === 'crypto' ? Math.round(afterPromoSubtotalMinor * 0.05) : 0
  const discountedSubtotalMinor = afterPromoSubtotalMinor - cryptoDiscountMinor
  const baseDeliveryCostMinor = shippingDetails.methods[deliveryMethod].priceMinor
  const { effectiveCostMinor: deliveryCostMinor } = resolveShippingCostWithPromo({
    countryCode,
    deliveryMethod,
    baseDeliveryCostMinor,
    netSubtotalAfterPromoMinor: afterPromoSubtotalMinor,
    promoActive: promoEval.active,
    freeUkShippingThresholdMinor: promoEval.freeUkShippingThresholdMinor,
  })
  const vatMinor = Math.round(discountedSubtotalMinor * 0.2)
  const totalMinor = discountedSubtotalMinor + deliveryCostMinor + vatMinor

  const reference = `PQ-ORD-${crypto.randomInt(10000, 99999)}`
  const order: WholesaleOrderRecord = {
    id: `ord_${crypto.randomBytes(8).toString('hex')}`,
    reference,
    status: 'pending_payment',
    customerEmail: sanitizePlainText(input.customerEmail, 160),
    customerName: sanitizePlainText(input.customerName, 160),
    customerPhone: sanitizePlainText(input.customerPhone || '', 40),
    addressLine1: sanitizePlainText(input.addressLine1, 240),
    city: sanitizePlainText(input.city, 120),
    postcode: sanitizePlainText(input.postcode, 30).toUpperCase(),
    country: countryCode,
    deliveryMethod,
    paymentMethod,
    deliveryCostMinor,
    vatMinor,
    retailSubtotalMinor: priced.retailSubtotalMinor,
    subtotalMinor: priced.subtotalMinor,
    ...(promoDiscountMinor > 0
      ? {
          promoDiscountMinor,
          promoLabel: promoEval.appliedTier?.label || promoEval.campaignName,
          promoCampaignId: promoEval.campaignId,
        }
      : {}),
    cryptoDiscountMinor,
    savingsMinor: priced.totalSavingsMinor,
    totalMinor,
    currency: priced.currency,
    socialProofOptOut: Boolean(input.socialProofOptOut),
    lines: priced.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      variant: line.variantKey,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      regularUnitPriceMinor: line.unitResult.regularUnitPriceMinor,
      lineTotalMinor: line.lineTotalMinor,
      savingsMinor: line.savingsMinor,
      tierSnapshot: line.snapshot,
    })),
    createdAt: new Date().toISOString(),
  }

  await withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_orders (id, reference, status, created_at, payload)
         VALUES ($1, $2, $3, $4::timestamptz, $5::jsonb)`,
        [order.id, order.reference, order.status, order.createdAt, JSON.stringify(order)],
      )
    },
    () => {
      const store = readFileStore()
      writeFileStore({
        ...store,
        orders: [order, ...store.orders].slice(0, 500),
      })
    },
  )

  return { ok: true, order }
}

export async function listOrdersServer(): Promise<WholesaleOrderRecord[]> {
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: WholesaleOrderRecord }>(
        `SELECT payload FROM storefront_orders ORDER BY created_at DESC LIMIT 500`,
      )
      return res.rows.map((r) => r.payload)
    },
    () => readFileStore().orders,
  )
}

export interface UpdateOrderInput {
  status?: OrderStatus
  customerEmail?: string
  customerName?: string
  customerPhone?: string
  addressLine1?: string
  city?: string
  postcode?: string
  country?: string
  deliveryMethod?: 'standard' | 'express'
  paymentMethod?: 'bank_transfer' | 'crypto'
  items?: { productId: string; variant?: string; quantity: number }[]
}

export async function updateOrderServer(
  id: string,
  patch: UpdateOrderInput,
): Promise<
  | { ok: true; order: WholesaleOrderRecord; statusChanged: boolean }
  | { ok: false; error: string; notFound?: boolean }
> {
  const existingOrder = await withPg(
    async (pool) => {
      const res = await pool.query<{ payload: WholesaleOrderRecord }>(
        `SELECT payload FROM storefront_orders WHERE id = $1 LIMIT 1`,
        [id],
      )
      return res.rows[0]?.payload || null
    },
    () => readFileStore().orders.find((o) => o.id === id) || null,
  )

  if (!existingOrder) {
    return { ok: false, error: 'Order not found.', notFound: true }
  }

  const nextStatus: OrderStatus = patch.status || existingOrder.status || 'pending_payment'
  const statusChanged = nextStatus !== (existingOrder.status || 'pending_payment')

  const nextCustomerEmail =
    patch.customerEmail !== undefined
      ? sanitizePlainText(patch.customerEmail, 160)
      : existingOrder.customerEmail
  const nextCustomerName =
    patch.customerName !== undefined
      ? sanitizePlainText(patch.customerName, 160)
      : existingOrder.customerName
  const nextCustomerPhone =
    patch.customerPhone !== undefined
      ? sanitizePlainText(patch.customerPhone, 40)
      : existingOrder.customerPhone
  const nextAddressLine1 =
    patch.addressLine1 !== undefined
      ? sanitizePlainText(patch.addressLine1, 240)
      : existingOrder.addressLine1
  const nextCity =
    patch.city !== undefined ? sanitizePlainText(patch.city, 120) : existingOrder.city
  const nextPostcode =
    patch.postcode !== undefined
      ? sanitizePlainText(patch.postcode, 30).toUpperCase()
      : existingOrder.postcode
  const nextCountry =
    patch.country !== undefined
      ? sanitizePlainText(patch.country, 10).toUpperCase() || existingOrder.country || 'GB'
      : existingOrder.country || 'GB'
  const nextDeliveryMethod: 'standard' | 'express' =
    patch.deliveryMethod !== undefined
      ? patch.deliveryMethod === 'express'
        ? 'express'
        : 'standard'
      : existingOrder.deliveryMethod
  const nextPaymentMethod: 'bank_transfer' | 'crypto' =
    patch.paymentMethod !== undefined
      ? patch.paymentMethod === 'crypto'
        ? 'crypto'
        : 'bank_transfer'
      : existingOrder.paymentMethod

  const needsRecalc =
    patch.items !== undefined ||
    patch.country !== undefined ||
    patch.deliveryMethod !== undefined ||
    patch.paymentMethod !== undefined

  let updated: WholesaleOrderRecord

  if (needsRecalc) {
    const sourceItems =
      patch.items !== undefined
        ? patch.items
        : existingOrder.lines.map((l) => ({
            productId: l.productId,
            variant: l.variant,
            quantity: l.quantity,
          }))

    if (!Array.isArray(sourceItems) || sourceItems.length === 0) {
      return { ok: false, error: 'Order must contain at least one line item.' }
    }

    const pricingConfig = await getWholesalePricingConfigServer()
    let normalizedLines
    try {
      normalizedLines = sourceItems.map((item) => {
        const prod =
          getProductByHandle(item.productId) || products.find((p) => p.id === item.productId)
        if (!prod) {
          throw new Error(`Unknown product: ${item.productId}`)
        }
        const variantPriceMinor = resolveVariantBasePriceMinor(prod, item.variant)
        return {
          productId: prod.id,
          variantKey: item.variant || 'Standard',
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          variantPriceMinor,
        }
      })
    } catch (err: unknown) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid line item.' }
    }

    const priced = priceStorefrontCart(normalizedLines, pricingConfig)
    const shippingDetails = getShippingDetails(nextCountry)
    const promoEval = evaluateSeasonalPromo({
      lines: priced.lines.map((line) => {
        const prod =
          getProductByHandle(line.productId) || products.find((p) => p.id === line.productId)
        return {
          productId: line.productId,
          categorySlug: prod?.categorySlug || '',
          lineTotalMinor: line.lineTotalMinor,
          isBulkApplied: line.snapshot.effectiveDiscountPercent > 0,
        }
      }),
      cartSubtotalMinor: priced.subtotalMinor,
    })
    const promoDiscountMinor = promoEval.promoDiscountMinor
    const afterPromoSubtotalMinor = Math.max(0, priced.subtotalMinor - promoDiscountMinor)
    const cryptoDiscountMinor =
      nextPaymentMethod === 'crypto' ? Math.round(afterPromoSubtotalMinor * 0.05) : 0
    const discountedSubtotalMinor = afterPromoSubtotalMinor - cryptoDiscountMinor
    const { effectiveCostMinor: deliveryCostMinor } = resolveShippingCostWithPromo({
      countryCode: nextCountry,
      deliveryMethod: nextDeliveryMethod,
      baseDeliveryCostMinor: shippingDetails.methods[nextDeliveryMethod].priceMinor,
      netSubtotalAfterPromoMinor: afterPromoSubtotalMinor,
      promoActive: promoEval.active,
      freeUkShippingThresholdMinor: promoEval.freeUkShippingThresholdMinor,
    })
    const vatMinor = Math.round(discountedSubtotalMinor * 0.2)
    const totalMinor = discountedSubtotalMinor + deliveryCostMinor + vatMinor

    updated = {
      ...existingOrder,
      status: nextStatus,
      customerEmail: nextCustomerEmail,
      customerName: nextCustomerName,
      customerPhone: nextCustomerPhone,
      addressLine1: nextAddressLine1,
      city: nextCity,
      postcode: nextPostcode,
      country: nextCountry,
      deliveryMethod: nextDeliveryMethod,
      paymentMethod: nextPaymentMethod,
      deliveryCostMinor,
      vatMinor,
      retailSubtotalMinor: priced.retailSubtotalMinor,
      subtotalMinor: priced.subtotalMinor,
      cryptoDiscountMinor,
      savingsMinor: priced.totalSavingsMinor,
      totalMinor,
      currency: priced.currency,
      lines: priced.lines.map((line) => ({
        productId: line.productId,
        productName: line.productName,
        variant: line.variantKey,
        quantity: line.quantity,
        unitPriceMinor: line.unitPriceMinor,
        regularUnitPriceMinor: line.unitResult.regularUnitPriceMinor,
        lineTotalMinor: line.lineTotalMinor,
        savingsMinor: line.savingsMinor,
        tierSnapshot: line.snapshot,
      })),
    }
  } else {
    updated = {
      ...existingOrder,
      status: nextStatus,
      customerEmail: nextCustomerEmail,
      customerName: nextCustomerName,
      customerPhone: nextCustomerPhone,
      addressLine1: nextAddressLine1,
      city: nextCity,
      postcode: nextPostcode,
      country: nextCountry,
      deliveryMethod: nextDeliveryMethod,
      paymentMethod: nextPaymentMethod,
    }
  }

  await withPg(
    async (pool) => {
      await pool.query(
        `UPDATE storefront_orders SET status = $2, payload = $3::jsonb WHERE id = $1`,
        [id, nextStatus, JSON.stringify(updated)],
      )
    },
    () => {
      const store = readFileStore()
      const idx = store.orders.findIndex((o) => o.id === id)
      if (idx >= 0) {
        const nextOrders = [...store.orders]
        nextOrders[idx] = updated
        writeFileStore({ ...store, orders: nextOrders })
      }
    },
  )

  invalidateSocialProofCache()

  return { ok: true, order: updated, statusChanged }
}

export async function deleteOrderServer(id: string): Promise<boolean> {
  return withPg(
    async (pool) => {
      const res = await pool.query(`DELETE FROM storefront_orders WHERE id = $1`, [id])
      return (res.rowCount ?? 0) > 0
    },
    () => {
      const store = readFileStore()
      const nextOrders = store.orders.filter((o) => o.id !== id)
      if (nextOrders.length === store.orders.length) return false
      writeFileStore({ ...store, orders: nextOrders })
      return true
    },
  )
}

export async function updateOrderStatusServer(
  id: string,
  status: OrderStatus,
): Promise<WholesaleOrderRecord | null> {
  const result = await updateOrderServer(id, { status })
  return result.ok ? result.order : null
}

export interface SendWholesaleInvoiceEmailInput {
  recipientEmail: string
  customerName?: string
  companyName?: string
  notes?: string
  items: { productId: string; variant?: string; quantity: number }[]
}

export async function sendWholesaleInvoiceEmailServer(
  input: SendWholesaleInvoiceEmailInput,
): Promise<
  | {
      ok: true
      invoice: WholesaleInvoiceData
      delivery: DualEmailDeliveryResult
    }
  | { ok: false; error: string }
> {
  const settings = await getWholesaleSettingsServer()
  const pricingConfig = getStorefrontWholesaleConfig(settings)

  const resolvedItems: { product: (typeof products)[number]; variant: string; quantity: number }[] =
    []

  for (const rawItem of input.items) {
    if (!rawItem || typeof rawItem.productId !== 'string') continue
    const qty = Math.floor(Number(rawItem.quantity) || 0)
    if (qty <= 0) continue

    const prod =
      getProductByHandle(rawItem.productId) || products.find((p) => p.id === rawItem.productId)
    if (!prod) {
      return { ok: false, error: `Product not found: ${rawItem.productId}` }
    }
    resolvedItems.push({
      product: prod,
      variant: sanitizePlainText(rawItem.variant || 'Standard', 60) || 'Standard',
      quantity: qty,
    })
  }

  if (resolvedItems.length === 0) {
    return { ok: false, error: 'Select at least one product with quantity > 0.' }
  }

  const cleanEmail = sanitizePlainText(input.recipientEmail, 160)
  const cleanName = sanitizePlainText(input.customerName || '', 120)
  const cleanCompany = sanitizePlainText(input.companyName || '', 120)
  const cleanNotes = sanitizePlainText(input.notes || '', 600)

  const reference = `PQ-INV-${crypto.randomInt(10000, 99999)}`
  const invoice = buildWholesaleInvoiceData({
    items: resolvedItems,
    config: pricingConfig,
    reference,
    customerName: cleanName || undefined,
    companyName: cleanCompany || undefined,
    customerEmail: cleanEmail,
    notes: cleanNotes || undefined,
  })

  const pdfBytes = buildWholesaleInvoicePdfBytes(invoice)
  const pdfBase64 = Buffer.from(pdfBytes).toString('base64')
  const filename = `Pharmaqo-Wholesale-Invoice-${invoice.reference}.pdf`

  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildWholesaleInvoiceCustomerEmail(invoice, settings)
  const adminTemplate = buildWholesaleInvoiceAdminEmail(invoice)

  const delivery = await sendDualNotifications({
    customer: {
      to: cleanEmail,
      replyTo: adminEmail,
      subject: customerTemplate.subject,
      html: customerTemplate.html,
      text: customerTemplate.text,
      attachments: [{ filename, content: pdfBase64 }],
      tags: [{ name: 'category', value: 'wholesale_invoice_customer' }],
    },
    admin: {
      to: adminEmail,
      replyTo: cleanEmail,
      subject: adminTemplate.subject,
      html: adminTemplate.html,
      text: adminTemplate.text,
      attachments: [{ filename, content: pdfBase64 }],
      tags: [{ name: 'category', value: 'wholesale_invoice_admin' }],
    },
    webhookEvent: {
      type: 'wholesale_inquiry',
      data: { notifyEmail: adminEmail, invoice },
    },
  })

  const totalFormatted = formatInvoiceCurrency(invoice.totalWithVatMinor, invoice)
  await createAdminNotificationServer({
    type: 'inquiry',
    title: `Wholesale Invoice ${invoice.reference} · ${totalFormatted}`,
    summary: `${cleanCompany || cleanName || cleanEmail} (${cleanEmail}) · ${invoice.skuCount} SKUs / ${invoice.totalUnits} units`,
    reference: invoice.reference,
    targetTab: 'inquiries',
    emailDelivery: summarizeEmailDelivery(delivery),
  })

  return { ok: true, invoice, delivery }
}

// ── SOCIAL PROOF CONFIG & CACHE ─────────────────────────────────────────────
let socialProofFeedCache: { expiresAt: number; data: SocialProofFeedResult } | null = null

export function invalidateSocialProofCache(): void {
  socialProofFeedCache = null
}

function getSocialProofConfigFilePath(): string {
  const storefrontSubdir = path.join(process.cwd(), 'apps', 'storefront')
  const baseDir = fs.existsSync(storefrontSubdir) ? storefrontSubdir : process.cwd()
  return path.join(baseDir, 'seo', 'social-proof.config.json')
}

export async function getSocialProofConfigServer(): Promise<SocialProofConfig> {
  const defaults = getDefaultSocialProofConfig()
  return withPg(
    async (pool) => {
      const res = await pool.query<{ payload: Partial<SocialProofConfig> }>(
        `SELECT payload FROM storefront_settings WHERE id = 'social_proof' LIMIT 1`,
      )
      if (res.rows[0]?.payload) {
        return sanitizeSocialProofConfig(defaults, res.rows[0].payload)
      }
      return defaults
    },
    () => {
      try {
        const filePath = getSocialProofConfigFilePath()
        if (fs.existsSync(filePath)) {
          const parsed = JSON.parse(
            fs.readFileSync(filePath, 'utf-8'),
          ) as Partial<SocialProofConfig>
          return sanitizeSocialProofConfig(defaults, parsed)
        }
      } catch {
        // Fallback cleanly to imported JSON defaults
      }
      return defaults
    },
  )
}

export async function saveSocialProofConfigServer(
  patch: Partial<SocialProofConfig>,
): Promise<SocialProofConfig> {
  const current = await getSocialProofConfigServer()
  const next = sanitizeSocialProofConfig(current, patch)
  invalidateSocialProofCache()

  try {
    const filePath = getSocialProofConfigFilePath()
    if (fs.existsSync(path.dirname(filePath))) {
      fs.writeFileSync(filePath, JSON.stringify(next, null, 2) + '\n', 'utf-8')
    }
  } catch {
    // Ignore read-only serverless filesystem when persisting in Postgres
  }

  return withPg(
    async (pool) => {
      await pool.query(
        `INSERT INTO storefront_settings (id, payload, updated_at)
         VALUES ('social_proof', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(next)],
      )
      return next
    },
    () => next,
  )
}

export async function getPublicSocialProofFeedServer(
  bypassCache = false,
): Promise<SocialProofFeedResult> {
  const nowMs = Date.now()
  if (!bypassCache && socialProofFeedCache && socialProofFeedCache.expiresAt > nowMs) {
    return socialProofFeedCache.data
  }

  const [config, orders] = await Promise.all([getSocialProofConfigServer(), listOrdersServer()])
  const feed = buildSocialProofFeed({
    orders,
    catalogProducts: products,
    config,
    nowMs,
  })

  socialProofFeedCache = {
    expiresAt: nowMs + 180_000, // 3 minute server cache
    data: feed,
  }
  return feed
}
