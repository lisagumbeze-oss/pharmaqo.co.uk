'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/context/cart-context'
import { TubGraphic } from '@pharmaqo/ui'
import { formatWholesalePrice, MIN_ORDER_SUBTOTAL_MINOR } from '@/lib/wholesale'
import { getProductByHandle, products } from '@/lib/data'
import WholesaleInvoiceActions from '@/components/wholesale-invoice-actions'
import ContactChannelIcons from '@/components/contact-channel-icons'

export default function CartPage() {
  const {
    items,
    pricedLines,
    pricedCart,
    removeItem,
    updateQuantity,
    subtotal,
    retailSubtotal,
    totalSavings,
    promoEvaluation,
    promoDiscountMinor,
    freeDeliveryThreshold,
    wholesaleConfig,
  } = useCart()

  const netSubtotalPence = Math.max(0, subtotal - promoDiscountMinor)
  const differencePence = Math.max(0, freeDeliveryThreshold - netSubtotalPence)
  const isFreeDelivery = promoEvaluation.freeUkShippingUnlocked
  const deliveryPence = isFreeDelivery ? 0 : 1500
  const vatPence = Math.round(netSubtotalPence * 0.2)
  const totalPence = netSubtotalPence + deliveryPence + vatPence
  const meetsMinimumOrder = subtotal >= MIN_ORDER_SUBTOTAL_MINOR
  const minOrderShortfallPence = Math.max(0, MIN_ORDER_SUBTOTAL_MINOR - subtotal)

  return (
    <div className="w-full bg-[#F6F5F1] py-10 sm:py-14 min-h-screen">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-[#5B6470] mb-6">
          <Link href="/" className="hover:text-accent transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#0E1116] font-medium">Basket</span>
        </nav>

        <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase tracking-[0.02em] text-[#0E1116]">
          Your Basket ({pricedCart.totalUnits})
        </h1>

        {items.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-12 text-center mt-8 max-w-md mx-auto">
            <TubGraphic size="md" tubColor="#5B6470" className="mx-auto opacity-50" />
            <h2 className="font-display font-bold text-2xl uppercase mt-4 text-[#0E1116]">
              Your basket is empty
            </h2>
            <p className="text-xs text-[#5B6470] mt-1">
              Add retail tubs or build a wholesale order with 5–15% bulk tier discounts.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/shop"
                className="inline-flex h-12 px-6 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-hover items-center"
              >
                Shop All Products
              </Link>
              <Link
                href="/wholesale"
                className="inline-flex h-12 px-6 border border-[#0E1116] text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-paper items-center"
              >
                Bulk Order Builder
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-3 items-start">
            {/* Items Column */}
            <div className="lg:col-span-2 bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-8 shadow-sm">
              {/* Free delivery & seasonal spend progress banner */}
              <div className="border border-[#E3E1DA] bg-paper rounded-lg p-4 mb-6 space-y-2">
                <p className="text-xs font-semibold text-[#0E1116]">
                  {isFreeDelivery ? (
                    <span className="text-[#0B6B5B]">
                      ✓ You unlocked Free UK Royal Mail Tracked 48 Delivery (£15.00 saved)!
                    </span>
                  ) : (
                    <>
                      Add{' '}
                      <strong className="text-[#5D0261]">
                        {formatWholesalePrice(differencePence, wholesaleConfig)}
                      </strong>{' '}
                      more for Free UK Tracked 48 Delivery (at{' '}
                      {formatWholesalePrice(freeDeliveryThreshold, wholesaleConfig)})
                    </>
                  )}
                </p>
                {promoEvaluation.active && promoEvaluation.nextSpendTier && (
                  <p className="text-[11px] font-medium text-[#5D0261]">
                    Add{' '}
                    {formatWholesalePrice(
                      promoEvaluation.nextSpendTier.amountNeededMinor,
                      wholesaleConfig,
                    )}{' '}
                    more in eligible retail items to unlock{' '}
                    <strong>{promoEvaluation.nextSpendTier.tier.label}</strong>
                  </p>
                )}
                <div className="h-2 w-full rounded-full bg-[#E3E1DA] overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (netSubtotalPence / freeDeliveryThreshold) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {pricedCart.stockErrors.length > 0 && (
                <div
                  role="alert"
                  className="mb-6 rounded-lg border border-error/40 bg-error/10 p-4 text-xs font-semibold text-error"
                >
                  {pricedCart.stockErrors.map((e) => e.message).join(' ')}
                </div>
              )}

              {/* Items List */}
              <div className="divide-y divide-[#E3E1DA]">
                {items.map((it) => {
                  const priced = pricedLines.find(
                    (l) => l.productId === it.id && l.variantKey === (it.variant || 'Standard'),
                  )
                  const lineTotal = priced ? priced.lineTotalMinor : it.price * it.quantity
                  const nextTier = priced?.nextTier

                  return (
                    <div
                      key={`${it.id}-${it.variant || 'Standard'}`}
                      className="py-5 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap gap-4 items-center justify-between">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-16 h-16 rounded-lg bg-paper flex items-center justify-center shrink-0 p-1.5 overflow-hidden">
                            {it.image ? (
                              <Image
                                src={it.image}
                                alt={it.name}
                                width={56}
                                height={56}
                                className="max-h-full max-w-full w-auto h-auto object-contain"
                              />
                            ) : (
                              <TubGraphic
                                tubColor={it.tubColor || '#2B3440'}
                                size="sm"
                                className="h-11"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/product/${it.id}`}
                              className="font-semibold text-base text-[#0E1116] hover:text-accent transition-colors block truncate"
                            >
                              {it.name}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6470] mt-0.5">
                              <span>{formatWholesalePrice(it.price, wholesaleConfig)} / unit</span>
                              {it.variant && <span>· {it.variant}</span>}
                              {priced?.unitResult.isBulkApplied && (
                                <span className="rounded-full bg-[#F5EAF8] px-2.5 py-0.5 font-bold text-[#5D0261]">
                                  {priced.unitResult.tier.label} (−
                                  {priced.unitResult.effectiveDiscountPercent}%)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-5">
                          {/* Quantity Stepper */}
                          <div className="flex items-center border border-[#0E1116] rounded-md h-11 bg-white">
                            <button
                              type="button"
                              onClick={() => updateQuantity(it.id, it.quantity - 1, it.variant)}
                              aria-label={`Decrease quantity for ${it.name}`}
                              className="w-10 h-full flex items-center justify-center text-sm font-bold text-ink hover:bg-paper"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              inputMode="numeric"
                              aria-label={`Quantity for ${it.name}`}
                              value={it.quantity}
                              onChange={(e) => {
                                const parsed = Number.parseInt(e.target.value, 10)
                                if (Number.isFinite(parsed) && parsed >= 1) {
                                  updateQuantity(it.id, parsed, it.variant)
                                }
                              }}
                              className="w-12 text-center text-xs font-bold text-ink focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateQuantity(it.id, it.quantity + 1, it.variant)}
                              aria-label={`Increase quantity for ${it.name}`}
                              className="w-10 h-full flex items-center justify-center text-sm font-bold text-ink hover:bg-paper"
                            >
                              +
                            </button>
                          </div>

                          <div className="text-right min-w-[85px]">
                            <span className="font-bold text-base text-[#0E1116] block">
                              {formatWholesalePrice(lineTotal, wholesaleConfig)}
                            </span>
                            {priced && priced.savingsMinor > 0 && (
                              <span className="text-[11px] font-semibold text-[#5D0261] block">
                                Saved {formatWholesalePrice(priced.savingsMinor, wholesaleConfig)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(it.id, it.variant)}
                            className="text-xs text-[#5B6470] underline hover:text-error transition-colors min-h-[44px] px-1"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {/* Tier Progress Nudge */}
                      {nextTier && (
                        <div
                          aria-live="polite"
                          className="rounded-lg bg-[#F5EAF8]/70 border border-[#5D0261]/25 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-[#5D0261] font-semibold">
                            Add {nextTier.unitsNeeded} more to reach {nextTier.nextTier.label} (
                            {nextTier.nextTier.effectiveDiscountPercent}% off ·{' '}
                            {formatWholesalePrice(
                              nextTier.nextTier.unitPriceMinor,
                              wholesaleConfig,
                            )}
                            /ea)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(it.id, it.quantity + nextTier.unitsNeeded, it.variant)
                            }
                            className="px-3 py-1 rounded bg-[#0E1116] text-white font-display font-bold uppercase text-[11px] hover:bg-black"
                          >
                            +{nextTier.unitsNeeded} units
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              <div className="mt-8 pt-4 border-t border-[#E3E1DA] flex flex-wrap gap-4 justify-between">
                <Link
                  href="/shop"
                  className="font-display font-semibold text-xs uppercase tracking-wider text-[#0E1116] underline hover:text-accent"
                >
                  ← Continue Shopping
                </Link>
                <Link
                  href="/wholesale"
                  className="font-display font-semibold text-xs uppercase tracking-wider text-[#5D0261] underline hover:text-accent"
                >
                  Open Bulk Order Builder →
                </Link>
              </div>
            </div>

            {/* Order Summary Column */}
            <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 shadow-sm sticky top-24 flex flex-col gap-4">
              <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116]">
                Order Summary
              </h2>
              <div className="space-y-2 text-xs text-[#5B6470] border-b border-[#E3E1DA] pb-4">
                {totalSavings > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Retail Value</span>
                      <span className="font-medium text-ink">
                        {formatWholesalePrice(retailSubtotal, wholesaleConfig)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5D0261] font-bold">
                      <span>Wholesale Tier Savings</span>
                      <span>−{formatWholesalePrice(totalSavings, wholesaleConfig)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-bold text-ink">
                    {formatWholesalePrice(subtotal, wholesaleConfig)}
                  </span>
                </div>
                {promoDiscountMinor > 0 && (
                  <div className="flex justify-between text-[#0B6B5B] font-bold">
                    <span>{promoEvaluation.appliedTier?.label || 'Winter Offer'}</span>
                    <span>−{formatWholesalePrice(promoDiscountMinor, wholesaleConfig)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery (UK Royal Mail Tracked 48)</span>
                  <span className="font-bold text-ink">
                    {deliveryPence === 0
                      ? 'Free (£15 saved)'
                      : formatWholesalePrice(deliveryPence, wholesaleConfig)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>VAT (20%)</span>
                  <span className="font-bold text-ink">
                    {formatWholesalePrice(vatPence, wholesaleConfig)}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-baseline pt-1">
                <span className="font-display font-bold text-base uppercase text-[#0E1116]">
                  Total
                </span>
                <span className="font-display font-bold text-2xl text-[#0E1116]">
                  {formatWholesalePrice(totalPence, wholesaleConfig)}
                </span>
              </div>

              <WholesaleInvoiceActions
                items={items
                  .map((it) => {
                    const product =
                      getProductByHandle(it.id) || products.find((p) => p.id === it.id)
                    if (!product || it.quantity <= 0) return null
                    return {
                      product,
                      variant: it.variant || 'Standard',
                      quantity: it.quantity,
                    }
                  })
                  .filter((entry): entry is NonNullable<typeof entry> => entry !== null)}
                config={wholesaleConfig}
              />

              {!meetsMinimumOrder && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900"
                >
                  Minimum order amount is £100.00. Add{' '}
                  {formatWholesalePrice(minOrderShortfallPence, wholesaleConfig)} more to proceed to
                  checkout.
                </div>
              )}

              {meetsMinimumOrder ? (
                <Link
                  href="/checkout"
                  className="w-full min-h-[48px] bg-accent text-white font-display font-bold text-sm uppercase tracking-wider rounded-md hover:bg-accent-hover flex items-center justify-center transition-colors shadow-md"
                >
                  Proceed to Checkout
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[48px] bg-[#E3E1DA] text-[#5B6470] font-display font-bold text-sm uppercase tracking-wider rounded-md flex items-center justify-center cursor-not-allowed"
                >
                  Minimum Order £100.00
                </button>
              )}

              <div className="pt-3 border-t border-[#E3E1DA] flex items-center justify-between gap-2">
                <ContactChannelIcons
                  variant="inline"
                  location="cart"
                  ctx="cart"
                  items={items.map((it) => ({
                    id: it.id,
                    qty: it.quantity,
                    variant: it.variant,
                  }))}
                  page="/cart"
                  caption="Need help with your order?"
                  className="w-full justify-between"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
