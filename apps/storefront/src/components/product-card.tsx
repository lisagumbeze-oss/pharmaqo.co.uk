'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import type { Product } from '@/lib/data'
import { brand } from '@/lib/brand'
import { TubGraphic } from '@pharmaqo/ui'
import { useCart } from '@/context/cart-context'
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
  const whatsappDigits = (wholesaleConfig.whatsappNumber || brand.support.whatsapp || '').replace(
    /[^\d]/g,
    '',
  )
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        `Hi, I'm interested in ${product.name} (Qty: ${qty}). Could you help me with this product?`,
      )}`
    : null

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
                Retail {formatWholesalePrice(product.price, wholesaleConfig)} · incl. VAT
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
                  'incl. VAT'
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

      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Ask about ${product.name} on WhatsApp`}
          className="inline-flex items-center justify-center gap-2 h-9 w-full rounded-md border border-[#25D366]/40 bg-[#25D366]/10 text-[#128C7E] hover:bg-[#25D366] hover:text-white transition-colors font-display text-[11px] font-bold uppercase tracking-wider"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .11 5.36.11 11.95c0 2.11.55 4.17 1.6 5.98L0 24l6.23-1.63a11.9 11.9 0 0 0 5.83 1.49h.01c6.59 0 11.95-5.36 11.95-11.95 0-3.19-1.24-6.19-3.5-8.43Zm-8.46 18.36h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.21-3.7.97.99-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.3c0-5.47 4.45-9.92 9.93-9.92 2.65 0 5.14 1.03 7.01 2.91a9.85 9.85 0 0 1 2.91 7.01c0 5.47-4.46 9.92-9.96 9.89Zm5.44-7.43c-.3-.15-1.76-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
          </svg>
          WhatsApp
        </a>
      )}
    </article>
  )
}
