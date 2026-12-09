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
  getStorefrontWholesaleConfig,
  priceStorefrontCart,
  resolveVariantBasePriceMinor,
} from './wholesale'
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
} from './email-templates'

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
  cryptoDiscountMinor: number
  savingsMinor: number
  totalMinor: number
  currency: string
  lines: WholesaleOrderLineRecord[]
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

interface WholesaleStoreData {
  settings: WholesaleConfig
  inquiries: WholesaleInquiryRecord[]
  orders: WholesaleOrderRecord[]
  contactMessages: ContactMessageRecord[]
  newsletterSubscribers: NewsletterSubscriberRecord[]
}

// Keep warm serverless / dev store cached in memory and mirrored to writable tmp/data path
let memoryStore: WholesaleStoreData | null = null

function getStoreFilePath(): string {
  const cwdCandidate = path.join(process.cwd(), '.data', 'wholesale-store.json')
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

function readStore(): WholesaleStoreData {
  if (memoryStore) return memoryStore
  try {
    const filePath = getStoreFilePath()
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<WholesaleStoreData>
      memoryStore = {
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
      }
      return memoryStore
    }
  } catch {
    // Fallback to in-memory default
  }
  memoryStore = {
    settings: { ...defaultWholesaleConfig },
    inquiries: [],
    orders: [],
    contactMessages: [],
    newsletterSubscribers: [],
  }
  return memoryStore
}

function writeStore(next: WholesaleStoreData): void {
  memoryStore = next
  try {
    const filePath = getStoreFilePath()
    fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf-8')
  } catch {
    // Ignore read-only filesystem errors (memory cache remains active)
  }
}

export function getWholesaleSettingsServer(): WholesaleConfig {
  return readStore().settings
}

export function getWholesalePricingConfigServer(): WholesalePricingConfig {
  const settings = getWholesaleSettingsServer()
  return getStorefrontWholesaleConfig(settings)
}

export function updateWholesaleSettingsServer(patch: Partial<WholesaleConfig>): WholesaleConfig {
  const current = readStore()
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
    : current.settings.tiers

  const categoryRules: Record<string, WholesaleCategoryRule> =
    patch.categoryRules && typeof patch.categoryRules === 'object'
      ? patch.categoryRules
      : current.settings.categoryRules

  const productOverrides: Record<string, WholesaleProductOverride> =
    patch.productOverrides && typeof patch.productOverrides === 'object'
      ? patch.productOverrides
      : current.settings.productOverrides

  const nextSettings: WholesaleConfig = {
    ...current.settings,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.settings.enabled,
    moq:
      typeof patch.moq === 'number' && Number.isFinite(patch.moq) && patch.moq >= 1
        ? Math.floor(patch.moq)
        : current.settings.moq,
    stackWithSale:
      typeof patch.stackWithSale === 'boolean'
        ? patch.stackWithSale
        : current.settings.stackWithSale,
    stackWithCoupon:
      typeof patch.stackWithCoupon === 'boolean'
        ? patch.stackWithCoupon
        : current.settings.stackWithCoupon,
    countAcrossVariants:
      typeof patch.countAcrossVariants === 'boolean'
        ? patch.countAcrossVariants
        : current.settings.countAcrossVariants,
    tiers: sanitizedTiers.length > 0 ? sanitizedTiers : current.settings.tiers,
    categoryRules,
    productOverrides,
    notificationEmail:
      typeof patch.notificationEmail === 'string' && patch.notificationEmail.trim()
        ? patch.notificationEmail.trim().slice(0, 160)
        : current.settings.notificationEmail,
    whatsappNumber:
      typeof patch.whatsappNumber === 'string'
        ? patch.whatsappNumber.replace(/[^\d]/g, '').slice(0, 20)
        : current.settings.whatsappNumber,
  }

  writeStore({
    ...current,
    settings: nextSettings,
  })
  return nextSettings
}

export function listWholesaleInquiriesServer(): WholesaleInquiryRecord[] {
  return readStore().inquiries
}

export function createWholesaleInquiryServer(
  input: Omit<WholesaleInquiryRecord, 'id' | 'status' | 'createdAt'>,
): WholesaleInquiryRecord {
  const store = readStore()
  const record: WholesaleInquiryRecord = {
    id: `inq_${crypto.randomBytes(8).toString('hex')}`,
    ...input,
    status: 'new',
    createdAt: new Date().toISOString(),
  }
  writeStore({
    ...store,
    inquiries: [record, ...store.inquiries].slice(0, 500),
  })
  return record
}

