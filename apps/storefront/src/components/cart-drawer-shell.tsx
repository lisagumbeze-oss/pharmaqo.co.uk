'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/context/cart-context'
import { TubGraphic } from '@pharmaqo/ui'
import { formatWholesalePrice, MIN_ORDER_SUBTOTAL_MINOR } from '@/lib/wholesale'
import { products } from '@/lib/data'

export default function CartDrawerShell() {
  const {
    isOpen,
    closeCart,
    items,
    pricedLines,
    removeItem,
    updateQuantity,
    subtotal,
    totalSavings,
    promoEvaluation,
    promoDiscountMinor,
    itemCount,
    freeDeliveryThreshold,
    wholesaleConfig,
    addItem,
  } = useCart()

  if (!isOpen) return null

  const netSubtotal = Math.max(0, subtotal - promoDiscountMinor)
  const differencePence = Math.max(0, freeDeliveryThreshold - netSubtotal)
  const isFreeDelivery = promoEvaluation.freeUkShippingUnlocked
  const progressPercent = Math.min(100, Math.round((netSubtotal / freeDeliveryThreshold) * 100))
  const meetsMinimumOrder = subtotal >= MIN_ORDER_SUBTOTAL_MINOR
  const minOrderShortfallPence = Math.max(0, MIN_ORDER_SUBTOTAL_MINOR - subtotal)

  const crossSell = products[0]

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-ink/40 backdrop-blur-sm transition-opacity"
        onClick={closeCart}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl transition-transform"
        role="dialog"
        aria-label="Your basket"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-ink">
            Your Basket ({itemCount})
          </h2>
          <button
            type="button"
            onClick={closeCart}
            className="flex h-11 w-11 items-center justify-center rounded-md text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-accent"
            aria-label="Close basket"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Free delivery threshold progress bar */}
        <div className="border-b border-border bg-paper px-6 py-3.5">
          <p className="text-xs font-medium text-ink">
            {isFreeDelivery ? (
              <span className="font-semibold text-[#5D0261]">
                ✓ You have unlocked Free UK Delivery!
              </span>
            ) : (
              <>
                You are {formatWholesalePrice(differencePence, wholesaleConfig)} away from free UK
                delivery
              </>
            )}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border">
            <div
              className="h-full bg-accent transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {totalSavings > 0 && (
            <p className="mt-2 text-xs font-bold text-[#5D0261]">
              Wholesale tier savings active: −{formatWholesalePrice(totalSavings, wholesaleConfig)}
            </p>
          )}
        </div>

        {/* Items list */}
        <div className="flex-1 overflow-y-auto px-6 divide-y divide-border">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <TubGraphic size="md" tubColor="#5B6470" className="opacity-40" />
              <p className="mt-4 font-display text-lg font-bold uppercase text-ink">
                Your basket is empty
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Order single tubs or build a wholesale multi-SKU order
              </p>
              <div className="mt-6 flex flex-wrap gap-2 justify-center">
                <Link
                  href="/shop"
                  onClick={closeCart}
                  className="inline-flex h-11 items-center justify-center rounded-md bg-accent px-5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-accent-hover"
                >
                  Shop all products
                </Link>
                <Link
                  href="/wholesale"
                  onClick={closeCart}
                  className="inline-flex h-11 items-center justify-center rounded-md border border-ink px-5 font-display text-xs font-bold uppercase tracking-wider text-ink hover:bg-paper"
                >
                  Bulk Builder
                </Link>
              </div>
            </div>
          ) : (
            items.map((item) => {
              const priced = pricedLines.find(
                (l) => l.productId === item.id && l.variantKey === (item.variant || 'Standard'),
              )
              const lineTotal = priced ? priced.lineTotalMinor : item.price * item.quantity
              return (
                <div key={`${item.id}-${item.variant || 'Standard'}`} className="flex gap-4 py-4">
                  <div className="flex h-20 w-20 flex-none items-center justify-center rounded-lg bg-paper p-2 overflow-hidden">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt={item.name}
                        width={64}
                        height={64}
                        className="max-h-full max-w-full w-auto h-auto object-contain"
                      />
                    ) : (
                      <TubGraphic
                        size="sm"
                        tubColor={item.tubColor || '#2B3440'}
                        className="h-14"
                      />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between min-w-0">
                    <div className="flex justify-between gap-2">
                      <Link
                        href={`/product/${item.id}`}
                        onClick={closeCart}
                        className="text-sm font-semibold text-ink leading-tight hover:text-accent truncate"
                      >
                        {item.name}
                      </Link>
                      <span className="text-sm font-bold text-ink shrink-0">
                        {formatWholesalePrice(lineTotal, wholesaleConfig)}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                      <span>{formatWholesalePrice(item.price, wholesaleConfig)} / ea</span>
                      {item.variant && <span>· {item.variant}</span>}
                      {priced?.unitResult.isBulkApplied && (
                        <span className="rounded-full bg-[#F5EAF8] px-2 py-0.5 font-bold text-[#5D0261]">
                          {priced.unitResult.tier.label} (−
                          {priced.unitResult.effectiveDiscountPercent}
                          %)
                        </span>
                      )}
                    </div>

                    {priced?.nextTier && (
                      <p className="mt-1 text-[11px] font-medium text-[#5D0261]">
                        Add {priced.nextTier.unitsNeeded} more to reach{' '}
                        {priced.nextTier.nextTier.label} (
                        {priced.nextTier.nextTier.effectiveDiscountPercent}% off)
                      </p>
                    )}

                    <div className="mt-2 flex items-center justify-between">
                      {/* Stepper */}
                      <div className="inline-flex h-10 items-center border border-ink rounded-md">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity - 1, item.variant)}
                          className="flex h-full w-9 items-center justify-center text-ink hover:bg-paper"
                          aria-label={`Decrease quantity of ${item.name}`}
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-xs font-bold text-ink">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity + 1, item.variant)}
                          className="flex h-full w-9 items-center justify-center text-ink hover:bg-paper"
                          aria-label={`Increase quantity of ${item.name}`}
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item.id, item.variant)}
                        className="text-xs text-ink-muted underline transition-colors hover:text-error"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}

          {/* Cross sell recommendation */}
          {crossSell && (
            <div className="py-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink mb-3">
                Popular Wholesale Add-on
              </p>
              <div className="flex items-center gap-3 rounded-xl border border-border p-3 bg-paper/50">
                <div className="flex h-14 w-14 flex-none items-center justify-center rounded-lg bg-paper p-1 overflow-hidden">
                  {crossSell.image ? (
                    <Image
                      src={crossSell.image}
                      alt={crossSell.name}
                      width={48}
                      height={48}
                      className="max-h-full max-w-full w-auto h-auto object-contain"
                    />
                  ) : (
                    <TubGraphic size="sm" tubColor="#5D0261" className="h-10" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-ink truncate">{crossSell.name}</p>
                  <p className="text-xs text-ink-muted">
                    {formatWholesalePrice(crossSell.price, wholesaleConfig)} · Bulk 10+ eligible
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    addItem({
                      id: crossSell.id,
                      name: crossSell.name,
                      variant: 'Standard',
                      price: crossSell.price,
                      baseUnitPrice: crossSell.price,
                      image: crossSell.image,
                    })
                  }
                  className="flex h-10 items-center justify-center rounded-md border-[1.5px] border-ink bg-transparent px-3 text-xs font-bold text-ink hover:bg-ink hover:text-paper"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border bg-surface p-6 shadow-[0_-8px_24px_rgba(14,17,22,0.06)]">
          {totalSavings > 0 && (
            <div className="flex justify-between text-xs font-bold text-[#5D0261] mb-1">
              <span>Wholesale Savings</span>
              <span>−{formatWholesalePrice(totalSavings, wholesaleConfig)}</span>
            </div>
          )}
          {promoDiscountMinor > 0 && (
            <div className="flex justify-between text-xs font-bold text-[#0B6B5B] mb-1">
              <span>{promoEvaluation.appliedTier?.label || 'Winter Offer'}</span>
              <span>−{formatWholesalePrice(promoDiscountMinor, wholesaleConfig)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-ink">
            <span>Subtotal</span>
            <span>{formatWholesalePrice(netSubtotal, wholesaleConfig)}</span>
          </div>
          <p className="mt-1 text-xs text-[#5D0261] font-semibold">
            Save 5% when paying with Cryptocurrency at checkout.
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            VAT (20%) &amp; delivery (
            {isFreeDelivery ? 'Free UK Royal Mail' : 'Royal Mail £15 / DPD £30'}) calculated at
            checkout.
          </p>

          {!meetsMinimumOrder && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              Minimum order amount is £100.00. Add{' '}
              {formatWholesalePrice(minOrderShortfallPence, wholesaleConfig)} more to checkout.
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2">
            {meetsMinimumOrder ? (
              <Link
                href="/checkout"
                onClick={closeCart}
                className="flex h-12 w-full items-center justify-center rounded-md bg-accent font-display text-sm font-bold uppercase tracking-wider text-white transition-all hover:bg-accent-hover hover:shadow-md"
              >
                Checkout
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex h-12 w-full items-center justify-center rounded-md bg-[#E3E1DA] font-display text-sm font-bold uppercase tracking-wider text-[#5B6470] cursor-not-allowed"
              >
                Minimum Order £100.00
              </button>
            )}
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/cart"
                onClick={closeCart}
                className="flex h-10 items-center font-display text-xs font-semibold uppercase tracking-wider text-ink-muted underline hover:text-ink"
              >
                View Basket
              </Link>
              <Link
                href="/wholesale"
                onClick={closeCart}
                className="flex h-10 items-center font-display text-xs font-semibold uppercase tracking-wider text-[#5D0261] underline hover:text-ink"
              >
                Bulk Order Builder
              </Link>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
