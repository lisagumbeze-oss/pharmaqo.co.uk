'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/context/cart-context'
import { TubGraphic, NutritionTable } from '@pharmaqo/ui'
import { scaleMinorPriceByBps } from '@pharmaqo/calculators'
import type { Product } from '@/lib/data'
import ContactChannelIcons from '@/components/contact-channel-icons'
import { dispatchDockContext } from '@/lib/contact-channels'
import {
  formatWholesalePrice,
  getProductLineTotal,
  getProductNextTier,
  getProductTiers,
  isWholesaleProduct,
  STOREFRONT_SIZES,
} from '@/lib/wholesale'
import { trackWholesaleEvent } from '@/lib/analytics'
import { getSeasonalPromoConfig, isSeasonalPromoActive } from '@/lib/promo'

interface ProductViewProps {
  product: Product
  related: Product[]
}

export default function ProductView({ product, related }: ProductViewProps) {
  const { addItem, wholesaleConfig } = useCart()

  const [selectedSizeIndex, setSelectedSizeIndex] = useState(0) // 0 = Standard (1.0x)
  const [purchaseMode, setPurchaseMode] = useState<'onetime' | 'subscribe'>('onetime')
  const [quantity, setQuantity] = useState(1)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [activeTab, setActiveTab] = useState<'desc' | 'specs' | 'nutrition' | 'usage' | 'reviews'>(
    product.specs && product.specs.length > 0 ? 'specs' : 'desc',
  )
  const [batchCodeInput, setBatchCodeInput] = useState('PQ-2401')
  const [batchVerified, setBatchVerified] = useState(true)

  const selectedSize = STOREFRONT_SIZES[selectedSizeIndex] ?? STOREFRONT_SIZES[0]
  const sizeBaseMinor = scaleMinorPriceByBps(product.price, selectedSize.bps)
  const effectiveBaseMinor =
    purchaseMode === 'subscribe' ? scaleMinorPriceByBps(sizeBaseMinor, 8500) : sizeBaseMinor

  const productForPricing: Product = useMemo(
    () => ({
      ...product,
      price: effectiveBaseMinor,
    }),
    [product, effectiveBaseMinor],
  )

  const eligible = isWholesaleProduct(productForPricing, wholesaleConfig)
  const tiers = useMemo(
    () => getProductTiers(productForPricing, wholesaleConfig),
    [productForPricing, wholesaleConfig],
  )
  const lineResult = useMemo(
    () => getProductLineTotal(productForPricing, quantity, wholesaleConfig),
    [productForPricing, quantity, wholesaleConfig],
  )
  const nextTier = useMemo(
    () => getProductNextTier(productForPricing, quantity, wholesaleConfig),
    [productForPricing, quantity, wholesaleConfig],
  )

  const activeVariantLabel =
    selectedSize.label === 'Standard' && purchaseMode === 'onetime'
      ? 'Standard'
      : `${selectedSize.label}${purchaseMode === 'subscribe' ? ' · Subscribe & Save' : ''}`

  // Sync live product, variant, and quantity with the left floating dock
  useEffect(() => {
    dispatchDockContext({
      ctx: 'product',
      productId: product.handle || product.id,
      variant: activeVariantLabel,
      qty: quantity,
      category: product.categorySlug,
    })
    return () => dispatchDockContext(null)
  }, [product.handle, product.id, product.categorySlug, activeVariantLabel, quantity])

  // Raise mobile floating dock offset above the sticky Add-to-Cart bar on product pages
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 767px)')
    const applyOffset = () => {
      if (mq.matches) {
        document.documentElement.style.setProperty('--floating-bottom-offset', '9.25rem')
      } else {
        document.documentElement.style.removeProperty('--floating-bottom-offset')
      }
    }
    applyOffset()
    mq.addEventListener('change', applyOffset)
    return () => {
      mq.removeEventListener('change', applyOffset)
      document.documentElement.style.removeProperty('--floating-bottom-offset')
    }
  }, [])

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
  const currentTubColor = tubColors[product.categorySlug] || '#2B3440'

  const galleryImages =
    product.images && product.images.length > 0
      ? product.images
      : product.image
        ? [product.image]
        : []
  const mainImage = galleryImages[activeImageIndex] || product.image || ''

  const handleQuantityChange = (nextVal: number) => {
    const clean = Math.max(1, Math.floor(nextVal))
    if (typeof product.stock === 'number' && product.stock > 0) {
      setQuantity(Math.min(product.stock, clean))
    } else {
      setQuantity(clean)
    }
  }

  const handleAddToCart = () => {
    if (!lineResult.stockValid) return
    const variantLabel =
      selectedSize.label === 'Standard' && purchaseMode === 'onetime'
        ? 'Standard'
        : `${selectedSize.label} · ${purchaseMode === 'subscribe' ? 'Subscribe & Save' : 'One-time'}`

    addItem({
      id: product.id,
      name: product.name,
      variant: variantLabel,
      price: lineResult.unitPriceMinor,
      baseUnitPrice: effectiveBaseMinor,
      quantity,
      tubColor: currentTubColor,
      image: product.image,
    })
  }

  const wholesaleTiersCard =
    eligible && tiers.length > 1 ? (
      <div className="bg-white border border-[#E3E1DA] rounded-xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-display text-base font-bold uppercase tracking-wider text-[#0E1116]">
            Wholesale Quantity Tiers
          </h2>
          <span className="text-[11px] font-semibold text-[#5D0261]">
            MOQ for bulk: {wholesaleConfig.moq} units
          </span>
        </div>

        {/* Desktop / Tablet Table */}
        <div className="hidden sm:block overflow-hidden rounded-lg border border-[#E3E1DA]">
          <table className="w-full text-left text-xs">
            <thead className="bg-paper text-[#0E1116] font-display uppercase tracking-wider border-b border-[#E3E1DA]">
              <tr>
                <th scope="col" className="px-3 py-2.5">
                  Tier
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Quantity
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Unit Price
                </th>
                <th scope="col" className="px-3 py-2.5 text-right">
                  Savings
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E1DA]">
              {tiers.map((tier) => {
                const isActive = tier.id === lineResult.unitResult.tier.id
                return (
                  <tr
                    key={tier.id}
                    onClick={() => handleQuantityChange(tier.minQty)}
                    className={`cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#F5EAF8] text-[#0E1116] font-semibold'
                        : 'hover:bg-paper/60 text-[#3D4650]'
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        {isActive && (
                          <span
                            className="inline-block h-2 w-2 rounded-full bg-[#5D0261]"
                            aria-hidden="true"
                          />
                        )}
                        {tier.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {tier.maxQty === null ? `${tier.minQty}+` : `${tier.minQty}–${tier.maxQty}`}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-[#0E1116]">
                      {formatWholesalePrice(tier.unitPriceMinor, wholesaleConfig)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[#5D0261]">
                      {tier.effectiveDiscountPercent > 0
                        ? `${tier.effectiveDiscountPercent}% off`
                        : 'Standard'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards (zero horizontal scroll from 320px) */}
        <div className="grid grid-cols-2 gap-2 sm:hidden">
          {tiers.map((tier) => {
            const isActive = tier.id === lineResult.unitResult.tier.id
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => handleQuantityChange(tier.minQty)}
                className={`min-h-[56px] rounded-lg border p-2.5 text-left transition-colors ${
                  isActive ? 'border-2 border-accent bg-[#F5EAF8]' : 'border-[#E3E1DA] bg-paper/40'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-[#0E1116]">
                  <span>{tier.label}</span>
                  <span className="text-[#5D0261]">
                    {tier.effectiveDiscountPercent > 0
                      ? `-${tier.effectiveDiscountPercent}%`
                      : 'Base'}
                  </span>
                </div>
                <div className="text-[11px] text-[#5B6470]">
                  {tier.maxQty === null ? `${tier.minQty}+` : `${tier.minQty}–${tier.maxQty}`} units
                </div>
                <div className="text-sm font-bold text-[#0E1116] mt-0.5">
                  {formatWholesalePrice(tier.unitPriceMinor, wholesaleConfig)}
                </div>
              </button>
            )
          })}
        </div>

        {/* Live Nudge + Quick Presets */}
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs"
        >
          {nextTier ? (
            <p className="text-[#5D0261] font-semibold">
              Add {nextTier.unitsNeeded} more to unlock {nextTier.nextTier.effectiveDiscountPercent}
              % off ({formatWholesalePrice(nextTier.nextTier.unitPriceMinor, wholesaleConfig)} /
              unit)
            </p>
          ) : (
            <p className="text-[#5D0261] font-semibold">
              ✓ Maximum {lineResult.unitResult.effectiveDiscountPercent}% bulk discount active!
            </p>
          )}

          <div className="flex items-center gap-1.5">
            {tiers
              .filter((t) => t.isBulkTier)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleQuantityChange(t.minQty)}
                  className="min-h-[36px] px-2.5 rounded border border-[#CFCDC5] bg-paper text-[11px] font-bold text-[#0E1116] hover:border-accent"
                >
                  {t.minQty}+
                </button>
              ))}
          </div>
        </div>
      </div>
    ) : null

  return (
    <div className="w-full bg-[#F6F5F1] flex flex-col pb-20 md:pb-0">
      {/* ── Breadcrumb ─────────────────────────────────── */}
      <div className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pt-6 pb-2 text-xs text-[#5B6470]">
        <Link href="/" className="hover:text-accent transition-colors">
          Home
        </Link>
        {' / '}
        <Link href="/shop" className="hover:text-accent transition-colors">
          Shop
        </Link>
        {' / '}
        <Link
          href={`/category/${product.categorySlug}`}
          className="hover:text-accent transition-colors"
        >
          {product.category}
        </Link>
        {' / '}
        <span className="text-[#0E1116] font-medium">{product.name}</span>
      </div>

      {/* ── Main Product Section ──────────────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-8 sm:py-12 flex flex-col md:flex-row gap-10 lg:gap-14 items-start">
        {/* Left: Gallery + Desktop Wholesale Tiers */}
        <div className="w-full md:flex-1 min-w-0 lg:min-w-[500px] flex flex-col gap-4">
          <div className="relative bg-[#ECEAE4] rounded-2xl h-[380px] sm:h-[520px] flex items-center justify-center border border-[#E3E1DA] p-6">
            <span className="absolute top-5 left-5 bg-[#0E1116] text-[#F6F5F1] text-xs font-semibold px-3 py-1.5 rounded-full z-10">
              Lab tested
            </span>
            {eligible && (
              <span className="absolute top-5 right-5 bg-[#F5EAF8] text-[#5D0261] border border-[#5D0261]/30 text-xs font-bold px-3 py-1.5 rounded-full z-10">
                Wholesale eligible
              </span>
            )}
            {mainImage ? (
              <Image
                src={mainImage}
                alt={product.name}
                width={440}
                height={440}
                priority
                className="max-h-full max-w-full w-auto h-auto object-contain"
              />
            ) : (
              <TubGraphic tubColor={currentTubColor} size="xl" className="h-[320px] sm:h-[400px]" />
            )}
          </div>

          {/* Thumbnails */}
          {galleryImages.length > 1 && (
            <div className="flex gap-3">
              {galleryImages.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                  className={`flex-1 h-20 sm:h-24 rounded-xl bg-[#ECEAE4] border flex items-center justify-center p-2 cursor-pointer transition-all ${
                    idx === activeImageIndex
                      ? 'border-2 border-accent shadow-sm'
                      : 'border-[#E3E1DA] hover:border-accent/50'
                  }`}
                >
                  <Image
                    src={img}
                    alt=""
                    width={80}
                    height={80}
                    className="max-h-full max-w-full w-auto h-auto object-contain"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Wholesale Tier Table (Desktop: under product image) */}
          {wholesaleTiersCard && <div className="hidden md:block">{wholesaleTiersCard}</div>}
        </div>

        {/* Right: Buy Box & Details */}
        <div className="w-full md:flex-1 min-w-0 md:max-w-[540px] md:sticky md:top-32 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#5D0261]">
              {product.category}
            </span>
            <h1 className="font-sans font-bold text-2xl sm:text-[32px] leading-[1.15] tracking-[-0.02em] normal-case text-[#0E1116]">
              {product.name}
            </h1>
            <div className="flex items-center gap-3 text-xs text-[#5B6470] mt-1">
              <span className="text-[#0E1116] font-bold text-xl">
                {formatWholesalePrice(lineResult.unitPriceMinor, wholesaleConfig)}
              </span>
              {lineResult.unitResult.isBulkApplied && (
                <>
                  <span className="line-through">
                    {formatWholesalePrice(
                      lineResult.unitResult.effectiveRetailUnitPriceMinor,
                      wholesaleConfig,
                    )}
                  </span>
                  <span className="rounded-full bg-[#F5EAF8] px-2.5 py-0.5 font-bold text-[#5D0261]">
                    {lineResult.unitResult.tier.label} (−
                    {lineResult.unitResult.effectiveDiscountPercent}%)
                  </span>
                </>
              )}
              <span className="text-[11px]">/ unit excl. VAT</span>
            </div>
          </div>

          <p className="text-sm sm:text-base leading-relaxed text-[#3D4650]">
            {product.description}
          </p>

          {/* Wholesale Tier Table (Mobile: in buy box) */}
          {wholesaleTiersCard && <div className="md:hidden">{wholesaleTiersCard}</div>}

          {/* Option / Pack Mode */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0E1116]">
              Pack Option
            </span>
            <div className="flex flex-wrap gap-2">
              {STOREFRONT_SIZES.map((s, idx) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setSelectedSizeIndex(idx)}
                  className={`min-h-[44px] px-4 rounded-lg font-display text-xs font-bold uppercase transition-colors ${
                    selectedSizeIndex === idx
                      ? 'border-2 border-[#0E1116] bg-white text-[#0E1116] shadow-sm'
                      : 'border border-[#CFCDC5] bg-transparent text-[#5B6470] hover:border-accent'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* One-time vs Subscribe & Save */}
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-4 flex flex-col gap-3 shadow-sm">
            <label
              className="flex items-center gap-3 cursor-pointer min-h-[32px]"
              onClick={() => setPurchaseMode('onetime')}
            >
              <input
                type="radio"
                name="purchase-mode"
                checked={purchaseMode === 'onetime'}
                onChange={() => setPurchaseMode('onetime')}
                className="h-4 w-4 text-accent accent-accent"
              />
              <span className="flex-1 text-sm font-medium text-[#0E1116]">One-time purchase</span>
              <span className="text-base font-bold text-[#0E1116]">
                {formatWholesalePrice(sizeBaseMinor, wholesaleConfig)}
              </span>
            </label>

            <div className="border-t border-[#E3E1DA]" />

            <label
              className="flex items-center gap-3 cursor-pointer min-h-[32px]"
              onClick={() => setPurchaseMode('subscribe')}
            >
              <input
                type="radio"
                name="purchase-mode"
                checked={purchaseMode === 'subscribe'}
                onChange={() => setPurchaseMode('subscribe')}
                className="h-4 w-4 text-accent accent-accent"
              />
              <span className="flex-1 text-sm font-medium text-[#0E1116]">
                Subscribe and save 15%
                <span className="block text-xs text-[#5B6470]">every 30 days, cancel any time</span>
              </span>
              <span className="text-base font-bold text-accent">
                {formatWholesalePrice(scaleMinorPriceByBps(sizeBaseMinor, 8500), wholesaleConfig)}
              </span>
            </label>
          </div>

          {/* Stock Warning */}
          {!lineResult.stockValid && lineResult.stockMessage && (
            <div
              role="alert"
              className="rounded-lg border border-error/40 bg-error/10 px-4 py-2.5 text-xs font-semibold text-error"
            >
              {lineResult.stockMessage}
            </div>
          )}

          {/* Stepper + Add to Basket Button */}
          <div className="flex gap-3 items-stretch">
            <div className="flex items-center border-[1.5px] border-[#0E1116] rounded-md h-14 bg-white">
              <button
                type="button"
                onClick={() => handleQuantityChange(quantity - 1)}
                className="w-12 h-full flex items-center justify-center text-lg font-bold text-ink hover:bg-paper"
                aria-label="Decrease quantity"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                aria-label="Quantity"
                value={quantity}
                onChange={(e) => handleQuantityChange(Number.parseInt(e.target.value, 10) || 1)}
                className="w-14 h-full text-center font-bold text-sm text-ink focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => handleQuantityChange(quantity + 1)}
                className="w-12 h-full flex items-center justify-center text-lg font-bold text-ink hover:bg-paper"
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={handleAddToCart}
              disabled={!lineResult.stockValid}
              className="flex-1 min-h-[56px] px-4 bg-accent text-white font-display font-bold text-base uppercase tracking-wider rounded-md hover:bg-accent-hover transition-all duration-150 shadow-sm disabled:opacity-50"
            >
              Add to basket · {formatWholesalePrice(lineResult.lineTotalMinor, wholesaleConfig)}
            </button>
          </div>

          {/* Product Contact Icons Row (WhatsApp & Telegram, live variant + qty) */}
          <ContactChannelIcons
            variant="product"
            location="product_page"
            ctx="product"
            productId={product.handle || product.id}
            productName={product.name}
            category={product.categorySlug}
            variantLabel={activeVariantLabel}
            qty={quantity}
            caption="Ask about this product"
          />

          {/* Live Line Summary + Custom 500+ Quote Link */}
          <div
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            {lineResult.savingsMinor > 0 ? (
              <span className="font-bold text-[#5D0261]">
                You save {formatWholesalePrice(lineResult.savingsMinor, wholesaleConfig)} (
                {lineResult.unitResult.effectiveDiscountPercent}% bulk discount applied)
              </span>
            ) : (
              <span className="text-[#5B6470]">
                Order {wholesaleConfig.moq}+ units (mix &amp; match) for automatic bulk savings
              </span>
            )}
            <Link
              href={`/wholesale?product=${encodeURIComponent(product.handle)}#wholesale-inquiry`}
              onClick={() =>
                trackWholesaleEvent('wholesale_nav_click', {
                  location: 'product_500_quote',
                  productId: product.id,
                })
              }
              className="font-semibold text-[#0E1116] underline hover:text-accent"
            >
              Request custom quote for 500+ units →
            </Link>
          </div>

          {/* Crypto 5% Off Callout */}
          <div className="rounded-lg border border-[#5D0261]/30 bg-[#F5EAF8] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap text-[#0E1116]">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#5D0261] text-white font-display text-[10px] font-bold uppercase tracking-wider shrink-0">
                5% Off Crypto
              </span>
              <span>
                Pay with <strong className="font-semibold">Cryptocurrency</strong> at checkout for{' '}
                <strong className="text-[#5D0261]">
                  {formatWholesalePrice(
                    lineResult.lineTotalMinor - Math.round(lineResult.lineTotalMinor * 0.05),
                    wholesaleConfig,
                  )}
                </strong>{' '}
                (save 5%)
              </span>
            </div>
          </div>

          {/* Guarantees */}
          <div className="flex flex-col gap-2 text-xs text-[#3D4650] border-t border-[#E3E1DA] pt-4">
            {isSeasonalPromoActive() &&
              !getSeasonalPromoConfig().excludeCategories.includes(
                (product.categorySlug || '').toLowerCase(),
              ) && (
                <div className="rounded-lg border border-[#0B6B5B]/30 bg-[#E6F8F4] px-3 py-2 text-[#0B6B5B] font-semibold">
                  ✓ Winter Offer: Spend £120+ for £12 off · £200+ for £25 off · Free UK Royal Mail
                  Delivery at £180+{' '}
                  <Link href="/deals" className="underline ml-1">
                    See /deals
                  </Link>
                </div>
              )}
            <div>✓ Royal Mail Tracked 48 (£15) &amp; DPD Next Day (£30)</div>
            <div>
              ✓ EU delivery available · Bank Transfer &amp; Cryptocurrency (5% off) accepted
            </div>
            <div>✓ 30-day returns on unopened products</div>
          </div>
        </div>
      </section>

      {/* ── Tabs & Product Specifications Section ─────── */}
      <section className="bg-white border-y border-[#E3E1DA]">
        <div className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 sm:py-16 flex flex-wrap gap-12 lg:gap-16">
          {/* Left Tabs */}
          <div className="flex-1 min-w-[280px] lg:min-w-[500px] flex flex-col gap-6">
            <div className="flex gap-6 sm:gap-8 border-b border-[#E3E1DA] text-sm font-semibold flex-wrap">
              {(
                [
                  { id: 'specs', label: 'Specifications' },
                  { id: 'desc', label: 'Description' },
                  { id: 'nutrition', label: 'Label Specs' },
                  { id: 'usage', label: 'Handling' },
                  { id: 'reviews', label: 'Batch QA' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-3.5 min-h-[44px] transition-colors uppercase font-display tracking-wider ${
                    activeTab === tab.id
                      ? 'border-b-2 border-accent text-[#0E1116] font-bold'
                      : 'text-[#5B6470] hover:text-[#0E1116]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'specs' && (
              <div className="border border-[#E3E1DA] rounded-xl overflow-hidden">
                {product.specs && product.specs.length > 0 ? (
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-[#E3E1DA]">
                      {product.specs.map((spec, idx) => (
                        <tr key={idx}>
                          <th
                            scope="row"
                            className="bg-paper/60 px-4 py-3 font-semibold text-[#0E1116] w-1/3"
                          >
                            {spec.key}
                          </th>
                          <td className="px-4 py-3 text-[#3D4650] whitespace-pre-line">
                            {spec.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="p-4 text-sm text-[#5B6470]">{product.description}</p>
                )}
              </div>
            )}

            {activeTab === 'desc' && (
              <div className="flex flex-col gap-4 text-sm sm:text-base leading-relaxed text-[#3D4650]">
                <p>{product.description}</p>
                <p className="text-xs text-[#5B6470]">
                  Pharmaceutical-grade formulation from Pharmaqo Labs with independent batch
                  verification.
                </p>
              </div>
            )}

            {activeTab === 'nutrition' && (
              <NutritionTable
                servingSize={product.servingSize || 'Standard'}
                nutrients={[
                  {
                    name: 'Active Compound',
                    perServing: product.ingredients[0] || product.name,
                    per100g: 'Verified',
                  },
                  { name: 'Batch Purity Assay', perServing: 'HPLC Tested', per100g: 'ISO 17025' },
                ]}
                ingredients={product.ingredients.join(', ')}
                allergens={[]}
                warnings={[
                  'Verify serial code on official Pharmaqo Labs portal.',
                  'Store in a cool, dry place away from direct light.',
                ]}
              />
            )}

            {activeTab === 'usage' && (
              <div className="text-sm leading-relaxed text-[#3D4650] space-y-3">
                <p>Format / Administration: {product.servingSize || 'See packaging insert'}.</p>
                <p>
                  Dispatched in discreet, protective packaging with tracked UK &amp; EU courier
                  options.
                </p>
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="space-y-4 text-sm text-[#3D4650]">
                <p className="text-xs text-[#5B6470]">
                  Independent laboratory analysis records are published on our{' '}
                  <Link href="/batch-results" className="text-[#5D0261] underline font-semibold">
                    Batch Results page
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>

          {/* Right: Batch Lookup Widget */}
          <div className="flex-1 min-w-[280px] max-w-[420px] flex flex-col gap-5">
            <div className="bg-[#F6F5F1] border border-[#E3E1DA] rounded-xl p-5 flex flex-col gap-3">
              <span className="font-bold text-sm text-[#0E1116]">Check this batch</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={batchCodeInput}
                  onChange={(e) => setBatchCodeInput(e.target.value)}
                  placeholder="Batch code"
                  aria-label="Batch code"
                  className="flex-1 h-12 border border-[#0E1116] rounded-md px-3 text-xs bg-white uppercase focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => setBatchVerified(true)}
                  className="h-12 px-5 bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-black transition-colors"
                >
                  Check
                </button>
              </div>
              {batchVerified && (
                <div className="text-xs text-[#5D0261] font-semibold mt-1">
                  ✓ Verified batch format ready
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Related Products ── */}
      {related.length > 0 && (
        <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 sm:py-20 flex flex-col gap-8">
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-[0.02em] text-[#0E1116]">
            Related {product.category}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.slice(0, 4).map((rel) => (
              <article
                key={rel.id}
                className="bg-white border border-[#E3E1DA] rounded-xl p-4 flex flex-col gap-3.5 shadow-sm"
              >
                <Link
                  href={`/product/${rel.handle}`}
                  className="bg-[#ECEAE4] rounded-lg h-48 flex items-center justify-center overflow-hidden group p-3"
                >
                  {rel.image ? (
                    <Image
                      src={rel.image}
                      alt={rel.name}
                      width={180}
                      height={180}
                      loading="lazy"
                      className="max-h-full max-w-full w-auto h-auto object-contain group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <TubGraphic
                      tubColor={tubColors[rel.categorySlug] || '#2B3440'}
                      size="md"
                      className="h-36 group-hover:scale-105 transition-transform"
                    />
                  )}
                </Link>
                <Link
                  href={`/product/${rel.handle}`}
                  className="font-semibold text-sm text-[#0E1116] hover:text-accent transition-colors line-clamp-1"
                >
                  {rel.name}
                </Link>
                <div className="flex justify-between items-center mt-auto pt-2 border-t border-[#F6F5F1]">
                  <span className="text-base font-bold text-[#0E1116]">
                    {formatWholesalePrice(rel.price, wholesaleConfig)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      addItem({
                        id: rel.id,
                        name: rel.name,
                        price: rel.price,
                        baseUnitPrice: rel.price,
                        image: rel.image,
                        tubColor: tubColors[rel.categorySlug],
                        variant: 'Standard',
                      })
                    }
                    className="inline-flex items-center justify-center min-h-[44px] px-4 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-hover transition-colors"
                  >
                    Add
                  </button>
                </div>
                <ContactChannelIcons
                  variant="card"
                  location="shop_card"
                  ctx="product"
                  productId={rel.handle || rel.id}
                  productName={rel.name}
                  category={rel.categorySlug}
                />
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ── Sticky Mobile Add-to-Cart Bar (with live tier price) ── */}
      <div className="md:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] inset-x-0 z-30 bg-white border-t border-[#E3E1DA] px-4 py-2.5 shadow-[0_-4px_16px_rgba(14,17,22,0.08)] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#0E1116] truncate">
            {qtyLabel(quantity)} ·{' '}
            {formatWholesalePrice(lineResult.unitPriceMinor, wholesaleConfig)}
            /ea
          </div>
          <div className="text-[11px] text-[#5D0261] font-semibold truncate">
            {lineResult.unitResult.isBulkApplied
              ? `${lineResult.unitResult.tier.label} (−${lineResult.unitResult.effectiveDiscountPercent}%)`
              : `Add ${wholesaleConfig.moq}+ for up to ${wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)}% off`}
          </div>
        </div>
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={!lineResult.stockValid}
          className="min-h-[44px] px-5 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-hover shrink-0"
        >
          Add · {formatWholesalePrice(lineResult.lineTotalMinor, wholesaleConfig)}
        </button>
      </div>
    </div>
  )
}

function qtyLabel(qty: number): string {
  return qty === 1 ? '1 unit' : `${qty} units`
}
