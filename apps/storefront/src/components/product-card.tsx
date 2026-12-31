'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import type { Product } from '@/lib/data'
import { TubGraphic } from '@pharmaqo/ui'
import { useCart } from '@/context/cart-context'
import ContactChannelIcons from '@/components/contact-channel-icons'
import {
  formatWholesalePrice,
  getProductBestDiscount,
  getProductFromPriceMinor,
  getProductNextTier,
  getProductUnitPrice,
  isWholesaleProduct,
} from '@/lib/wholesale'

interface ProductCardProps {
  product: Product
  showFromTierPrice?: boolean
}

export default function ProductCard({ product, showFromTierPrice = false }: ProductCardProps) {
  const { addItem, wholesaleConfig } = useCart()
  const [qty, setQty] = useState<number>(1)

  const eligible = isWholesaleProduct(product, wholesaleConfig)
  const bestDiscount = getProductBestDiscount(product, wholesaleConfig)
  const lowestUnitMinor = getProductFromPriceMinor(product, wholesaleConfig)
  const unitPricing = getProductUnitPrice(product, qty, wholesaleConfig)
  const nextTier = getProductNextTier(product, qty, wholesaleConfig)

  const tubColors: Record<string, string> = {
    protein: '#2B3440',
    creatine: '#5D0261',
    vitamins: '#5B6470',
    'pre-workout': '#0E1116',
    recovery: '#3A4452',
    'injectable-steroids': '#5D0261',
    'oral-steroids': '#2B3440',
    sarms: '#690278',
    'bundle-deals': '#8A6D3B',
  }
  const tubColor = tubColors[product.categorySlug] || '#2B3440'

  const handleQtyChange = (val: string) => {
    const parsed = Number.parseInt(val, 10)
    if (!Number.isFinite(parsed) || parsed < 1) {
      setQty(1)
      return
    }
    const maxAllowed = typeof product.stock === 'number' && product.stock > 0 ? product.stock : 9999
    setQty(Math.min(maxAllowed, parsed))
  }

  return (
    <article className="bg-white border border-[#E3E1DA] rounded-xl p-4 flex flex-col gap-3 shadow-sm hover:border-accent transition-all duration-200">
      <Link
        href={`/product/${product.handle || product.id}`}
        className="relative bg-[#ECEAE4] rounded-lg h-56 sm:h-64 flex items-center justify-center overflow-hidden group p-3"
      >
        <span className="absolute top-3 left-3 bg-[#0E1116] text-[#F6F5F1] text-[11px] font-semibold px-2.5 py-0.5 rounded-full z-10">
          Lab tested
        </span>
        {eligible && bestDiscount > 0 && (
          <span className="absolute top-3 right-3 bg-[#F5EAF8] text-[#5D0261] border border-[#5D0261]/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full z-10">
            Buy {wholesaleConfig.moq}+ · Save {bestDiscount}%
          </span>
        )}
        {product.image ? (
          <Image
            src={product.image}
            alt={product.name}
            width={240}
            height={240}
            loading="lazy"
            className="max-h-full max-w-full w-auto h-auto object-contain group-hover:scale-105 transition-transform duration-200"
          />
        ) : (
          <TubGraphic
            tubColor={tubColor}
            size="lg"
            className="h-40 sm:h-48 group-hover:scale-105 transition-transform"
          />
        )}
      </Link>

      <div className="flex flex-col gap-1">
        <Link
          href={`/product/${product.handle || product.id}`}
          className="font-semibold text-base text-[#0E1116] hover:text-accent transition-colors line-clamp-1"
        >
          {product.name}
        </Link>
        <span className="text-xs text-[#5B6470] line-clamp-1">
          {product.servingSize || product.category}
        </span>
      </div>

      {/* Pricing block */}
      <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-[#F6F5F1]">
        <div aria-live="polite">
          {showFromTierPrice && eligible && qty === 1 ? (
            <>
              <div className="text-lg font-bold text-[#5D0261]">
                From {formatWholesalePrice(lowestUnitMinor, wholesaleConfig)}
                <span className="text-[11px] font-normal text-[#5B6470] ml-1">/ unit</span>
              </div>
              <div className="text-[11px] text-[#5B6470]">
                Retail {formatWholesalePrice(product.price, wholesaleConfig)} · excl. VAT
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-[#0E1116]">
                  {formatWholesalePrice(unitPricing.unitPriceMinor, wholesaleConfig)}
                </span>
                {unitPricing.isBulkApplied && (
                  <span className="text-xs text-[#5B6470] line-through">
                    {formatWholesalePrice(
                      unitPricing.effectiveRetailUnitPriceMinor,
                      wholesaleConfig,
                    )}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#5B6470]">
                {unitPricing.isBulkApplied ? (
                  <span className="text-[#5D0261] font-semibold">
                    {unitPricing.tier.label} (−{unitPricing.effectiveDiscountPercent}%)
                  </span>
                ) : (
                  'excl. VAT'
                )}
              </div>
            </>
          )}
        </div>

        {eligible && nextTier && qty > 1 && (
          <span className="text-[11px] font-medium text-[#5D0261] text-right">
            +{nextTier.unitsNeeded} for {nextTier.nextTier.effectiveDiscountPercent}% off
          </span>
        )}
      </div>

      {/* Quick quantity stepper + Add CTA */}
      <div className="flex items-center gap-2 mt-auto">
        <div className="flex items-center border border-[#CFCDC5] rounded-md h-11 bg-white">
          <button
            type="button"
            onClick={() => setQty((prev) => Math.max(1, prev - 1))}
            aria-label={`Decrease quantity for ${product.name}`}
            className="w-9 h-full flex items-center justify-center text-sm font-bold text-[#0E1116] hover:bg-paper"
          >
            −
          </button>
          <input
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            aria-label={`Quantity for ${product.name}`}
            value={qty}
            onChange={(e) => handleQtyChange(e.target.value)}
            className="w-11 h-full text-center text-xs font-bold text-[#0E1116] focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button
            type="button"
            onClick={() => setQty((prev) => prev + 1)}
            aria-label={`Increase quantity for ${product.name}`}
            className="w-9 h-full flex items-center justify-center text-sm font-bold text-[#0E1116] hover:bg-paper"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            addItem({
              id: product.id,
              name: product.name,
              price: unitPricing.unitPriceMinor,
              baseUnitPrice: product.price,
              quantity: qty,
              tubColor,
              image: product.image,
              variant: 'Standard',
            })
          }}
          className="flex-1 inline-flex items-center justify-center h-11 px-3 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-hover transition-colors"
        >
          Add{qty > 1 ? ` (${qty})` : ''}
        </button>
      </div>

      <ContactChannelIcons
        variant="card"
        location="shop_card"
        ctx="product"
        productId={product.handle || product.id}
        productName={product.name}
        category={product.categorySlug}
        qty={qty}
      />
    </article>
  )
}
