import { describe, it, expect } from 'vitest'
import {
  DEFAULT_WHOLESALE_CONFIG,
  applyPercentDiscountMinor,
  getTiers,
  getUnitPrice,
  getNextTier,
  getLineTotal,
  priceCart,
  isProductWholesaleEligible,
  type WholesalePricingConfig,
  type WholesaleProductInput,
} from '../src/wholesale'

const sampleProduct: WholesaleProductInput = {
  id: 'testosterone-e-300-test-e-pharmaqo-labs',
  handle: 'testosterone-e-300-test-e-pharmaqo-labs',
  name: 'Testosterone-E 300',
  categorySlug: 'injectable-steroids',
  price: 4199, // £41.99
}

describe('Wholesale Pricing Engine', () => {
  describe('Tier boundary evaluation', () => {
    it('charges full retail price at qty 1 and qty 9 (0% discount)', () => {
      const u1 = getUnitPrice(sampleProduct, 1)
      const u9 = getUnitPrice(sampleProduct, 9)
      expect(u1.unitPriceMinor).toBe(4199)
      expect(u1.tier.label).toBe('Retail')
      expect(u1.isBulkApplied).toBe(false)

      expect(u9.unitPriceMinor).toBe(4199)
      expect(u9.tier.label).toBe('Retail')
    })

    it('applies Bulk 1 (5% off) from qty 10 to 49', () => {
      const u10 = getUnitPrice(sampleProduct, 10)
      const u49 = getUnitPrice(sampleProduct, 49)
      const expected = applyPercentDiscountMinor(4199, 5) // round(4199 * 9500 / 10000) = 3989
      expect(expected).toBe(3989)
      expect(u10.unitPriceMinor).toBe(3989)
      expect(u10.tier.label).toBe('Bulk 1')
      expect(u10.discountPercent).toBe(5)
      expect(u10.isBulkApplied).toBe(true)

      expect(u49.unitPriceMinor).toBe(3989)
      expect(u49.tier.label).toBe('Bulk 1')
    })

    it('applies Bulk 2 (10% off) from qty 50 to 99', () => {
      const u50 = getUnitPrice(sampleProduct, 50)
      const u99 = getUnitPrice(sampleProduct, 99)
      const expected = applyPercentDiscountMinor(4199, 10) // 3779
      expect(expected).toBe(3779)
      expect(u50.unitPriceMinor).toBe(3779)
      expect(u50.tier.label).toBe('Bulk 2')
      expect(u99.unitPriceMinor).toBe(3779)
    })

    it('applies Bulk 3 (15% off) at qty 100 and above', () => {
      const u100 = getUnitPrice(sampleProduct, 100)
      const u500 = getUnitPrice(sampleProduct, 500)
      const expected = applyPercentDiscountMinor(4199, 15) // 3569
      expect(expected).toBe(3569)
      expect(u100.unitPriceMinor).toBe(3569)
      expect(u100.tier.label).toBe('Bulk 3')
      expect(u500.unitPriceMinor).toBe(3569)
    })
  })

  describe('Integer rounding consistency (no floats)', () => {
    it('handles odd penny prices consistently in integer minor units', () => {
      const oddProduct: WholesaleProductInput = { id: 'odd', price: 1999 }
      const t10 = getUnitPrice(oddProduct, 10)
      expect(Number.isInteger(t10.unitPriceMinor)).toBe(true)
      expect(t10.unitPriceMinor).toBe(1899) // round(1999 * 0.95) = 1899.05 -> 1899
      const line = getLineTotal(oddProduct, 10)
      expect(Number.isInteger(line.lineTotalMinor)).toBe(true)
      expect(line.lineTotalMinor).toBe(18990)
      expect(line.savingsMinor).toBe(19990 - 18990)
    })
  })

  describe('Next tier nudges', () => {
    it('suggests exact units needed to reach Bulk 1, Bulk 2, Bulk 3, then returns null at max tier', () => {
      const n4 = getNextTier(sampleProduct, 4)
      expect(n4?.nextTier.label).toBe('Bulk 1')
      expect(n4?.unitsNeeded).toBe(6)

      const n45 = getNextTier(sampleProduct, 45)
      expect(n45?.nextTier.label).toBe('Bulk 2')
      expect(n45?.unitsNeeded).toBe(5)

      const n90 = getNextTier(sampleProduct, 90)
      expect(n90?.nextTier.label).toBe('Bulk 3')
      expect(n90?.unitsNeeded).toBe(10)

      const n100 = getNextTier(sampleProduct, 100)
      expect(n100).toBeNull()
    })
  })

  describe('Resolution order & opt-out', () => {
    const configWithRules: WholesalePricingConfig = {
      ...DEFAULT_WHOLESALE_CONFIG,
      categoryRules: {
        'injectable-steroids': {
          categorySlug: 'injectable-steroids',
          tiers: [
            { id: 'retail', label: 'Retail', minQty: 1, maxQty: 4, discountPercent: 0 },
            { id: 'cat-5', label: 'Case 5+', minQty: 5, maxQty: null, discountPercent: 12 },
          ],
        },
      },
      productOverrides: {
        'testosterone-e-300-test-e-pharmaqo-labs': {
          productId: 'testosterone-e-300-test-e-pharmaqo-labs',
          tiers: [
            { id: 'retail', label: 'Retail', minQty: 1, maxQty: 9, discountPercent: 0 },
            {
              id: 'fixed-10',
              label: 'Pro Pack 10+',
              minQty: 10,
              maxQty: null,
              discountPercent: 0,
              fixedUnitPriceMinor: 3500,
            },
          ],
        },
      },
    }

    it('uses product override before category rule and global default', () => {
      const u10 = getUnitPrice(sampleProduct, 10, configWithRules)
      expect(u10.unitPriceMinor).toBe(3500)
      expect(u10.tier.label).toBe('Pro Pack 10+')

      const otherInjectable: WholesaleProductInput = {
        id: 'boldenone-300',
        categorySlug: 'injectable-steroids',
        price: 4000,
      }
      const catPrice = getUnitPrice(otherInjectable, 5, configWithRules)
      expect(catPrice.unitPriceMinor).toBe(3520) // 12% off 4000
      expect(catPrice.tier.label).toBe('Case 5+')
    })

    it('supports opting a product out of wholesale', () => {
      const optOutProd: WholesaleProductInput = {
        ...sampleProduct,
        wholesaleOptOut: true,
      }
      expect(isProductWholesaleEligible(optOutProd)).toBe(false)
      const u100 = getUnitPrice(optOutProd, 100)
      expect(u100.unitPriceMinor).toBe(4199)
      expect(u100.isBulkApplied).toBe(false)
      expect(getNextTier(optOutProd, 5)).toBeNull()
      expect(getTiers(optOutProd)).toHaveLength(1)
    })
  })

  describe('Sale price interaction', () => {
    const saleProduct: WholesaleProductInput = {
      id: 'sale-item',
      price: 5000, // £50.00 regular
      salePrice: 4400, // £44.00 sale (12% off)
    }

    it('picks lower of tier-on-regular vs sale price when stackWithSale is OFF (default)', () => {
      // Bulk 1 (5% off £50 = £47.50) -> sale £44.00 is lower!
      const u10 = getUnitPrice(saleProduct, 10, {
        ...DEFAULT_WHOLESALE_CONFIG,
        stackWithSale: false,
      })
      expect(u10.unitPriceMinor).toBe(4400)
      expect(u10.usedSalePrice).toBe(true)

      // Bulk 3 (15% off £50 = £42.50) -> £42.50 is lower than £44.00 sale!
      const u100 = getUnitPrice(saleProduct, 100, {
        ...DEFAULT_WHOLESALE_CONFIG,
        stackWithSale: false,
      })
      expect(u100.unitPriceMinor).toBe(4250)
      expect(u100.isBulkApplied).toBe(true)
    })

    it('stacks tier discount on top of sale price when stackWithSale is ON', () => {
      // 10% off £44.00 = £39.60 (3960)
      const u50 = getUnitPrice(saleProduct, 50, {
        ...DEFAULT_WHOLESALE_CONFIG,
        stackWithSale: true,
      })
      expect(u50.unitPriceMinor).toBe(3960)
      expect(u50.isBulkApplied).toBe(true)
    })
  })

  describe('Cross-variant quantity counting & stock limits', () => {
    const prodWithStock: WholesaleProductInput = {
      id: 'multi-var',
      name: 'Multi Variant Item',
      price: 2000,
      stock: 25,
    }

    it('counts quantity across variants when countAcrossVariants is ON', () => {
      const result = priceCart(
        [
          { productId: 'multi-var', variantKey: 'Batch A', quantity: 6 },
          { productId: 'multi-var', variantKey: 'Batch B', quantity: 6 },
        ],
        (id) => (id === 'multi-var' ? prodWithStock : undefined),
        { ...DEFAULT_WHOLESALE_CONFIG, countAcrossVariants: true },
      )
      // Total = 12 units -> Bulk 1 (5% off £20.00 = £19.00)
      expect(result.totalUnits).toBe(12)
      expect(result.hasBulkDiscount).toBe(true)
      expect(result.lines[0]?.unitPriceMinor).toBe(1900)
      expect(result.lines[1]?.unitPriceMinor).toBe(1900)
      expect(result.subtotalMinor).toBe(12 * 1900)
      expect(result.totalSavingsMinor).toBe(12 * 100)
    })

    it('keeps variants separate when countAcrossVariants is OFF', () => {
      const result = priceCart(
        [
          { productId: 'multi-var', variantKey: 'Batch A', quantity: 6 },
          { productId: 'multi-var', variantKey: 'Batch B', quantity: 6 },
        ],
        (id) => (id === 'multi-var' ? prodWithStock : undefined),
        { ...DEFAULT_WHOLESALE_CONFIG, countAcrossVariants: false },
      )
      expect(result.hasBulkDiscount).toBe(false)
      expect(result.subtotalMinor).toBe(12 * 2000)
    })

    it('treats inventory as unlimited regardless of product stock', () => {
      const line = getLineTotal(prodWithStock, 30)
      expect(line.stockValid).toBe(true)
      expect(line.maxStock).toBeNull()
      expect(line.stockMessage).toBeNull()
    })
  })
})
