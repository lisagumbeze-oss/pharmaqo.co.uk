import promoFileConfig from '../../seo/promo.config.json'

export interface PromoSpendTier {
  id: string
  minSubtotalMinor: number
  discountMinor: number
  label: string
}

export interface SeasonalPromoConfig {
  version: number
  id: string
  name: string
  badge: string
  code: string
  enabled: boolean
  startAt: string
  endAt: string
  timezone: string
  spendTiers: PromoSpendTier[]
  freeUkShippingThresholdMinor: number
  excludeCategories: string[]
  stackWithBulk: boolean
  termsSummary: string
}

export interface PromoLineEvaluationInput {
  productId: string
  categorySlug: string
  lineTotalMinor: number
  isBulkApplied: boolean
}

export interface SeasonalPromoEvaluation {
  active: boolean
  campaignId: string
  campaignName: string
  eligibleSubtotalMinor: number
  promoDiscountMinor: number
  appliedTier: PromoSpendTier | null
  nextSpendTier: { tier: PromoSpendTier; amountNeededMinor: number } | null
  freeUkShippingThresholdMinor: number
  freeUkShippingUnlocked: boolean
  amountToFreeUkShippingMinor: number
  endAtIso: string
}

export function getSeasonalPromoConfig(): SeasonalPromoConfig {
  const raw = promoFileConfig as SeasonalPromoConfig
  const killSwitchOff = process.env.SEASONAL_PROMO_ENABLED === 'false'
  return {
    ...raw,
    enabled: killSwitchOff ? false : Boolean(raw.enabled),
    spendTiers: [...(raw.spendTiers || [])].sort((a, b) => a.minSubtotalMinor - b.minSubtotalMinor),
    excludeCategories: (raw.excludeCategories || []).map((c) => c.toLowerCase()),
  }
}

export function isSeasonalPromoActive(
  config: SeasonalPromoConfig = getSeasonalPromoConfig(),
  nowMs: number = Date.now(),
): boolean {
  if (process.env.SEASONAL_PROMO_ENABLED === 'false' || !config.enabled) {
    return false
  }
  const startMs = new Date(config.startAt).getTime()
  const endMs = new Date(config.endAt).getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false
  return nowMs >= startMs && nowMs <= endMs
}

export function evaluateSeasonalPromo(params: {
  lines: PromoLineEvaluationInput[]
  cartSubtotalMinor: number
  config?: SeasonalPromoConfig
  nowMs?: number
}): SeasonalPromoEvaluation {
  const config = params.config || getSeasonalPromoConfig()
  const nowMs = params.nowMs ?? Date.now()
  const active = isSeasonalPromoActive(config, nowMs)
  const threshold = config.freeUkShippingThresholdMinor || 18000

  if (!active) {
    return {
      active: false,
      campaignId: config.id,
      campaignName: config.name,
      eligibleSubtotalMinor: 0,
      promoDiscountMinor: 0,
      appliedTier: null,
      nextSpendTier: null,
      freeUkShippingThresholdMinor: threshold,
      freeUkShippingUnlocked: false,
      amountToFreeUkShippingMinor: threshold,
      endAtIso: config.endAt,
    }
  }

  const excluded = new Set(config.excludeCategories.map((c) => c.toLowerCase()))
  let eligibleSubtotalMinor = 0

  for (const line of params.lines) {
    if (excluded.has((line.categorySlug || '').toLowerCase())) continue
    // Best-of guardrail: do not stack spend-and-save on lines already discounted by 10+ bulk tiers
    if (!config.stackWithBulk && line.isBulkApplied) continue
    eligibleSubtotalMinor += Math.max(0, line.lineTotalMinor)
  }

  let appliedTier: PromoSpendTier | null = null
  for (const tier of config.spendTiers) {
    if (eligibleSubtotalMinor >= tier.minSubtotalMinor) {
      appliedTier = tier
    }
  }

  // Margin guardrail: never exceed 20% of eligible subtotal
  const rawDiscount = appliedTier ? appliedTier.discountMinor : 0
  const maxAllowedDiscount = Math.floor(eligibleSubtotalMinor * 0.2)
  const promoDiscountMinor = Math.min(rawDiscount, maxAllowedDiscount)

  const nextTier = config.spendTiers.find((t) => eligibleSubtotalMinor < t.minSubtotalMinor) || null
  const netSubtotalMinor = Math.max(0, params.cartSubtotalMinor - promoDiscountMinor)
  const freeUkShippingUnlocked = netSubtotalMinor >= threshold
  const amountToFreeUkShippingMinor = Math.max(0, threshold - netSubtotalMinor)

  return {
    active: true,
    campaignId: config.id,
    campaignName: config.name,
    eligibleSubtotalMinor,
    promoDiscountMinor,
    appliedTier,
    nextSpendTier: nextTier
      ? { tier: nextTier, amountNeededMinor: nextTier.minSubtotalMinor - eligibleSubtotalMinor }
      : null,
    freeUkShippingThresholdMinor: threshold,
    freeUkShippingUnlocked,
    amountToFreeUkShippingMinor,
    endAtIso: config.endAt,
  }
}

export function resolveShippingCostWithPromo(params: {
  countryCode: string
  deliveryMethod: 'standard' | 'express'
  baseDeliveryCostMinor: number
  netSubtotalAfterPromoMinor: number
  promoActive: boolean
  freeUkShippingThresholdMinor: number
}): { effectiveCostMinor: number; freeShippingApplied: boolean } {
  const isUkStandard =
    (params.countryCode || 'GB').toUpperCase() === 'GB' && params.deliveryMethod === 'standard'
  if (
    params.promoActive &&
    isUkStandard &&
    params.netSubtotalAfterPromoMinor >= params.freeUkShippingThresholdMinor
  ) {
    return { effectiveCostMinor: 0, freeShippingApplied: true }
  }
  return { effectiveCostMinor: params.baseDeliveryCostMinor, freeShippingApplied: false }
}
