import { getCountryName } from './countries'
import type { Product } from './data'
import type { WholesaleOrderRecord } from './wholesale-server'
import defaultFileConfig from '../../seo/social-proof.config.json'

export interface SocialProofConfig {
  enabled: boolean
  displaySeconds: number
  startDelaySeconds: number
  intervalSeconds: number
  maxPerSession: number
  dataWindowDays: number
  kWindowDays: number
  minimumDelayMinutes: number
  minOrdersToEnablePurchases: number
  kThreshold: number
  locationGranularityByCountry: Record<string, string>
  productKindsEnabled: {
    retail: boolean
    wholesale: boolean
    promo: boolean
  }
  showQuantity: boolean
  excludeCategories: string[]
  excludeProducts: string[]
  excludePages: string[]
  fallbackTypesEnabled: {
    aggregatePurchases: boolean
    bestseller: boolean
    newArrival: boolean
    lowStock: boolean
    deliveryInfo: boolean
  }
  position: 'bottom-left' | 'bottom-right'
  theme: 'brand' | 'light' | 'dark'
  previewMode: boolean
}

export type SocialProofProductKind = 'retail' | 'wholesale' | 'promo'
export type SocialProofNoticeType =
  'purchase' | 'aggregate' | 'bestseller' | 'new_arrival' | 'low_stock' | 'delivery'

export interface PublicSocialProofNotice {
  type: SocialProofNoticeType
  productId: string
  productName: string
  productImage: string
  productUrl: string
  productKind: SocialProofProductKind
  locationLabel?: string
  timeBucket?: string
  promoName?: string
  quantityLabel?: string
  isPreview?: boolean
}

export interface SocialProofFeedResult {
  enabled: boolean
  mode: 'purchases' | 'fallback' | 'preview' | 'disabled'
  qualifyingOrdersCount: number
  minOrdersRequired: number
  notices: PublicSocialProofNotice[]
  uiConfig: {
    displaySeconds: number
    startDelaySeconds: number
    intervalSeconds: number
    maxPerSession: number
    excludePages: string[]
    position: 'bottom-left' | 'bottom-right'
    theme: 'brand' | 'light' | 'dark'
  }
}

export function getDefaultSocialProofConfig(): SocialProofConfig {
  const raw = defaultFileConfig as SocialProofConfig
  const isProd = process.env.NODE_ENV === 'production'
  const killSwitchOff = process.env.SOCIAL_PROOF_ENABLED === 'false'
  return {
    ...raw,
    enabled: killSwitchOff ? false : Boolean(raw.enabled),
    displaySeconds: Math.max(3, Number(raw.displaySeconds) || 4),
    startDelaySeconds: Math.max(5, Number(raw.startDelaySeconds) || 9),
    intervalSeconds: Math.max(15, Number(raw.intervalSeconds) || 30),
    maxPerSession: Math.max(1, Math.min(10, Number(raw.maxPerSession) || 4)),
    dataWindowDays: Math.max(1, Math.min(30, Number(raw.dataWindowDays) || 14)),
    kWindowDays: Math.max(7, Math.min(30, Number(raw.kWindowDays) || 30)),
    minimumDelayMinutes: Math.max(15, Number(raw.minimumDelayMinutes) || 15),
    minOrdersToEnablePurchases: Math.max(1, Number(raw.minOrdersToEnablePurchases) || 5),
    kThreshold: Math.max(1, Number(raw.kThreshold) || 3),
    excludeCategories: Array.isArray(raw.excludeCategories) ? raw.excludeCategories : [],
    excludeProducts: Array.isArray(raw.excludeProducts) ? raw.excludeProducts : [],
    excludePages: Array.isArray(raw.excludePages) ? raw.excludePages : [],
    previewMode: isProd ? false : Boolean(raw.previewMode),
  }
}

