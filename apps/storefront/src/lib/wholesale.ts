import { defaultWholesaleConfig } from '@pharmaqo/config'
import {
  formatMinorCurrency,
  getBestBulkDiscountPercent,
  getLineTotal,
  getLowestTierUnitPriceMinor,
  getNextTier,
  getTiers,
  getUnitPrice,
  isProductWholesaleEligible,
  priceCart,
  scaleMinorPriceByBps,
  type CartLineInput,
  type LineTotalResult,
  type NextTierResult,
  type PricedCartResult,
  type ResolvedWholesaleTier,
  type UnitPriceResult,
  type WholesalePricingConfig,
  type WholesaleProductInput,
} from '@pharmaqo/calculators'
import { products, getProductByHandle, type Product } from './data'

export type {
  ResolvedWholesaleTier,
  UnitPriceResult,
  NextTierResult,
  LineTotalResult,
  PricedCartResult,
  WholesalePricingConfig,
  WholesaleProductInput,
}

export const MIN_ORDER_SUBTOTAL_MINOR = 10000 // £100.00 minimum order subtotal

export const STOREFRONT_SIZES = [
  { label: 'Standard', bps: 10000, servings: 'Standard pack' },
  { label: '500 g', bps: 6000, servings: '16 servings' },
  { label: '1 kg', bps: 10000, servings: '33 servings' },
  { label: '2.5 kg', bps: 22000, servings: '83 servings' },
] as const

export function getStorefrontWholesaleConfig(
  override?: Partial<WholesalePricingConfig>,
): WholesalePricingConfig {
  const base: WholesalePricingConfig = {
    enabled: defaultWholesaleConfig.enabled,
    moq: defaultWholesaleConfig.moq,
    currency: defaultWholesaleConfig.currency,
    locale: defaultWholesaleConfig.locale,
    stackWithSale: defaultWholesaleConfig.stackWithSale,
    stackWithCoupon: defaultWholesaleConfig.stackWithCoupon,
    countAcrossVariants: defaultWholesaleConfig.countAcrossVariants,
    tierCountingMode: defaultWholesaleConfig.tierCountingMode,
    tiers: defaultWholesaleConfig.tiers,
    categoryRules: defaultWholesaleConfig.categoryRules,
    productOverrides: defaultWholesaleConfig.productOverrides,
    notificationEmail: defaultWholesaleConfig.notificationEmail,
    whatsappNumber: defaultWholesaleConfig.whatsappNumber,
  }
  if (!override) return base
  return {
    ...base,
    ...override,
    tiers: override.tiers && override.tiers.length > 0 ? override.tiers : base.tiers,
    categoryRules: override.categoryRules ?? base.categoryRules,
    productOverrides: override.productOverrides ?? base.productOverrides,
  }
}

export function toWholesaleProduct(product: Product): WholesaleProductInput {
  return {
    id: product.id,
    handle: product.handle,
    name: product.name,
    categorySlug: product.categorySlug,
    price: product.price,
    salePrice: product.salePrice,
    stock: product.stock,
    wholesaleOptOut: product.wholesaleOptOut,
    wholesaleTiers: product.wholesaleTiers,
  }
}

/**
 * Resolve exact integer unit price before wholesale tier based on variant label.
 * Prevents clients from sending arbitrary prices to the server.
 */
export function resolveVariantBasePriceMinor(product: Product, variantLabel?: string): number {
  if (!variantLabel || variantLabel === 'Standard' || variantLabel === 'One-time') {
    return product.price
  }
  let basePrice = product.price
  const matchedSize = STOREFRONT_SIZES.find((s) =>
    variantLabel.toLowerCase().includes(s.label.toLowerCase()),
  )
  if (matchedSize) {
    basePrice = scaleMinorPriceByBps(product.price, matchedSize.bps)
  }
  if (variantLabel.toLowerCase().includes('subscribe')) {
    basePrice = scaleMinorPriceByBps(basePrice, 8500) // 15% subscription discount
  }
  return basePrice
}

export function formatWholesalePrice(
  amountMinor: number,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
): string {
  return formatMinorCurrency(amountMinor, config.currency, config.locale)
}

export function getProductTiers(
  product: Product,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
): ResolvedWholesaleTier[] {
  return getTiers(toWholesaleProduct(product), config)
}

export function getProductUnitPrice(
  product: Product,
  qty: number,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
  variantTotalQty?: number,
): UnitPriceResult {
  return getUnitPrice(toWholesaleProduct(product), qty, config, variantTotalQty)
}

export function getProductNextTier(
  product: Product,
  qty: number,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
  variantTotalQty?: number,
): NextTierResult | null {
  return getNextTier(toWholesaleProduct(product), qty, config, variantTotalQty)
}

export function getProductLineTotal(
  product: Product,
  qty: number,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
  variantTotalQty?: number,
): LineTotalResult {
  return getLineTotal(toWholesaleProduct(product), qty, config, variantTotalQty)
}

export function getProductBestDiscount(
  product: Product,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
): number {
  return getBestBulkDiscountPercent(toWholesaleProduct(product), config)
}

export function getProductFromPriceMinor(
  product: Product,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
): number {
  return getLowestTierUnitPriceMinor(toWholesaleProduct(product), config)
}

export function isWholesaleProduct(
  product: Product,
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
): boolean {
  return isProductWholesaleEligible(toWholesaleProduct(product), config)
}

export function priceStorefrontCart(
  lines: CartLineInput[],
  config: WholesalePricingConfig = getStorefrontWholesaleConfig(),
): PricedCartResult {
  return priceCart(
    lines,
    (id) => {
      const p = getProductByHandle(id) || products.find((item) => item.id === id)
      return p ? toWholesaleProduct(p) : undefined
    },
    config,
  )
}
