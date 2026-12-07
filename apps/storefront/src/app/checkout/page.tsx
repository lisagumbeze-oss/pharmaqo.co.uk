'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/context/cart-context'
import { TubGraphic } from '@pharmaqo/ui'
import { formatWholesalePrice } from '@/lib/wholesale'
import type { WholesaleOrderRecord } from '@/lib/wholesale-server'

export default function CheckoutPage() {
  const {
    items,
    pricedLines,
    pricedCart,
    subtotal,
    retailSubtotal,
    totalSavings,
    clearCart,
    wholesaleConfig,
  } = useCart()

  const [deliveryMethod, setDeliveryMethod] = useState<'standard' | 'express'>('standard')
  const [customerEmail, setCustomerEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [addressLine1, setAddressLine1] = useState('')
  const [city, setCity] = useState('')
  const [postcode, setPostcode] = useState('')
  const [country, setCountry] = useState('GB')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmedOrder, setConfirmedOrder] = useState<WholesaleOrderRecord | null>(null)

  const isFreeStandard = subtotal >= 4000
  const deliveryCostPence = deliveryMethod === 'standard' ? (isFreeStandard ? 0 : 399) : 599
  const vatPence = Math.round((subtotal * 20) / 120)
  const totalPence = subtotal + deliveryCostPence

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    setSubmitting(true)

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerEmail,
          customerName: `${firstName} ${lastName}`.trim(),
          addressLine1,
          city,
          postcode,
          country,
          deliveryMethod,
          items: items.map((it) => ({
            productId: it.id,
            variant: it.variant || 'Standard',
            quantity: it.quantity,
          })),
        }),
      })
      const data = (await res.json()) as { error?: string; order?: WholesaleOrderRecord }
      if (!res.ok || !data.order) {
        setSubmitError(data.error || 'Unable to validate and place order.')
      } else {
        setConfirmedOrder(data.order)
        clearCart()
      }
    } catch {
      setSubmitError('Network error while validating order. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (confirmedOrder) {
    return (
      <div className="max-w-[820px] mx-auto px-6 py-16 flex flex-col items-center gap-6">
        <div className="w-16 h-16 rounded-full bg-[#E6F8F4] text-[#0B6B5B] flex items-center justify-center text-3xl font-bold">
          ✓
        </div>
        <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase text-[#0E1116] text-center">
          Thank you for your order!
        </h1>
        <p className="text-base text-[#5B6470] max-w-md text-center">
          Order reference:{' '}
          <strong className="text-ink font-mono">{confirmedOrder.reference}</strong>. Confirmation
          has been prepared for <strong>{confirmedOrder.customerEmail}</strong>.
        </p>

        {/* Server-Verified Savings Summary */}
        <div className="w-full bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E1DA] pb-3">
            <h2 className="font-display font-bold text-lg uppercase text-[#0E1116]">
              Verified Order &amp; Tier Savings Summary
            </h2>
            {confirmedOrder.savingsMinor > 0 && (
              <span className="rounded-full bg-[#E6F8F4] px-3 py-1 text-xs font-bold text-[#0B6B5B]">
                You saved {formatWholesalePrice(confirmedOrder.savingsMinor, wholesaleConfig)}
              </span>
            )}
          </div>

          <div className="divide-y divide-[#E3E1DA] text-xs">
            {confirmedOrder.lines.map((line, i) => (
              <div key={i} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-bold text-[#0E1116]">{line.productName}</span>
                  <span className="text-[#5B6470] block">
                    {line.quantity} × {formatWholesalePrice(line.unitPriceMinor, wholesaleConfig)} ·{' '}
                    {line.tierSnapshot.tierLabel}
                    {line.tierSnapshot.effectiveDiscountPercent > 0
                      ? ` (−${line.tierSnapshot.effectiveDiscountPercent}%)`
                      : ''}
                  </span>
                </div>
                <span className="font-bold text-[#0E1116]">
                  {formatWholesalePrice(line.lineTotalMinor, wholesaleConfig)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-[#E3E1DA] pt-3 space-y-1.5 text-xs text-[#5B6470]">
            {confirmedOrder.savingsMinor > 0 && (
              <div className="flex justify-between text-[#0B6B5B] font-bold">
                <span>Total Wholesale Savings</span>
                <span>−{formatWholesalePrice(confirmedOrder.savingsMinor, wholesaleConfig)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-bold text-[#0E1116]">
                {formatWholesalePrice(confirmedOrder.subtotalMinor, wholesaleConfig)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Delivery</span>
              <span className="font-bold text-[#0E1116]">
                {confirmedOrder.deliveryCostMinor === 0
                  ? 'Free'
                  : formatWholesalePrice(confirmedOrder.deliveryCostMinor, wholesaleConfig)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#0E1116] pt-2 border-t border-[#E3E1DA]">
              <span>Total Paid</span>
              <span>{formatWholesalePrice(confirmedOrder.totalMinor, wholesaleConfig)}</span>
            </div>
          </div>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-[48px] px-8 bg-accent text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-hover items-center"
        >
          Return to Storefront
        </Link>
      </div>
    )
  }

  return (
    <div className="w-full bg-[#F6F5F1] py-10 sm:py-14">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-[#5B6470] mb-6">
          <Link href="/" className="hover:text-accent transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href="/cart" className="hover:text-accent transition-colors">
            Basket
          </Link>
          <span>/</span>
          <span className="text-[#0E1116] font-medium">Checkout</span>
        </nav>

        <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase tracking-[0.02em] text-[#0E1116]">
          Checkout
        </h1>

        {items.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-10 mt-8 text-center max-w-md mx-auto">
            <p className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              Your basket is empty
            </p>
            <p className="text-xs text-[#5B6470] mt-2">
              Add products or build a wholesale bulk order before checking out.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                href="/shop"
                className="inline-flex min-h-[44px] px-5 bg-accent text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md items-center"
              >
                Shop Products
              </Link>
              <Link
                href="/wholesale"
                className="inline-flex min-h-[44px] px-5 border border-[#0E1116] text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md items-center"
              >
                Bulk Builder
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-3 items-start">
            {/* Main Checkout Form */}
            <form onSubmit={handlePlaceOrder} className="space-y-8 lg:col-span-2">
              <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-7 shadow-sm">
                <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116] mb-4">
                  1. Contact &amp; Customer Details
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="c-email"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Email address for tracking updates
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@email.com"
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="c-fname"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      First Name
                    </label>
                    <input
                      id="c-fname"
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="c-lname"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Last Name
                    </label>
                    <input
                      id="c-lname"
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery Address */}
              <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-7 shadow-sm">
                <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116] mb-4">
                  2. Delivery Address
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="c-addr"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Address Line 1
                    </label>
                    <input
                      id="c-addr"
                      type="text"
                      required
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      placeholder="House number and street"
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="c-city"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Town / City
                    </label>
                    <input
                      id="c-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="c-postcode"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Postcode
                    </label>
                    <input
                      id="c-postcode"
                      type="text"
                      required
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value)}
                      placeholder="e.g. SW1A 1AA"
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white uppercase focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="c-country"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Country
                    </label>
                    <select
                      id="c-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-3 text-sm bg-white focus:outline-none focus:border-accent"
                    >
                      <option value="GB">United Kingdom (Royal Mail / DPD)</option>
                      <option value="IE">Ireland (DPD Europe)</option>
                      <option value="FR">France</option>
                      <option value="DE">Germany</option>
                      <option value="NL">Netherlands</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Delivery Method */}
              <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-7 shadow-sm">
                <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116] mb-4">
                  3. Delivery Method
                </h2>
                <div className="space-y-3">
                  <label
                    className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer transition-colors ${
                      deliveryMethod === 'standard'
                        ? 'border-[#0E1116] bg-paper/60'
                        : 'border-[#CFCDC5]'
                    }`}
                    onClick={() => setDeliveryMethod('standard')}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="delivery-method"
                        checked={deliveryMethod === 'standard'}
                        onChange={() => setDeliveryMethod('standard')}
                        className="accent-accent"
                      />
                      <div>
                        <span className="font-bold text-sm text-[#0E1116] block">
                          Royal Mail Tracked 48
                        </span>
                        <span className="text-xs text-[#5B6470]">2–3 business days</span>
                      </div>
                    </div>
                    <span className="font-bold text-sm text-[#0E1116]">
                      {isFreeStandard ? 'Free' : '£3.99'}
                    </span>
                  </label>

                  <label
                    className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer transition-colors ${
                      deliveryMethod === 'express'
                        ? 'border-[#0E1116] bg-paper/60'
                        : 'border-[#CFCDC5]'
                    }`}
                    onClick={() => setDeliveryMethod('express')}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="delivery-method"
                        checked={deliveryMethod === 'express'}
                        onChange={() => setDeliveryMethod('express')}
                        className="accent-accent"
                      />
                      <div>
                        <span className="font-bold text-sm text-[#0E1116] block">
                          DPD Next Day Priority
                        </span>
                        <span className="text-xs text-[#5B6470]">Next working day dispatch</span>
                      </div>
                    </div>
                    <span className="font-bold text-sm text-[#0E1116]">£5.99</span>
                  </label>
                </div>
              </div>

              {/* Payment Method Shell (existing flow preserved) */}
              <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-7 shadow-sm">
                <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116] mb-3">
                  4. Payment
                </h2>
                <p className="text-xs text-[#5B6470] mb-4">
                  Encrypted and processed securely via Medusa.js backend + Stripe.
                </p>
                <div className="border border-[#CFCDC5] rounded-md p-4 bg-paper/30 space-y-3">
                  <div>
                    <label
                      htmlFor="c-card"
                      className="block text-xs font-semibold text-[#0E1116] mb-1"
                    >
                      Card Number
                    </label>
                    <input
                      id="c-card"
                      type="text"
                      required
                      placeholder="4242 •••• •••• 4242"
                      className="w-full h-11 border border-[#CFCDC5] rounded-md px-3 text-sm bg-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="c-exp"
                        className="block text-xs font-semibold text-[#0E1116] mb-1"
                      >
                        Expiry
                      </label>
                      <input
                        id="c-exp"
                        type="text"
                        required
                        placeholder="MM / YY"
                        className="w-full h-11 border border-[#CFCDC5] rounded-md px-3 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="c-cvc"
                        className="block text-xs font-semibold text-[#0E1116] mb-1"
                      >
                        CVC
                      </label>
                      <input
                        id="c-cvc"
                        type="text"
                        required
                        placeholder="123"
                        className="w-full h-11 border border-[#CFCDC5] rounded-md px-3 text-sm bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-error/40 bg-error/10 p-4 text-xs font-semibold text-error"
                >
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || pricedCart.stockErrors.length > 0}
                className="w-full h-14 bg-accent text-[#0E1116] font-display font-bold text-base uppercase tracking-wider rounded-md hover:bg-accent-hover transition-all shadow-md disabled:opacity-50"
              >
                {submitting
                  ? 'Validating tiers & placing order...'
                  : `Place order · ${formatWholesalePrice(totalPence, wholesaleConfig)}`}
              </button>
            </form>

            {/* Right: Order Summary Sidebar */}
            <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 shadow-sm sticky top-24 flex flex-col gap-5">
              <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116]">
                Order Summary ({pricedCart.totalUnits} units)
              </h2>

              <div className="divide-y divide-[#E3E1DA] max-h-72 overflow-y-auto pr-1">
                {items.map((it) => {
                  const priced = pricedLines.find(
                    (l) => l.productId === it.id && l.variantKey === (it.variant || 'Standard'),
                  )
                  const lineTotal = priced ? priced.lineTotalMinor : it.price * it.quantity
                  return (
                    <div
                      key={`${it.id}-${it.variant || 'Standard'}`}
                      className="py-3 flex items-center gap-3"
                    >
                      <div className="w-12 h-12 rounded bg-paper flex items-center justify-center shrink-0 p-1 overflow-hidden">
                        {it.image ? (
                          <Image
                            src={it.image}
                            alt={it.name}
                            width={40}
                            height={40}
                            className="max-h-full max-w-full w-auto h-auto object-contain"
                          />
                        ) : (
                          <TubGraphic
                            tubColor={it.tubColor || '#2B3440'}
                            size="sm"
                            className="h-8"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-ink truncate">{it.name}</p>
                        <p className="text-[11px] text-[#5B6470]">
                          {it.quantity} × {formatWholesalePrice(it.price, wholesaleConfig)} ·{' '}
                          {priced?.unitResult.tier.label || 'Retail'}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-ink">
                        {formatWholesalePrice(lineTotal, wholesaleConfig)}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="border-t border-[#E3E1DA] pt-4 space-y-2.5 text-xs text-[#5B6470]">
                {totalSavings > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Retail Value</span>
                      <span className="font-medium text-ink">
                        {formatWholesalePrice(retailSubtotal, wholesaleConfig)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#0B6B5B] font-bold">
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
                <div className="flex justify-between">
                  <span>
                    Delivery ({deliveryMethod === 'standard' ? 'Royal Mail 48' : 'DPD Next Day'})
                  </span>
                  <span className="font-bold text-ink">
                    {deliveryCostPence === 0
                      ? 'Free'
                      : formatWholesalePrice(deliveryCostPence, wholesaleConfig)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>VAT (20% included)</span>
                  <span className="font-bold text-ink">
                    {formatWholesalePrice(vatPence, wholesaleConfig)}
                  </span>
                </div>
              </div>

              <div className="border-t border-[#0E1116] pt-4 flex justify-between items-baseline">
                <span className="font-display font-bold text-base uppercase text-[#0E1116]">
                  Total
                </span>
                <span className="font-display font-bold text-2xl text-[#0E1116]">
                  {formatWholesalePrice(totalPence, wholesaleConfig)}
                </span>
              </div>

              <div className="text-[11px] leading-relaxed text-[#5B6470] border-t border-[#E3E1DA] pt-3">
                All prices &amp; tier discounts are re-verified on the server at order submission.
                30-day return policy on unopened products.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
