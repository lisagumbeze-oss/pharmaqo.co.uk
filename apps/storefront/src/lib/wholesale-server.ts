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

interface WholesaleStoreData {
  settings: WholesaleConfig
  inquiries: WholesaleInquiryRecord[]
  orders: WholesaleOrderRecord[]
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

function getResendFromAddress(): string {
  const rawEmail = (process.env.RESEND_FROM_EMAIL || '').trim()
  const fromName = (process.env.RESEND_FROM_NAME || 'Pharmaqo').trim()
  if (!rawEmail) {
    return `${fromName} <onboarding@resend.dev>`
  }
  if (rawEmail.includes('<') && rawEmail.includes('>')) {
    return rawEmail
  }
  return fromName ? `${fromName} <${rawEmail}>` : rawEmail
}

export async function notifyOwnerOfInquiry(
  inquiry: WholesaleInquiryRecord,
  notifyEmail: string,
): Promise<{ sent: boolean; channel: string }> {
  const resendKey = process.env.RESEND_API_KEY
  if (resendKey && notifyEmail) {
    try {
      const replyTo = (process.env.RESEND_REPLY_TO || inquiry.email || '').trim()
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: getResendFromAddress(),
          to: [notifyEmail],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject: `New Wholesale Inquiry (${inquiry.estimatedQuantity} units) — ${inquiry.name}`,
          text: [
            `New Wholesale Inquiry ID: ${inquiry.id}`,
            `Name: ${inquiry.name}`,
            `Email: ${inquiry.email}`,
            `Phone: ${inquiry.phone}`,
            `Product Interest: ${inquiry.productInterest}`,
            `Estimated Quantity: ${inquiry.estimatedQuantity}`,
            `Message: ${inquiry.message}`,
          ].join('\n'),
        }),
      })
      if (res.ok) {
        return { sent: true, channel: 'resend' }
      }
    } catch {
      // Fall through to webhook / log
    }
  }

  const webhookUrl = process.env.WHOLESALE_WEBHOOK_URL
  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'wholesale_inquiry', notifyEmail, inquiry }),
      })
      if (res.ok) {
        return { sent: true, channel: 'webhook' }
      }
    } catch {
      // Ignore network errors
    }
  }

  return { sent: false, channel: 'stored' }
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