export function sanitizeSocialProofConfig(
  base: SocialProofConfig,
  patch: Partial<SocialProofConfig>,
): SocialProofConfig {
  const isProd = process.env.NODE_ENV === 'production'
  const killSwitchOff = process.env.SOCIAL_PROOF_ENABLED === 'false'

  const merged: SocialProofConfig = {
    ...base,
    enabled: killSwitchOff
      ? false
      : typeof patch.enabled === 'boolean'
        ? patch.enabled
        : base.enabled,
    displaySeconds:
      typeof patch.displaySeconds === 'number' && Number.isFinite(patch.displaySeconds)
        ? Math.max(3, Math.min(15, Math.round(patch.displaySeconds)))
        : base.displaySeconds,
    startDelaySeconds:
      typeof patch.startDelaySeconds === 'number' && Number.isFinite(patch.startDelaySeconds)
        ? Math.max(3, Math.min(60, Math.round(patch.startDelaySeconds)))
        : base.startDelaySeconds,
    intervalSeconds:
      typeof patch.intervalSeconds === 'number' && Number.isFinite(patch.intervalSeconds)
        ? Math.max(15, Math.min(120, Math.round(patch.intervalSeconds)))
        : base.intervalSeconds,
    maxPerSession:
      typeof patch.maxPerSession === 'number' && Number.isFinite(patch.maxPerSession)
        ? Math.max(1, Math.min(10, Math.round(patch.maxPerSession)))
        : base.maxPerSession,
    dataWindowDays:
      typeof patch.dataWindowDays === 'number' && Number.isFinite(patch.dataWindowDays)
        ? Math.max(1, Math.min(30, Math.round(patch.dataWindowDays)))
        : base.dataWindowDays,
    kWindowDays:
      typeof patch.kWindowDays === 'number' && Number.isFinite(patch.kWindowDays)
        ? Math.max(7, Math.min(30, Math.round(patch.kWindowDays)))
        : base.kWindowDays,
    minimumDelayMinutes:
      typeof patch.minimumDelayMinutes === 'number' && Number.isFinite(patch.minimumDelayMinutes)
        ? Math.max(15, Math.min(1440, Math.round(patch.minimumDelayMinutes)))
        : base.minimumDelayMinutes,
    minOrdersToEnablePurchases:
      typeof patch.minOrdersToEnablePurchases === 'number' &&
      Number.isFinite(patch.minOrdersToEnablePurchases)
        ? Math.max(1, Math.min(100, Math.round(patch.minOrdersToEnablePurchases)))
        : base.minOrdersToEnablePurchases,
    kThreshold:
      typeof patch.kThreshold === 'number' && Number.isFinite(patch.kThreshold)
        ? Math.max(1, Math.min(20, Math.round(patch.kThreshold)))
        : base.kThreshold,
    locationGranularityByCountry:
      patch.locationGranularityByCountry && typeof patch.locationGranularityByCountry === 'object'
        ? { ...base.locationGranularityByCountry, ...patch.locationGranularityByCountry }
        : base.locationGranularityByCountry,
    productKindsEnabled: patch.productKindsEnabled
      ? {
          retail: Boolean(patch.productKindsEnabled.retail),
          wholesale: Boolean(patch.productKindsEnabled.wholesale),
          promo: Boolean(patch.productKindsEnabled.promo),
        }
      : base.productKindsEnabled,
    showQuantity: typeof patch.showQuantity === 'boolean' ? patch.showQuantity : base.showQuantity,
    excludeCategories: Array.isArray(patch.excludeCategories)
      ? patch.excludeCategories.map((c) => String(c).trim().toLowerCase()).filter(Boolean)
      : base.excludeCategories,
    excludeProducts: Array.isArray(patch.excludeProducts)
      ? patch.excludeProducts.map((p) => String(p).trim().toLowerCase()).filter(Boolean)
      : base.excludeProducts,
    excludePages: Array.isArray(patch.excludePages)
      ? patch.excludePages.map((p) => String(p).trim()).filter(Boolean)
      : base.excludePages,
    fallbackTypesEnabled: patch.fallbackTypesEnabled
      ? {
          aggregatePurchases: Boolean(patch.fallbackTypesEnabled.aggregatePurchases),
          bestseller: Boolean(patch.fallbackTypesEnabled.bestseller),
          newArrival: Boolean(patch.fallbackTypesEnabled.newArrival),
          lowStock: Boolean(patch.fallbackTypesEnabled.lowStock),
          deliveryInfo: Boolean(patch.fallbackTypesEnabled.deliveryInfo),
        }
      : base.fallbackTypesEnabled,
    position: patch.position === 'bottom-right' ? 'bottom-right' : 'bottom-left',
    theme: patch.theme === 'light' || patch.theme === 'dark' ? patch.theme : 'brand',
    previewMode: isProd
      ? false
      : typeof patch.previewMode === 'boolean'
        ? patch.previewMode
        : base.previewMode,
  }

  return merged
}

