export { brand, type Brand } from './brand.config'
export {
  DEFAULT_WHOLESALE_TIERS,
  defaultWholesaleConfig,
  getDefaultWholesaleConfig,
  type WholesaleTierRule,
  type WholesaleCategoryRule,
  type WholesaleProductOverride,
  type WholesaleConfig,
} from './wholesale.config'

/** Format price in GBP (or the brand currency) */
export function formatPrice(amountInPence: number, currency = 'GBP', locale = 'en-GB'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(amountInPence / 100)
}