export async function notifyOwnerOfInquiry(
  inquiry: WholesaleInquiryRecord,
  notifyEmail: string,
): Promise<DualEmailDeliveryResult> {
  const settings = getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(notifyEmail || settings.notificationEmail)
  const customerTemplate = buildWholesaleInquiryCustomerEmail(inquiry, settings)
  const adminTemplate = buildWholesaleInquiryAdminEmail(inquiry)

  return sendDualNotifications({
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
}

export async function notifyOrderParties(
  order: WholesaleOrderRecord,
): Promise<DualEmailDeliveryResult> {
  const settings = getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildOrderCustomerEmail(order, settings)
  const adminTemplate = buildOrderAdminEmail(order, settings)

  return sendDualNotifications({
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
}

export async function notifyOrderStatusCustomer(
  order: WholesaleOrderRecord,
): Promise<EmailDeliveryResult> {
  const settings = getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const template = buildOrderStatusCustomerEmail(order, settings)

  return sendResendEmail({
    to: order.customerEmail,
    replyTo: adminEmail,
    subject: template.subject,
    html: template.html,
    text: template.text,
    tags: [{ name: 'category', value: 'order_status_update' }],
  })
}

export function listContactMessagesServer(): ContactMessageRecord[] {
  return readStore().contactMessages
}

export function createContactMessageServer(
  input: Omit<ContactMessageRecord, 'id' | 'reference' | 'status' | 'createdAt'>,
): ContactMessageRecord {
  const store = readStore()
  const record: ContactMessageRecord = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    reference: `PQ-MSG-${crypto.randomInt(10000, 99999)}`,
    ...input,
    status: 'new',
    createdAt: new Date().toISOString(),
  }
  writeStore({
    ...store,
    contactMessages: [record, ...store.contactMessages].slice(0, 500),
  })
  return record
}

export function updateContactMessageStatusServer(
  id: string,
  status: ContactMessageRecord['status'],
): ContactMessageRecord | null {
  const store = readStore()
  const idx = store.contactMessages.findIndex((m) => m.id === id)
  const existing = idx !== -1 ? store.contactMessages[idx] : undefined
  if (!existing) return null
  const updated: ContactMessageRecord = { ...existing, status }
  const nextMessages = [...store.contactMessages]
  nextMessages[idx] = updated
  writeStore({ ...store, contactMessages: nextMessages })
  return updated
}

export async function notifyContactParties(
  record: ContactMessageRecord,
): Promise<DualEmailDeliveryResult> {
  const settings = getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildContactCustomerEmail(record)
  const adminTemplate = buildContactAdminEmail(record)

  return sendDualNotifications({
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
}

export function listNewsletterSubscribersServer(): NewsletterSubscriberRecord[] {
  return readStore().newsletterSubscribers
}

export function subscribeNewsletterServer(
  email: string,
  source = 'homepage',
): { subscriber: NewsletterSubscriberRecord; alreadySubscribed: boolean; total: number } {
  const store = readStore()
  const normalized = email.trim().toLowerCase()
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
    source: sanitizePlainText(source, 60) || 'homepage',
    status: 'subscribed',
    createdAt: new Date().toISOString(),
  }
  const nextSubscribers = [record, ...store.newsletterSubscribers].slice(0, 2000)
  writeStore({
    ...store,
    newsletterSubscribers: nextSubscribers,
  })
  return {
    subscriber: record,
    alreadySubscribed: false,
    total: nextSubscribers.length,
  }
}

export async function notifyNewsletterParties(
  subscriber: NewsletterSubscriberRecord,
  totalSubscribers: number,
): Promise<DualEmailDeliveryResult> {
  const settings = getWholesaleSettingsServer()
  const adminEmail = getAdminNotificationEmail(settings.notificationEmail)
  const customerTemplate = buildNewsletterCustomerEmail(subscriber)
  const adminTemplate = buildNewsletterAdminEmail(subscriber, totalSubscribers)

  return sendDualNotifications({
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
  items: { productId: string; variant?: string; quantity: number }[]
}

export function createValidatedWholesaleOrderServer(input: CreateServerOrderInput):
  | {
      ok: true
      order: WholesaleOrderRecord
    }
  | {
      ok: false
      error: string
    } {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, error: 'Basket is empty.' }
  }

  const pricingConfig = getWholesalePricingConfigServer()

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
  const cryptoDiscountMinor =
    paymentMethod === 'crypto' ? Math.round(priced.subtotalMinor * 0.05) : 0
  const discountedSubtotalMinor = priced.subtotalMinor - cryptoDiscountMinor
  const deliveryCostMinor = shippingDetails.methods[deliveryMethod].priceMinor
  const vatMinor = Math.round((discountedSubtotalMinor * 20) / 120)
  const totalMinor = discountedSubtotalMinor + deliveryCostMinor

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
    createdAt: new Date().toISOString(),
  }

  const store = readStore()
  writeStore({
    ...store,
    orders: [order, ...store.orders].slice(0, 500),
  })

  return { ok: true, order }
}

export function listOrdersServer(): WholesaleOrderRecord[] {
  return readStore().orders
}

export function updateOrderStatusServer(
  id: string,
  status: OrderStatus,
): WholesaleOrderRecord | null {
  const store = readStore()
  const idx = store.orders.findIndex((o) => o.id === id)
  const existing = idx >= 0 ? store.orders[idx] : undefined
  if (!existing) return null
  const updated: WholesaleOrderRecord = { ...existing, status }
  const nextOrders = [...store.orders]
  nextOrders[idx] = updated
  writeStore({ ...store, orders: nextOrders })
  return updated
}

export function updateInquiryStatusServer(
  id: string,
  status: WholesaleInquiryRecord['status'],
): WholesaleInquiryRecord | null {
  const store = readStore()
  const idx = store.inquiries.findIndex((inq) => inq.id === id)
  const existing = idx >= 0 ? store.inquiries[idx] : undefined
  if (!existing) return null
  const updated: WholesaleInquiryRecord = { ...existing, status }
  const nextInquiries = [...store.inquiries]
  nextInquiries[idx] = updated
  writeStore({ ...store, inquiries: nextInquiries })
  return updated
}
