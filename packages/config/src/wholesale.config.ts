import { brand } from './brand.config'

export interface WholesaleTierRule {
  /** Human-readable tier identifier (e.g. 'Retail', 'Bulk 1') */
  id: string
  /** Display name */
  label: string
  /** Inclusive minimum quantity for this tier */
  minQty: number
  /** Inclusive maximum quantity, or null for unbounded top tier */
  maxQty: number | null
  /** Percentage discount (0 - 100) */
  discountPercent: number
  /** Optional fixed unit price in minor units (overrides discountPercent when set on product override) */
  fixedUnitPriceMinor?: number
}

export interface WholesaleCategoryRule {
  categorySlug: string
  optOut?: boolean
  moq?: number
  tiers?: WholesaleTierRule[]
}

export interface WholesaleProductOverride {
  productId: string
  optOut?: boolean
  moq?: number
  tiers?: WholesaleTierRule[]
}

export interface WholesaleConfig {
  /** Global master switch */
  enabled: boolean
  /** Default minimum order quantity for first bulk tier */
  moq: number
  /** Store currency (ISO 4217) */
  currency: string
  /** Formatting locale */
  locale: string
  /** Whether bulk discounts stack on top of an item's salePrice (default false: uses whichever is lower) */
  stackWithSale: boolean
  /** Whether bulk discounts stack with coupon codes (default false) */
  stackWithCoupon: boolean
  /** Count quantity across different variants of the same product when computing tier (default true) */
  countAcrossVariants: boolean
  /** Mix-and-match tier counting mode: wholeCart (default), perCategory, or perProduct */
  tierCountingMode: 'perProduct' | 'perCategory' | 'wholeCart'
  /** Default quantity tiers */
  tiers: WholesaleTierRule[]
  /** Per-category custom tier rules keyed by categorySlug */
  categoryRules: Record<string, WholesaleCategoryRule>
  /** Per-product overrides keyed by productId/handle */
  productOverrides: Record<string, WholesaleProductOverride>
  /** Owner email receiving wholesale inquiry notifications */
  notificationEmail: string
  /** Optional WhatsApp number in international digits format (e.g. '447700900123'); empty hides WhatsApp links */
  whatsappNumber: string
}

export const DEFAULT_WHOLESALE_TIERS: WholesaleTierRule[] = [
  { id: 'retail', label: 'Retail', minQty: 1, maxQty: 5, discountPercent: 0 },
  { id: 'bulk-1', label: 'Bulk 1', minQty: 6, maxQty: 11, discountPercent: 10 },
  { id: 'bulk-2', label: 'Bulk 2', minQty: 12, maxQty: 24, discountPercent: 15 },
  { id: 'bulk-3', label: 'Bulk 3', minQty: 25, maxQty: 49, discountPercent: 20 },
  { id: 'bulk-4', label: 'Bulk 4', minQty: 50, maxQty: 99, discountPercent: 25 },
  { id: 'bulk-5', label: 'Bulk 5', minQty: 100, maxQty: null, discountPercent: 30 },
]

function parseBoolEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback
  return value.toLowerCase() === 'true' || value === '1'
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export function getDefaultWholesaleConfig(): WholesaleConfig {
  const proc = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } })
    .process
  const envObj = proc && proc.env ? proc.env : {}

  const moq = parseIntEnv(envObj.NEXT_PUBLIC_WHOLESALE_MOQ ?? envObj.WHOLESALE_MOQ, 6)
  const tiers = DEFAULT_WHOLESALE_TIERS.map((tier, idx) => {
    if (idx === 0) {
      return { ...tier, maxQty: Math.max(1, moq - 1) }
    }
    if (idx === 1) {
      return { ...tier, minQty: moq }
    }
    return { ...tier }
  })

  const rawCountingMode = envObj.WHOLESALE_TIER_COUNTING_MODE
  const tierCountingMode: 'perProduct' | 'perCategory' | 'wholeCart' =
    rawCountingMode === 'perProduct' || rawCountingMode === 'perCategory'
      ? rawCountingMode
      : 'wholeCart'

  return {
    enabled: parseBoolEnv(envObj.NEXT_PUBLIC_WHOLESALE_ENABLED ?? envObj.WHOLESALE_ENABLED, true),
    moq,
    currency: brand.currency,
    locale: brand.locale,
    stackWithSale: parseBoolEnv(envObj.WHOLESALE_STACK_WITH_SALE, false),
    stackWithCoupon: parseBoolEnv(envObj.WHOLESALE_STACK_WITH_COUPON, false),
    countAcrossVariants: parseBoolEnv(envObj.WHOLESALE_COUNT_ACROSS_VARIANTS, true),
    tierCountingMode,
    tiers,
    categoryRules: {},
    productOverrides: {},
    notificationEmail: envObj.WHOLESALE_NOTIFY_EMAIL || brand.support.email,
    whatsappNumber: brand.support.whatsapp.replace(/[^\d]/g, ''),
  }
}

export const defaultWholesaleConfig: WholesaleConfig = getDefaultWholesaleConfig()