// Conservative sensitive keyword filter in product names/categories
const SENSITIVE_TERMS_RE =
  /\b(fertility|pregnancy|prenatal|viagra|cialis|tadalafil|sildenafil|sexual|erectile|intimate|condom|contracep|abortion|syringe|needle)\b/i

const QUALIFYING_STATUSES = new Set(['paid', 'processing', 'shipped'])

const TEST_ORDER_RE =
  /(^|[\s._@-])(test|fake|demo|dummy|sandbox|localhost|example\.com|pharmaqo\.co\.uk|staff|internal)([\s._@-]|$)/i

export function isQualifyingOrder(
  order: WholesaleOrderRecord,
  nowMs: number,
  windowDays: number,
  minimumDelayMinutes: number,
): boolean {
  if (!order || !order.status || !QUALIFYING_STATUSES.has(order.status)) {
    return false
  }
  if (order.socialProofOptOut === true) {
    return false
  }
  const identityStr = `${order.customerEmail || ''} ${order.customerName || ''}`
  if (TEST_ORDER_RE.test(identityStr)) {
    return false
  }
  const createdMs = new Date(order.createdAt).getTime()
  if (!Number.isFinite(createdMs)) return false

  const ageMs = nowMs - createdMs
  const minDelayMs = Math.max(15, minimumDelayMinutes) * 60_000
  const maxWindowMs = Math.max(1, windowDays) * 86_400_000

  if (ageMs < minDelayMs || ageMs > maxWindowMs) {
    return false
  }
  return Array.isArray(order.lines) && order.lines.length > 0
}

export function isEligibleProduct(
  product: Product | undefined,
  config: SocialProofConfig,
): boolean {
  if (!product) return false
  if (typeof product.stock === 'number' && product.stock <= 0) return false
  const catSlug = (product.categorySlug || '').toLowerCase()
  const handle = (product.handle || product.id || '').toLowerCase()
  if (config.excludeCategories.includes(catSlug)) return false
  if (config.excludeProducts.includes(handle)) return false
  if (SENSITIVE_TERMS_RE.test(`${product.name} ${product.category}`)) return false
  return true
}

const US_STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  DC: 'Washington, D.C.',
}

const UK_WALES_RE =
  /\b(cardiff|swansea|newport|torfaen|tredegar|wrexham|bangor|cwmbran|wales|gwent|glamorgan|carmarthen)\b/i
const UK_SCOTLAND_RE =
  /\b(edinburgh|glasgow|aberdeen|dundee|inverness|stirling|paisley|fife|scotland)\b/i
const UK_NI_RE = /\b(belfast|derry|lisburn|newry|armagh|northern ireland|antrim|tyrone)\b/i

const UK_MAJOR_CITY_MAP: Record<string, string> = {
  london: 'London',
  manchester: 'Manchester',
  birmingham: 'Birmingham',
  leeds: 'Leeds',
  liverpool: 'Liverpool',
  bristol: 'Bristol',
  sheffield: 'Sheffield',
  newcastle: 'Newcastle',
  nottingham: 'Nottingham',
  leicester: 'Leicester',
  edinburgh: 'Edinburgh',
  glasgow: 'Glasgow',
  cardiff: 'Cardiff',
  belfast: 'Belfast',
  southampton: 'Southampton',
  sunderland: 'Sunderland',
}

