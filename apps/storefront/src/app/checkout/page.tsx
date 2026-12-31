'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/context/cart-context'
import { TubGraphic } from '@pharmaqo/ui'
import { formatWholesalePrice, MIN_ORDER_SUBTOTAL_MINOR } from '@/lib/wholesale'
import { resolveShippingCostWithPromo } from '@/lib/promo'
import { CHECKOUT_COUNTRIES, getShippingDetails } from '@/lib/countries'
import type { WholesaleOrderRecord } from '@/lib/wholesale-server'
import { trackWholesaleEvent } from '@/lib/analytics'

const BANK_TRANSFER_MIN_SUBTOTAL_MINOR = 10000 // £100.00

export default function CheckoutPage() {
  const {
    items,
    pricedLines,
    pricedCart,
    subtotal,
    retailSubtotal,
    totalSavings,
    promoEvaluation,
    promoDiscountMinor,
    clearCart,
    wholesaleConfig,
  } = useCart()

  const [deliveryMethod, setDeliveryMethod] = useState<'standard' | 'express'>('standard')
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'crypto'>('crypto')
  const [customerEmail, setCustomerEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [addressLine1, setAddressLine1] = useState('')
  const [city, setCity] = useState('')
  const [postcode, setPostcode] = useState('')
  const [country, setCountry] = useState('GB')
  const [socialProofOptOut, setSocialProofOptOut] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmedOrder, setConfirmedOrder] = useState<WholesaleOrderRecord | null>(null)
  const [customerEmailSent, setCustomerEmailSent] = useState(false)

  useEffect(() => {
    if (confirmedOrder) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    }
  }, [confirmedOrder])

  const promoDiscountPence = promoDiscountMinor
  const afterPromoSubtotalPence = Math.max(0, subtotal - promoDiscountPence)
  const meetsMinimumOrder = subtotal >= MIN_ORDER_SUBTOTAL_MINOR
  const minOrderShortfallPence = Math.max(0, MIN_ORDER_SUBTOTAL_MINOR - subtotal)
  const isBankTransferEligible = afterPromoSubtotalPence >= BANK_TRANSFER_MIN_SUBTOTAL_MINOR
  const effectivePaymentMethod: 'bank_transfer' | 'crypto' = isBankTransferEligible
    ? paymentMethod
    : 'crypto'

  useEffect(() => {
    if (!isBankTransferEligible && paymentMethod === 'bank_transfer') {
      setPaymentMethod('crypto')
    }
  }, [isBankTransferEligible, paymentMethod])

  const shippingDetails = getShippingDetails(country)
  const selectedDelivery = shippingDetails.methods[deliveryMethod]
  const cryptoDiscountPence =
    effectivePaymentMethod === 'crypto' ? Math.round(afterPromoSubtotalPence * 0.05) : 0
  const discountedSubtotalPence = afterPromoSubtotalPence - cryptoDiscountPence
  const { effectiveCostMinor: deliveryCostPence, freeShippingApplied } =
    resolveShippingCostWithPromo({
      countryCode: country,
      deliveryMethod,
      baseDeliveryCostMinor: selectedDelivery.priceMinor,
      netSubtotalAfterPromoMinor: afterPromoSubtotalPence,
      promoActive: promoEvaluation.active,
      freeUkShippingThresholdMinor: promoEvaluation.freeUkShippingThresholdMinor,
    })
  const vatPence = Math.round(discountedSubtotalPence * 0.2)
  const totalPence = discountedSubtotalPence + deliveryCostPence + vatPence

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
          customerName: fullName.trim(),
          customerPhone: customerPhone.trim(),
          addressLine1,
          city,
          postcode,
          country,
          deliveryMethod,
          paymentMethod: effectivePaymentMethod,
          socialProofOptOut,
          items: items.map((it) => ({
            productId: it.id,
            variant: it.variant || 'Standard',
            quantity: it.quantity,
          })),
        }),
      })
      const data = (await res.json()) as {
        error?: string
        order?: WholesaleOrderRecord
        notified?: { customer?: { sent?: boolean } }
      }
      if (!res.ok || !data.order) {
        setSubmitError(data.error || 'Unable to validate and place order.')
      } else {
        setConfirmedOrder(data.order)
        setCustomerEmailSent(Boolean(data.notified?.customer?.sent))
        if ((data.order.promoDiscountMinor || 0) > 0 || data.order.deliveryCostMinor === 0) {
          trackWholesaleEvent('promo_purchase', {
            campaign_id: data.order.promoCampaignId || promoEvaluation.campaignId,
            promo_discount_minor: data.order.promoDiscountMinor || 0,
            order_reference: data.order.reference,
          })
        }
        try {
          const spAttribution = window.sessionStorage.getItem('pq_social_proof_click')
          if (spAttribution) {
            trackWholesaleEvent('social_proof_purchase_attributed', {
              product_id: spAttribution,
              order_reference: data.order.reference,
            })
            window.sessionStorage.removeItem('pq_social_proof_click')
          }
        } catch {
          // Ignore storage access errors
        }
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
        <div className="w-16 h-16 rounded-full bg-[#F5EAF8] text-[#5D0261] flex items-center justify-center text-3xl font-bold">
          ✓
        </div>
        <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase text-[#0E1116] text-center">
          Thank you for your order!
        </h1>
        <p className="text-base text-[#5B6470] max-w-md text-center">
          Order reference:{' '}
          <strong className="text-ink font-mono">{confirmedOrder.reference}</strong>.{' '}
          {customerEmailSent
            ? 'A confirmation copy has been sent to '
            : 'Confirmation has been prepared for '}
          <strong>{confirmedOrder.customerEmail}</strong>.
        </p>

        {/* Server-Verified Savings Summary */}
        <div className="w-full bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E1DA] pb-3">
            <h2 className="font-display font-bold text-lg uppercase text-[#0E1116]">
              Verified Order &amp; Tier Savings Summary
            </h2>
            {confirmedOrder.savingsMinor > 0 && (
              <span className="rounded-full bg-[#F5EAF8] px-3 py-1 text-xs font-bold text-[#5D0261]">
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
              <div className="flex justify-between text-[#5D0261] font-bold">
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
            {(confirmedOrder.promoDiscountMinor || 0) > 0 && (
              <div className="flex justify-between text-[#0B6B5B] font-bold">
                <span>{confirmedOrder.promoLabel || 'Seasonal Offer'}</span>
                <span>
                  −{formatWholesalePrice(confirmedOrder.promoDiscountMinor || 0, wholesaleConfig)}
                </span>
              </div>
            )}
            {confirmedOrder.cryptoDiscountMinor > 0 && (
              <div className="flex justify-between text-[#5D0261] font-bold">
                <span>Cryptocurrency Discount (5% off)</span>
                <span>
                  −{formatWholesalePrice(confirmedOrder.cryptoDiscountMinor, wholesaleConfig)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Payment Method</span>
              <span className="font-bold text-[#0E1116]">
                {confirmedOrder.paymentMethod === 'crypto' ? 'Cryptocurrency' : 'Bank Transfer'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>
                Delivery (
                {
                  getShippingDetails(confirmedOrder.country).methods[confirmedOrder.deliveryMethod]
                    .name
                }
                )
              </span>
              <span className="font-bold text-[#0E1116]">
                {confirmedOrder.deliveryCostMinor === 0
                  ? 'Free'
                  : formatWholesalePrice(confirmedOrder.deliveryCostMinor, wholesaleConfig)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>VAT (20%)</span>
              <span className="font-bold text-[#0E1116]">
                {formatWholesalePrice(confirmedOrder.vatMinor, wholesaleConfig)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#0E1116] pt-2 border-t border-[#E3E1DA]">
              <span>Order Total</span>
              <span>{formatWholesalePrice(confirmedOrder.totalMinor, wholesaleConfig)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#5D0261]/30 bg-[#F5EAF8] p-4 text-xs text-[#0E1116] space-y-2">
            <p className="font-bold uppercase tracking-wide text-[#5D0261]">
              {confirmedOrder.paymentMethod === 'crypto'
                ? 'Cryptocurrency Payment Instructions'
                : 'Bank Transfer Instructions'}
            </p>
            <p className="leading-relaxed">
              {confirmedOrder.paymentMethod === 'crypto'
                ? `Kindly contact us via WhatsApp or email with order reference ${confirmedOrder.reference} to receive our cryptocurrency wallet details.`
                : `KINDLY CONTACT US VIA WHATSAPP FOR BANK TRANSFER DETAILS AFTER PLACING YOUR ORDER. Quote reference ${confirmedOrder.reference}.`}
            </p>
            {confirmedOrder.paymentMethod === 'crypto' && (
              <p className="leading-relaxed">
                New to crypto?{' '}
                <Link
                  href="/how-to-pay-with-crypto"
                  className="font-semibold text-[#5D0261] underline hover:text-[#47014A]"
                >
                  Follow our step-by-step crypto payment guide →
                </Link>
              </p>
            )}
            {wholesaleConfig.whatsappNumber && (
              <a
                href={`https://wa.me/${wholesaleConfig.whatsappNumber}?text=${encodeURIComponent(
                  `Hello Pharmaqo, I just placed order ${confirmedOrder.reference} via ${
                    confirmedOrder.paymentMethod === 'crypto' ? 'Cryptocurrency' : 'Bank Transfer'
                  } (${formatWholesalePrice(confirmedOrder.totalMinor, wholesaleConfig)}). Please share payment details.`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-md bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider hover:bg-black transition-colors"
              >
                Contact on WhatsApp →
              </a>
            )}
          </div>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-[48px] px-8 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-hover items-center"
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
                className="inline-flex min-h-[44px] px-5 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md items-center"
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
                      htmlFor="c-fullname"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="c-fullname"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="John Smith"
                      className="w-full h-12 border border-[#CFCDC5] rounded-md px-4 text-sm bg-white focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="c-phone"
                      className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                    >
                      Phone Number
                    </label>
                    <input
                      id="c-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+44 7700 900123"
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
                      {shippingDetails.cityLabel}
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
                      {shippingDetails.postalLabel}
                    </label>
                    <input
                      id="c-postcode"
                      type="text"
                      required
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value)}
                      placeholder={shippingDetails.postalPlaceholder}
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
                      {CHECKOUT_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    {shippingDetails.regionNote && (
                      <p className="mt-2 rounded-lg border border-[#E3E1DA] bg-paper/60 px-3 py-2 text-xs text-[#3D4650]">
                        {shippingDetails.regionNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Delivery Method */}
              <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-7 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116]">
                    3. Delivery Method
                  </h2>
                  <span className="text-xs font-semibold text-[#5D0261]">
                    {shippingDetails.label}
                  </span>
                </div>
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
                          {shippingDetails.methods.standard.name}
                        </span>
                        <span className="text-xs text-[#5B6470]">
                          {shippingDetails.methods.standard.eta}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-sm text-[#0E1116]">
                      {formatWholesalePrice(
                        shippingDetails.methods.standard.priceMinor,
                        wholesaleConfig,
                      )}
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
                          {shippingDetails.methods.express.name}
                        </span>
                        <span className="text-xs text-[#5B6470]">
                          {shippingDetails.methods.express.eta}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-sm text-[#0E1116]">
                      {formatWholesalePrice(
                        shippingDetails.methods.express.priceMinor,
                        wholesaleConfig,
                      )}
                    </span>
                  </label>
                </div>
              </div>

              {/* 4. Payment Options */}
              <div className="bg-white border border-[#E3E1DA] rounded-xl p-6 sm:p-7 shadow-sm">
                <h2 className="font-display font-bold text-lg uppercase tracking-wider text-[#0E1116] mb-4">
                  4. Payment options
                </h2>
                <div className="border border-[#E3E1DA] rounded-lg overflow-hidden divide-y divide-[#E3E1DA]">
                  {/* Bank Transfer (only available for orders >= £100.00) */}
                  {isBankTransferEligible && (
                    <label
                      className={`block p-4 cursor-pointer transition-colors ${
                        effectivePaymentMethod === 'bank_transfer'
                          ? 'ring-1 ring-inset ring-[#0E1116] bg-paper/40'
                          : 'bg-white hover:bg-paper/20'
                      }`}
                      onClick={() => setPaymentMethod('bank_transfer')}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="payment-method"
                          checked={effectivePaymentMethod === 'bank_transfer'}
                          onChange={() => setPaymentMethod('bank_transfer')}
                          className="h-4 w-4 accent-[#0E1116]"
                        />
                        <span className="text-sm font-semibold uppercase tracking-wide text-[#0E1116]">
                          BANK TRANSFER
                        </span>
                      </div>
                      {effectivePaymentMethod === 'bank_transfer' && (
                        <p className="mt-3 pl-7 text-xs sm:text-sm uppercase leading-relaxed text-[#3D4650]">
                          KINDLY CONTACT US VIA WHATSAPP FOR BANK TRANSFER DETAILS AFTER PLACING
                          YOUR ORDER.
                        </p>
                      )}
                    </label>
                  )}

                  {/* Cryptocurrency */}
                  <label
                    className={`block p-4 cursor-pointer transition-colors ${
                      effectivePaymentMethod === 'crypto'
                        ? 'ring-1 ring-inset ring-[#0E1116] bg-paper/40'
                        : 'bg-white hover:bg-paper/20'
                    }`}
                    onClick={() => setPaymentMethod('crypto')}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="payment-method"
                        checked={effectivePaymentMethod === 'crypto'}
                        onChange={() => setPaymentMethod('crypto')}
                        className="h-4 w-4 accent-[#0E1116]"
                      />
                      <span className="text-sm font-semibold text-[#0E1116]">Cryptocurrency</span>
                      <span className="rounded-full bg-[#F5EAF8] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#5D0261]">
                        5% OFF
                      </span>
                    </div>
                    {effectivePaymentMethod === 'crypto' && (
                      <div className="mt-3 pl-7 space-y-2 text-xs sm:text-sm leading-relaxed text-[#3D4650]">
                        <p>
                          Save <strong className="text-[#5D0261]">5%</strong> ( −
                          {formatWholesalePrice(Math.round(subtotal * 0.05), wholesaleConfig)}) when
                          you pay with Cryptocurrency (BTC, USDT, USDC). Wallet details will be
                          shared via WhatsApp / email after placing your order.
                        </p>
                        <p>
                          <Link
                            href="/how-to-pay-with-crypto"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="font-semibold text-[#5D0261] underline hover:text-[#47014A]"
                          >
                            How to buy &amp; pay with crypto (step-by-step guide) →
                          </Link>
                        </p>
                      </div>
                    )}
                  </label>
                </div>
                {!isBankTransferEligible && (
                  <p className="mt-3 text-xs text-[#5B6470]">
                    Orders under £100.00 are payable by Cryptocurrency only. Bank Transfer becomes
                    available on orders of £100.00 or more.
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-error/40 bg-error/10 p-4 text-xs font-semibold text-error"
                >
                  {submitError}
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-[#5B6470] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={socialProofOptOut}
                  onChange={(e) => setSocialProofOptOut(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CFCDC5] accent-accent shrink-0"
                />
                <span>
                  Do not include my purchase in public recent-order notices (we only ever show
                  anonymized general location and product).
                </span>
              </label>

              {!meetsMinimumOrder && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs font-semibold text-amber-900 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    Minimum order amount is £100.00. Add{' '}
                    {formatWholesalePrice(minOrderShortfallPence, wholesaleConfig)} more to place
                    your order.
                  </span>
                  <Link href="/shop" className="underline font-bold text-[#5D0261]">
                    Add more products →
                  </Link>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !meetsMinimumOrder || pricedCart.stockErrors.length > 0}
                className="w-full h-14 bg-accent text-white font-display font-bold text-base uppercase tracking-wider rounded-md hover:bg-accent-hover transition-all shadow-md disabled:opacity-50"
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
                {promoDiscountPence > 0 && (
                  <div className="flex justify-between text-[#0B6B5B] font-bold">
                    <span>{promoEvaluation.appliedTier?.label || 'Winter Offer'}</span>
                    <span>−{formatWholesalePrice(promoDiscountPence, wholesaleConfig)}</span>
                  </div>
                )}
                {cryptoDiscountPence > 0 && (
                  <div className="flex justify-between text-[#5D0261] font-bold">
                    <span>Cryptocurrency Discount (5% off)</span>
                    <span>−{formatWholesalePrice(cryptoDiscountPence, wholesaleConfig)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Delivery ({selectedDelivery.shortName})</span>
                  <span className="font-bold text-ink">
                    {freeShippingApplied
                      ? 'Free (£15 saved)'
                      : formatWholesalePrice(deliveryCostPence, wholesaleConfig)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>VAT (20%)</span>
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
