/**
 * ──────────────────────────────────────────────────────
 *  Single Source of Truth Wholesale & Bulk Pricing Engine
 *  Pure integer minor-unit arithmetic (no floating-point currency math).
 * ──────────────────────────────────────────────────────
 */

export interface WholesaleTierRule {
  id: string
  label: string
  minQty: number
  maxQty: number | null
  discountPercent: number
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

export interface WholesalePricingConfig {
  enabled: boolean
  moq: number
  currency: string
  locale: string
  stackWithSale: boolean
  stackWithCoupon: boolean
  countAcrossVariants: boolean
  tierCountingMode?: 'perProduct' | 'perCategory' | 'wholeCart'
  tiers: WholesaleTierRule[]
  categoryRules?: Record<string, WholesaleCategoryRule>
  productOverrides?: Record<string, WholesaleProductOverride>
  notificationEmail?: string
  whatsappNumber?: string
}

export interface WholesaleProductInput {
  id: string
  handle?: string
  name?: string
  categorySlug?: string
  /** Regular unit price in minor units (e.g. pence) */
  price: number
  /** Optional sale price in minor units (e.g. pence) */
  salePrice?: number | null
  /** Optional available stock quantity (null/undefined means unrestricted) */
  stock?: number | null
  /** Opt product out of wholesale tier discounts */
  wholesaleOptOut?: boolean
  /** Optional product-specific tiers */
  wholesaleTiers?: WholesaleTierRule[]
}

export interface ResolvedWholesaleTier extends WholesaleTierRule {
  unitPriceMinor: number
  compareAtUnitPriceMinor: number
  savingsPerUnitMinor: number
  effectiveDiscountPercent: number
  isBulkTier: boolean
}

export interface UnitPriceResult {
  unitPriceMinor: number
  regularUnitPriceMinor: number
  effectiveRetailUnitPriceMinor: number
  tier: ResolvedWholesaleTier
  tierQuantityUsed: number
  requestedQuantity: number
  discountPercent: number
  effectiveDiscountPercent: number
  savingsPerUnitMinor: number
  isBulkApplied: boolean
  usedSalePrice: boolean
  isBulkEligible: boolean
}

export interface NextTierResult {
  nextTier: ResolvedWholesaleTier
  unitsNeeded: number
  currentTier: ResolvedWholesaleTier
  potentialSavingsPerUnitMinor: number
  potentialLineSavingsMinor: number
}

export interface OrderLineTierSnapshot {
  tierId: string
  tierLabel: string
  minQty: number
  maxQty: number | null
  discountPercent: number
  effectiveDiscountPercent: number
  regularUnitPriceMinor: number
  unitPriceMinor: number
  tierQuantityCounted: number
  savingsMinor: number
  stackWithSale: boolean
}

export interface LineTotalResult {
  quantity: number
  unitPriceMinor: number
  regularTotalMinor: number
  retailTotalMinor: number
  lineTotalMinor: number
  savingsMinor: number
  unitResult: UnitPriceResult
  stockValid: boolean
  stockMessage: string | null
  maxStock: number | null
  snapshot: OrderLineTierSnapshot
}

export interface CartLineInput {
  productId: string
  variantKey?: string
  quantity: number
  /** Optional unit price override basis points (e.g. size multiplier) before wholesale tier */
  variantPriceMinor?: number
}

export interface PricedCartLine extends LineTotalResult {
  productId: string
  variantKey: string
  productName: string
  nextTier: NextTierResult | null
}

export interface PricedCartResult {
  lines: PricedCartLine[]
  totalUnits: number
  regularSubtotalMinor: number
  retailSubtotalMinor: number
  subtotalMinor: number
  totalSavingsMinor: number
  currency: string
  locale: string
  hasBulkDiscount: boolean
  stockErrors: { productId: string; variantKey: string; message: string; maxAllowed: number }[]
}

export const DEFAULT_TIERS: WholesaleTierRule[] = [
  { id: 'retail', label: 'Retail', minQty: 1, maxQty: 5, discountPercent: 0 },
  { id: 'bulk-1', label: 'Bulk 1', minQty: 6, maxQty: 11, discountPercent: 10 },
  { id: 'bulk-2', label: 'Bulk 2', minQty: 12, maxQty: 24, discountPercent: 15 },
  { id: 'bulk-3', label: 'Bulk 3', minQty: 25, maxQty: 49, discountPercent: 20 },
  { id: 'bulk-4', label: 'Bulk 4', minQty: 50, maxQty: 99, discountPercent: 25 },
  { id: 'bulk-5', label: 'Bulk 5', minQty: 100, maxQty: null, discountPercent: 30 },
]

export const DEFAULT_WHOLESALE_CONFIG: WholesalePricingConfig = {
  enabled: true,
  moq: 6,
  currency: 'GBP',
  locale: 'en-GB',
  stackWithSale: false,
  stackWithCoupon: false,
  countAcrossVariants: true,
  tierCountingMode: 'wholeCart',
  tiers: DEFAULT_TIERS,
  categoryRules: {},
  productOverrides: {},
}

/** Integer basis-point discount calculation (no float rounding inaccuracies). */
export function applyPercentDiscountMinor(unitPriceMinor: number, discountPercent: number): number {
  const safePrice = Math.max(0, Math.round(unitPriceMinor))
  const clampedBps = Math.max(0, Math.min(10000, Math.round(discountPercent * 100)))
  return Math.round((safePrice * (10000 - clampedBps)) / 10000)
}

/** Integer basis-point price scaling (e.g., 6000 bps = 60% of base price). */
export function scaleMinorPriceByBps(basePriceMinor: number, bps: number): number {
  const safeBase = Math.max(0, Math.round(basePriceMinor))
  const safeBps = Math.max(0, Math.round(bps))
  return Math.round((safeBase * safeBps) / 10000)
}

export function formatMinorCurrency(
  amountMinor: number,
  currency = DEFAULT_WHOLESALE_CONFIG.currency,
  locale = DEFAULT_WHOLESALE_CONFIG.locale,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(Math.round(amountMinor) / 100)
}

function getEffectiveSalePrice(product: WholesaleProductInput): number | null {
  if (
    typeof product.salePrice === 'number' &&
    Number.isFinite(product.salePrice) &&
    product.salePrice > 0 &&
    product.salePrice < product.price
  ) {
    return Math.round(product.salePrice)
  }
  return null
}

function getProductOverride(
  product: WholesaleProductInput,
  config: WholesalePricingConfig,
): WholesaleProductOverride | undefined {
  if (!config.productOverrides) return undefined
  return (
    config.productOverrides[product.id] ||
    (product.handle ? config.productOverrides[product.handle] : undefined)
  )
}

function getCategoryRule(
  product: WholesaleProductInput,
  config: WholesalePricingConfig,
): WholesaleCategoryRule | undefined {
  if (!config.categoryRules || !product.categorySlug) return undefined
  return config.categoryRules[product.categorySlug]
}

export function isProductWholesaleEligible(
  product: WholesaleProductInput,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
): boolean {
  if (!config.enabled) return false
  if (product.wholesaleOptOut) return false
  const productOverride = getProductOverride(product, config)
  if (productOverride?.optOut) return false
  const categoryRule = getCategoryRule(product, config)
  if (categoryRule?.optOut) return false
  const tiers = resolveRawTiers(product, config)
  return tiers.some((t) => t.discountPercent > 0 || t.fixedUnitPriceMinor !== undefined)
}

function resolveRawTiers(
  product: WholesaleProductInput,
  config: WholesalePricingConfig,
): WholesaleTierRule[] {
  const productOverride = getProductOverride(product, config)
  const categoryRule = getCategoryRule(product, config)

  const raw =
    (product.wholesaleTiers && product.wholesaleTiers.length > 0 && product.wholesaleTiers) ||
    (productOverride?.tiers && productOverride.tiers.length > 0 && productOverride.tiers) ||
    (categoryRule?.tiers && categoryRule.tiers.length > 0 && categoryRule.tiers) ||
    config.tiers

  return [...raw].sort((a, b) => a.minQty - b.minQty)
}

/**
 * Resolve all pricing tiers for a product in integer minor units.
 */
export function getTiers(
  product: WholesaleProductInput,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
): ResolvedWholesaleTier[] {
  const regularPriceMinor = Math.max(0, Math.round(product.price))
  const salePriceMinor = getEffectiveSalePrice(product)
  const retailBaselineMinor = salePriceMinor ?? regularPriceMinor

  if (!isProductWholesaleEligible(product, config)) {
    const savings = Math.max(0, regularPriceMinor - retailBaselineMinor)
    const effectiveDiscount =
      regularPriceMinor > 0 ? Math.round((savings * 100) / regularPriceMinor) : 0
    return [
      {
        id: 'retail',
        label: 'Retail',
        minQty: 1,
        maxQty: null,
        discountPercent: 0,
        unitPriceMinor: retailBaselineMinor,
        compareAtUnitPriceMinor: regularPriceMinor,
        savingsPerUnitMinor: savings,
        effectiveDiscountPercent: effectiveDiscount,
        isBulkTier: false,
      },
    ]
  }

  const rawTiers = resolveRawTiers(product, config)
  const firstMin = rawTiers[0]?.minQty ?? 1

  return rawTiers.map((tier) => {
    let unitPriceMinor: number
    if (tier.fixedUnitPriceMinor !== undefined) {
      const fixedMinor = Math.max(0, Math.round(tier.fixedUnitPriceMinor))
      unitPriceMinor =
        salePriceMinor !== null && !config.stackWithSale
          ? Math.min(fixedMinor, salePriceMinor)
          : fixedMinor
    } else if (salePriceMinor !== null) {
      if (config.stackWithSale) {
        unitPriceMinor = applyPercentDiscountMinor(salePriceMinor, tier.discountPercent)
      } else {
        const tierOnRegular = applyPercentDiscountMinor(regularPriceMinor, tier.discountPercent)
        unitPriceMinor = Math.min(tierOnRegular, salePriceMinor)
      }
    } else {
      unitPriceMinor = applyPercentDiscountMinor(regularPriceMinor, tier.discountPercent)
    }

    const savingsPerUnitMinor = Math.max(0, regularPriceMinor - unitPriceMinor)
    const effectiveDiscountPercent =
      regularPriceMinor > 0 ? Math.round((savingsPerUnitMinor * 100) / regularPriceMinor) : 0

    return {
      ...tier,
      unitPriceMinor,
      compareAtUnitPriceMinor: regularPriceMinor,
      savingsPerUnitMinor,
      effectiveDiscountPercent,
      isBulkTier:
        tier.minQty > firstMin ||
        tier.discountPercent > 0 ||
        tier.fixedUnitPriceMinor !== undefined,
    }
  })
}

function matchTierForQuantity(tiers: ResolvedWholesaleTier[], qty: number): ResolvedWholesaleTier {
  const safeQty = Math.max(1, Math.floor(qty))
  for (let i = tiers.length - 1; i >= 0; i--) {
    const t = tiers[i]
    if (t && safeQty >= t.minQty && (t.maxQty === null || safeQty <= t.maxQty)) {
      return t
    }
  }
  // Fallback: pick highest tier whose minQty <= safeQty, or first tier
  for (let i = tiers.length - 1; i >= 0; i--) {
    const t = tiers[i]
    if (t && safeQty >= t.minQty) {
      return t
    }
  }
  return (
    tiers[0] ?? {
      id: 'retail',
      label: 'Retail',
      minQty: 1,
      maxQty: null,
      discountPercent: 0,
      unitPriceMinor: 0,
      compareAtUnitPriceMinor: 0,
      savingsPerUnitMinor: 0,
      effectiveDiscountPercent: 0,
      isBulkTier: false,
    }
  )
}

/**
 * Compute the unit price and applied tier for a product at a given quantity.
 * `variantTotalQty` can be passed when `countAcrossVariants` aggregates units across variants.
 */
export function getUnitPrice(
  product: WholesaleProductInput,
  qty: number,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
  variantTotalQty?: number,
): UnitPriceResult {
  const safeQty = Math.max(1, Math.floor(qty))
  const tierQty =
    config.countAcrossVariants && variantTotalQty !== undefined
      ? Math.max(safeQty, Math.floor(variantTotalQty))
      : safeQty

  const eligible = isProductWholesaleEligible(product, config)
  const tiers = getTiers(product, config)
  const tier = matchTierForQuantity(tiers, tierQty)

  const regularUnitPriceMinor = Math.max(0, Math.round(product.price))
  const salePriceMinor = getEffectiveSalePrice(product)
  const effectiveRetailUnitPriceMinor = salePriceMinor ?? regularUnitPriceMinor

  const tierOnRegular =
    tier.fixedUnitPriceMinor !== undefined
      ? Math.max(0, Math.round(tier.fixedUnitPriceMinor))
      : applyPercentDiscountMinor(regularUnitPriceMinor, tier.discountPercent)

  const usedSalePrice =
    salePriceMinor !== null && (config.stackWithSale || salePriceMinor < tierOnRegular)

  const savingsPerUnitMinor = Math.max(0, effectiveRetailUnitPriceMinor - tier.unitPriceMinor)

  return {
    unitPriceMinor: tier.unitPriceMinor,
    regularUnitPriceMinor,
    effectiveRetailUnitPriceMinor,
    tier,
    tierQuantityUsed: tierQty,
    requestedQuantity: safeQty,
    discountPercent: tier.discountPercent,
    effectiveDiscountPercent: tier.effectiveDiscountPercent,
    savingsPerUnitMinor,
    isBulkApplied:
      eligible && tier.isBulkTier && tier.unitPriceMinor < effectiveRetailUnitPriceMinor,
    usedSalePrice,
    isBulkEligible: eligible,
  }
}

/**
 * Compute the next higher tier nudge for a product at a given quantity.
 */
export function getNextTier(
  product: WholesaleProductInput,
  qty: number,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
  variantTotalQty?: number,
): NextTierResult | null {
  if (!isProductWholesaleEligible(product, config)) {
    return null
  }

  const safeQty = Math.max(1, Math.floor(qty))
  const tierQty =
    config.countAcrossVariants && variantTotalQty !== undefined
      ? Math.max(safeQty, Math.floor(variantTotalQty))
      : safeQty

  const tiers = getTiers(product, config)
  const currentTier = matchTierForQuantity(tiers, tierQty)
  const nextTier = tiers.find(
    (t) => t.minQty > tierQty && t.unitPriceMinor < currentTier.unitPriceMinor,
  )

  if (!nextTier) {
    return null
  }

  const unitsNeeded = Math.max(1, nextTier.minQty - tierQty)
  const potentialSavingsPerUnitMinor = Math.max(
    0,
    currentTier.unitPriceMinor - nextTier.unitPriceMinor,
  )
  const potentialLineSavingsMinor = potentialSavingsPerUnitMinor * nextTier.minQty

  return {
    nextTier,
    unitsNeeded,
    currentTier,
    potentialSavingsPerUnitMinor,
    potentialLineSavingsMinor,
  }
}

export function validateQuantityAgainstStock(
  qty: number,
  stock: number | null | undefined,
): { valid: boolean; maxAllowed: number | null; message: string | null } {
  const safeQty = Math.max(1, Math.floor(qty))
  if (stock === null || stock === undefined) {
    return { valid: true, maxAllowed: null, message: null }
  }
  const safeStock = Math.max(0, Math.floor(stock))
  if (safeStock === 0) {
    return {
      valid: false,
      maxAllowed: 0,
      message: 'Currently out of stock.',
    }
  }
  if (safeQty > safeStock) {
    return {
      valid: false,
      maxAllowed: safeStock,
      message: `Requested quantity (${safeQty}) exceeds available stock (${safeStock}).`,
    }
  }
  return { valid: true, maxAllowed: safeStock, message: null }
}

/**
 * Compute the complete line total, stock check, and audit snapshot for a product line.
 */
export function getLineTotal(
  product: WholesaleProductInput,
  qty: number,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
  variantTotalQty?: number,
): LineTotalResult {
  const safeQty = Math.max(1, Math.floor(qty))
  const unitResult = getUnitPrice(product, safeQty, config, variantTotalQty)
  const lineTotalMinor = unitResult.unitPriceMinor * safeQty
  const regularTotalMinor = unitResult.regularUnitPriceMinor * safeQty
  const retailTotalMinor = unitResult.effectiveRetailUnitPriceMinor * safeQty
  const savingsMinor = Math.max(0, retailTotalMinor - lineTotalMinor)
  const stockCheck = validateQuantityAgainstStock(safeQty, product.stock)

  return {
    quantity: safeQty,
    unitPriceMinor: unitResult.unitPriceMinor,
    regularTotalMinor,
    retailTotalMinor,
    lineTotalMinor,
    savingsMinor,
    unitResult,
    stockValid: stockCheck.valid,
    stockMessage: stockCheck.message,
    maxStock: stockCheck.maxAllowed,
    snapshot: {
      tierId: unitResult.tier.id,
      tierLabel: unitResult.tier.label,
      minQty: unitResult.tier.minQty,
      maxQty: unitResult.tier.maxQty,
      discountPercent: unitResult.tier.discountPercent,
      effectiveDiscountPercent: unitResult.tier.effectiveDiscountPercent,
      regularUnitPriceMinor: unitResult.regularUnitPriceMinor,
      unitPriceMinor: unitResult.unitPriceMinor,
      tierQuantityCounted: unitResult.tierQuantityUsed,
      savingsMinor,
      stackWithSale: config.stackWithSale,
    },
  }
}

export function getBestBulkDiscountPercent(
  product: WholesaleProductInput,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
): number {
  const tiers = getTiers(product, config)
  return tiers.reduce((max, t) => Math.max(max, t.effectiveDiscountPercent), 0)
}

export function getLowestTierUnitPriceMinor(
  product: WholesaleProductInput,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
): number {
  const tiers = getTiers(product, config)
  if (tiers.length === 0) return Math.max(0, Math.round(product.price))
  return tiers.reduce(
    (min, t) => Math.min(min, t.unitPriceMinor),
    tiers[0]?.unitPriceMinor ?? product.price,
  )
}

/**
 * Price an entire cart/order deterministically with optional variant aggregation.
 */
export function priceCart(
  lines: CartLineInput[],
  resolveProduct: (productId: string) => WholesaleProductInput | undefined,
  config: WholesalePricingConfig = DEFAULT_WHOLESALE_CONFIG,
): PricedCartResult {
  const countingMode = config.tierCountingMode ?? 'wholeCart'
  const productQuantities = new Map<string, number>()
  const categoryQuantities = new Map<string, number>()
  let wholeCartEligibleUnits = 0

  for (const line of lines) {
    if (line.quantity <= 0) continue
    const qty = Math.floor(line.quantity)
    const prevProd = productQuantities.get(line.productId) ?? 0
    productQuantities.set(line.productId, prevProd + qty)

    const resolved = resolveProduct(line.productId)
    if (resolved && isProductWholesaleEligible(resolved, config)) {
      wholeCartEligibleUnits += qty
      const catKey = resolved.categorySlug || ''
      categoryQuantities.set(catKey, (categoryQuantities.get(catKey) ?? 0) + qty)
    }
  }

  const pricedLines: PricedCartLine[] = []
  const stockErrors: {
    productId: string
    variantKey: string
    message: string
    maxAllowed: number
  }[] = []

  let totalUnits = 0
  let regularSubtotalMinor = 0
  let retailSubtotalMinor = 0
  let subtotalMinor = 0

  for (const line of lines) {
    const qty = Math.max(0, Math.floor(line.quantity))
    if (qty === 0) continue

    const baseProduct = resolveProduct(line.productId)
    if (!baseProduct) continue

    const productForPricing: WholesaleProductInput =
      line.variantPriceMinor !== undefined
        ? { ...baseProduct, price: Math.max(0, Math.round(line.variantPriceMinor)) }
        : baseProduct

    const eligible = isProductWholesaleEligible(baseProduct, config)
    let aggregateQty = qty
    if (eligible) {
      if (countingMode === 'wholeCart') {
        aggregateQty = wholeCartEligibleUnits
      } else if (countingMode === 'perCategory') {
        aggregateQty = categoryQuantities.get(baseProduct.categorySlug || '') ?? qty
      } else if (config.countAcrossVariants) {
        aggregateQty = productQuantities.get(line.productId) ?? qty
      }
    }

    const lineResult = getLineTotal(productForPricing, qty, config, aggregateQty)
    const nextTier = getNextTier(productForPricing, qty, config, aggregateQty)

    if (!lineResult.stockValid && lineResult.stockMessage) {
      stockErrors.push({
        productId: line.productId,
        variantKey: line.variantKey || 'Standard',
        message: lineResult.stockMessage,
        maxAllowed: lineResult.maxStock ?? 0,
      })
    }

    totalUnits += qty
    regularSubtotalMinor += lineResult.regularTotalMinor
    retailSubtotalMinor += lineResult.retailTotalMinor
    subtotalMinor += lineResult.lineTotalMinor

    pricedLines.push({
      ...lineResult,
      productId: line.productId,
      variantKey: line.variantKey || 'Standard',
      productName: baseProduct.name || baseProduct.id,
      nextTier,
    })
  }

  const totalSavingsMinor = Math.max(0, retailSubtotalMinor - subtotalMinor)

  return {
    lines: pricedLines,
    totalUnits,
    regularSubtotalMinor,
    retailSubtotalMinor,
    subtotalMinor,
    totalSavingsMinor,
    currency: config.currency,
    locale: config.locale,
    hasBulkDiscount: pricedLines.some((l) => l.unitResult.isBulkApplied),
    stockErrors,
  }
}