function normalizeCityToken(rawCity: string): string {
  const cleaned = String(rawCity || '')
    .split(',')[0]!
    .replace(/[^a-zA-Z\s'-]/g, '')
    .trim()
  if (!cleaned || cleaned.length < 2) return ''
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

function resolveUkCityAndRegion(rawCity: string): { city: string; region: string } {
  const lower = String(rawCity || '').toLowerCase()
  let matchedCity = ''
  for (const [needle, label] of Object.entries(UK_MAJOR_CITY_MAP)) {
    if (lower.includes(needle)) {
      matchedCity = label
      break
    }
  }
  const city = matchedCity || normalizeCityToken(rawCity)
  let region = 'England'
  if (UK_WALES_RE.test(lower)) region = 'Wales'
  else if (UK_SCOTLAND_RE.test(lower)) region = 'Scotland'
  else if (UK_NI_RE.test(lower)) region = 'Northern Ireland'
  return { city, region }
}

function resolveUsStateName(rawCityOrAddress: string): string {
  const text = String(rawCityOrAddress || '')
  for (const stateName of Object.values(US_STATE_NAMES)) {
    if (new RegExp(`\\b${stateName}\\b`, 'i').test(text)) return stateName
  }
  const codeMatch = text.match(/\b([A-Z]{2})\b/)
  if (codeMatch && US_STATE_NAMES[codeMatch[1]!]) {
    return US_STATE_NAMES[codeMatch[1]!]!
  }
  return ''
}

export interface DestinationBucketCounts {
  cityCounts: Map<string, number>
  regionCounts: Map<string, number>
  countryCounts: Map<string, number>
}

export function extractRawLocationKeys(order: WholesaleOrderRecord): {
  cityKey: string
  cityLabel: string
  regionKey: string
  regionLabel: string
  countryCode: string
  countryLabel: string
} {
  const countryCode = (order.country || 'GB').trim().toUpperCase() || 'GB'
  const countryLabel = getCountryName(countryCode) || countryCode

  if (countryCode === 'GB') {
    const { city, region } = resolveUkCityAndRegion(order.city || '')
    return {
      cityKey: city ? `GB:${city.toLowerCase()}` : '',
      cityLabel: city,
      regionKey: `GB:reg:${region.toLowerCase()}`,
      regionLabel: region,
      countryCode,
      countryLabel,
    }
  }

  if (countryCode === 'US') {
    const state = resolveUsStateName(`${order.city || ''} ${order.addressLine1 || ''}`)
    const city = normalizeCityToken(order.city || '')
    return {
      cityKey: city && state ? `US:${city.toLowerCase()}:${state.toLowerCase()}` : '',
      cityLabel: city && state ? `${city}, ${state}` : '',
      regionKey: state ? `US:st:${state.toLowerCase()}` : '',
      regionLabel: state,
      countryCode,
      countryLabel,
    }
  }

  // EU/EEA/International: country level by default, with province/state for CA/AU
  if (countryCode === 'CA' || countryCode === 'AU') {
    const city = normalizeCityToken(order.city || '')
    return {
      cityKey: city ? `${countryCode}:${city.toLowerCase()}` : '',
      cityLabel: city ? `${city}, ${countryLabel}` : '',
      regionKey: `${countryCode}:${countryCode}`,
      regionLabel: countryLabel,
      countryCode,
      countryLabel,
    }
  }

  return {
    cityKey: '',
    cityLabel: '',
    regionKey: `${countryCode}:country`,
    regionLabel: countryLabel,
    countryCode,
    countryLabel,
  }
}

export function buildDestinationCounts(
  orders: WholesaleOrderRecord[],
  nowMs: number,
  kWindowDays: number,
  minimumDelayMinutes: number,
): DestinationBucketCounts {
  const cityCounts = new Map<string, number>()
  const regionCounts = new Map<string, number>()
  const countryCounts = new Map<string, number>()

  for (const order of orders) {
    if (!isQualifyingOrder(order, nowMs, kWindowDays, minimumDelayMinutes)) continue
    const keys = extractRawLocationKeys(order)
    if (keys.cityKey) {
      cityCounts.set(keys.cityKey, (cityCounts.get(keys.cityKey) || 0) + 1)
    }
    if (keys.regionKey) {
      regionCounts.set(keys.regionKey, (regionCounts.get(keys.regionKey) || 0) + 1)
    }
    countryCounts.set(keys.countryCode, (countryCounts.get(keys.countryCode) || 0) + 1)
  }

  return { cityCounts, regionCounts, countryCounts }
}

export function anonymizeOrderLocation(
  order: WholesaleOrderRecord,
  counts: DestinationBucketCounts,
  kThreshold: number,
): string | null {
  const keys = extractRawLocationKeys(order)

  // Step 1: City only if >= kThreshold (and never exposed at city level for EU/DEFAULT)
  if (
    keys.cityKey &&
    keys.cityLabel &&
    (keys.countryCode === 'GB' || keys.countryCode === 'NG') &&
    (counts.cityCounts.get(keys.cityKey) || 0) >= kThreshold
  ) {
    return keys.cityLabel
  }

  // Step 2: Region / US State if >= kThreshold
  if (
    keys.regionKey &&
    keys.regionLabel &&
    (counts.regionCounts.get(keys.regionKey) || 0) >= kThreshold
  ) {
    return keys.regionLabel
  }

  // Step 3: Country if >= kThreshold
  if ((counts.countryCounts.get(keys.countryCode) || 0) >= kThreshold) {
    return keys.countryLabel
  }

  // Below kThreshold even at country level -> broaden only to country fallback when k <= 1 else skip
  return kThreshold <= 1 ? keys.countryLabel : null
}

/**
 * Coarse relative time bucket rounded down so exact checkout timestamps are never leaked.
 */
export function formatCoarseTimeBucket(createdAtIso: string, nowMs: number): string {
  const createdMs = new Date(createdAtIso).getTime()
  const diffMin = Math.max(15, Math.floor((nowMs - createdMs) / 60_000))
  if (diffMin < 60) {
    const rounded5 = Math.max(15, Math.floor(diffMin / 5) * 5)
    return `${rounded5} minutes ago`
  }
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`
  }
  const diffDays = Math.floor(diffHours / 24)
  return diffDays === 1 ? 'yesterday' : `${diffDays} days ago`
}

function classifyLineKind(
  line: WholesaleOrderRecord['lines'][number],
  product: Product,
): { productKind: SocialProofProductKind; promoName?: string } {
  if ((line.tierSnapshot?.effectiveDiscountPercent || 0) > 0 || line.quantity >= 10) {
    return { productKind: 'wholesale' }
  }
  if (
    (product.salePrice != null && product.salePrice > 0 && product.salePrice < product.price) ||
    /bundle|cycle/i.test(`${product.categorySlug} ${product.name}`)
  ) {
    return {
      productKind: 'promo',
      promoName: product.salePrice ? 'Special Offer' : undefined,
    }
  }
  return { productKind: 'retail' }
}

function buildFallbackNotices(
  qualifyingAllTimeOrWindowOrders: WholesaleOrderRecord[],
  catalogProducts: Product[],
  config: SocialProofConfig,
  nowMs: number,
): PublicSocialProofNotice[] {
  const notices: PublicSocialProofNotice[] = []
  const byId = new Map(catalogProducts.map((p) => [p.id, p]))
  const eligibleCatalog = catalogProducts.filter((p) => isEligibleProduct(p, config))

  // 1. Aggregate real purchases in last 7 days (only if count >= kThreshold)
  if (config.fallbackTypesEnabled.aggregatePurchases) {
    const weekOrders = qualifyingAllTimeOrWindowOrders.filter((o) => {
      const ageMs = nowMs - new Date(o.createdAt).getTime()
      return ageMs <= 7 * 86_400_000
    })
    const countryTotals = new Map<string, number>()
    for (const o of weekOrders) {
      const cc = (o.country || 'GB').toUpperCase()
      countryTotals.set(cc, (countryTotals.get(cc) || 0) + 1)
    }
    for (const [cc, count] of countryTotals.entries()) {
      if (count >= config.kThreshold) {
        notices.push({
          type: 'aggregate',
          productId: 'shipping-aggregate',
          productName: `${count} verified orders dispatched to ${getCountryName(cc) || cc} this week`,
          productImage: eligibleCatalog.find((p) => p.image)?.image || '',
          productUrl: '/shipping',
          productKind: 'retail',
          locationLabel: getCountryName(cc) || cc,
        })
      }
    }
  }

  // 2. Real bestseller derived from qualifying paid/shipped order line counts
  if (config.fallbackTypesEnabled.bestseller) {
    const unitCounts = new Map<string, number>()
    for (const order of qualifyingAllTimeOrWindowOrders) {
      for (const line of order.lines) {
        const prod = byId.get(line.productId)
        if (!isEligibleProduct(prod, config)) continue
        unitCounts.set(line.productId, (unitCounts.get(line.productId) || 0) + line.quantity)
      }
    }
    const topProductIds = [...unitCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([id]) => id)

    for (const pid of topProductIds) {
      const prod = byId.get(pid)
      if (!prod) continue
      notices.push({
        type: 'bestseller',
        productId: prod.id,
        productName: prod.name,
        productImage: prod.image || '',
        productUrl: `/product/${prod.handle}`,
        productKind: 'retail',
      })
    }
  }

  // 3. New arrivals from real catalog additions (e.g. PHARMAGRADE cycle stacks added Dec 2026)
  if (config.fallbackTypesEnabled.newArrival) {
    const pharmagradeNew = eligibleCatalog
      .filter((p) => p.categorySlug === 'pharmagrade')
      .slice(0, 2)
    for (const prod of pharmagradeNew) {
      notices.push({
        type: 'new_arrival',
        productId: prod.id,
        productName: prod.name,
        productImage: prod.image || '',
        productUrl: `/product/${prod.handle}`,
        productKind: 'retail',
      })
    }
  }

  // 4. Live low-stock notice (only if product.stock is genuinely set between 1..5)
  if (config.fallbackTypesEnabled.lowStock) {
    const lowStockProd = eligibleCatalog.find(
      (p) => typeof p.stock === 'number' && p.stock > 0 && p.stock <= 5,
    )
    if (lowStockProd) {
      notices.push({
        type: 'low_stock',
        productId: lowStockProd.id,
        productName: lowStockProd.name,
        productImage: lowStockProd.image || '',
        productUrl: `/product/${lowStockProd.handle}`,
        productKind: 'retail',
        quantityLabel: `Only ${lowStockProd.stock} left`,
      })
    }
  }

  // 5. Verifiable delivery & bulk pricing rule notice
  if (config.fallbackTypesEnabled.deliveryInfo) {
    const repProd = eligibleCatalog.find((p) => p.image)
    notices.push({
      type: 'delivery',
      productId: 'tracked-uk-eu-delivery',
      productName: 'Same-day UK dispatch before 2pm · Royal Mail (£15) & DPD Next Day (£30)',
      productImage: repProd?.image || '',
      productUrl: '/shipping',
      productKind: 'retail',
    })
  }

  return notices.slice(0, 10)
}

export function buildSocialProofFeed(params: {
  orders: WholesaleOrderRecord[]
  catalogProducts: Product[]
  config: SocialProofConfig
  nowMs?: number
}): SocialProofFeedResult {
  const { orders, catalogProducts, config } = params
  const nowMs = params.nowMs ?? Date.now()
  const isProd = process.env.NODE_ENV === 'production'
  const killSwitchOff = process.env.SOCIAL_PROOF_ENABLED === 'false'

  const uiConfig = {
    displaySeconds: config.displaySeconds,
    startDelaySeconds: config.startDelaySeconds,
    intervalSeconds: config.intervalSeconds,
    maxPerSession: config.maxPerSession,
    excludePages: config.excludePages,
    position: config.position,
    theme: config.theme,
  }

  if (killSwitchOff || !config.enabled) {
    return {
      enabled: false,
      mode: 'disabled',
      qualifyingOrdersCount: 0,
      minOrdersRequired: config.minOrdersToEnablePurchases,
      notices: [],
      uiConfig,
    }
  }

  // Preview mode allowed ONLY in non-production environments
  if (config.previewMode && !isProd) {
    const sampleProducts = catalogProducts
      .filter((p) => isEligibleProduct(p, config) && Boolean(p.image))
      .slice(0, 4)
    const previewNotices: PublicSocialProofNotice[] = sampleProducts.map((p, idx) => ({
      type: 'purchase',
      productId: p.id,
      productName: p.name,
      productImage: p.image || '',
      productUrl: `/product/${p.handle}`,
      productKind: idx === 1 ? 'wholesale' : 'retail',
      locationLabel: idx % 2 === 0 ? 'United Kingdom' : 'England',
      timeBucket: `${idx + 1} hours ago`,
      ...(config.showQuantity ? { quantityLabel: idx === 1 ? '10 units' : '1 unit' } : {}),
      isPreview: true,
    }))
    return {
      enabled: true,
      mode: 'preview',
      qualifyingOrdersCount: 0,
      minOrdersRequired: config.minOrdersToEnablePurchases,
      notices: previewNotices,
      uiConfig,
    }
  }

  const qualifyingOrders = orders
    .filter((o) => isQualifyingOrder(o, nowMs, config.dataWindowDays, config.minimumDelayMinutes))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  const byId = new Map(catalogProducts.map((p) => [p.id, p]))
  const kCounts = buildDestinationCounts(
    orders,
    nowMs,
    config.kWindowDays,
    config.minimumDelayMinutes,
  )

  // Only emit purchase notices if qualifying order volume meets minimum threshold
  if (qualifyingOrders.length >= config.minOrdersToEnablePurchases) {
    const purchaseNotices: PublicSocialProofNotice[] = []
    const seenProductIds = new Set<string>()

    for (const order of qualifyingOrders) {
      if (purchaseNotices.length >= 30) break

      const locationLabel = anonymizeOrderLocation(order, kCounts, config.kThreshold)
      if (!locationLabel) continue

      // Pick up to 1 notice per order to respect "never more than one notice per order in same session"
      for (const line of order.lines) {
        if (seenProductIds.has(line.productId)) continue
        const product = byId.get(line.productId)
        if (!isEligibleProduct(product, config) || !product) continue

        const { productKind, promoName } = classifyLineKind(line, product)
        if (!config.productKindsEnabled[productKind]) continue

        seenProductIds.add(line.productId)
        purchaseNotices.push({
          type: 'purchase',
          productId: product.id,
          productName: product.name,
          productImage: product.image || '',
          productUrl: `/product/${product.handle}`,
          productKind,
          locationLabel,
          timeBucket: formatCoarseTimeBucket(order.createdAt, nowMs),
          ...(promoName ? { promoName } : {}),
          ...(config.showQuantity
            ? { quantityLabel: `${line.quantity} ${line.quantity === 1 ? 'unit' : 'units'}` }
            : {}),
        })
        break
      }
    }

    if (purchaseNotices.length > 0) {
      return {
        enabled: true,
        mode: 'purchases',
        qualifyingOrdersCount: qualifyingOrders.length,
        minOrdersRequired: config.minOrdersToEnablePurchases,
        notices: purchaseNotices,
        uiConfig,
      }
    }
  }

  // Truthful fallback mode (when qualifying real orders < minOrdersToEnablePurchases)
  const fallbackNotices = buildFallbackNotices(qualifyingOrders, catalogProducts, config, nowMs)
  return {
    enabled: fallbackNotices.length > 0,
    mode: fallbackNotices.length > 0 ? 'fallback' : 'disabled',
    qualifyingOrdersCount: qualifyingOrders.length,
    minOrdersRequired: config.minOrdersToEnablePurchases,
    notices: fallbackNotices,
    uiConfig,
  }
}
