'use client'

import React, { useEffect, useState } from 'react'
import { useCart } from '@/context/cart-context'
import { brand } from '@/lib/brand'
import { trackWholesaleEvent } from '@/lib/analytics'

export default function WholesaleInquiryForm({ initialProduct = '' }: { initialProduct?: string }) {
  const { wholesaleConfig } = useCart()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [productInterest, setProductInterest] = useState(initialProduct)
  const [estimatedQuantity, setEstimatedQuantity] = useState('500')
  const [message, setMessage] = useState('')
  const [companyWebsite, setCompanyWebsite] = useState('') // honeypot
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submittedId, setSubmittedId] = useState<string | null>(null)
  const [customerEmailSent, setCustomerEmailSent] = useState(false)

  useEffect(() => {
    if (initialProduct) setProductInterest(initialProduct)
  }, [initialProduct])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const res = await fetch('/api/wholesale/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone,
          productInterest,
          estimatedQuantity: Number.parseInt(estimatedQuantity, 10) || 500,
          message,
          companyWebsite,
        }),
      })
      const data = (await res.json()) as {
        error?: string
        inquiry?: { id: string }
        notified?: { customer?: { sent?: boolean } }
      }
      if (!res.ok) {
        setError(data.error || 'Failed to submit inquiry.')
      } else {
        setSubmittedId(data.inquiry?.id || 'submitted')
        setCustomerEmailSent(Boolean(data.notified?.customer?.sent))
        trackWholesaleEvent('wholesale_inquiry_submit', {
          estimatedQuantity: Number.parseInt(estimatedQuantity, 10) || 500,
        })
      }
    } catch {
      setError('Network error while sending inquiry. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const whatsappUrl = wholesaleConfig.whatsappNumber
    ? `https://wa.me/${wholesaleConfig.whatsappNumber}?text=${encodeURIComponent(
        `Hello Pharmaqo Wholesale team, I'd like a quote for a bulk order${productInterest ? ` (${productInterest})` : ''}.`,
      )}`
    : null

  return (
    <div
      id="wholesale-inquiry"
      className="scroll-mt-24 bg-white border border-[#E3E1DA] rounded-2xl p-6 sm:p-10 shadow-sm"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#0B6B5B]">
            500+ Units &amp; Custom Trade Quotes
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase text-[#0E1116] mt-1">
            Ask About Large Orders
          </h2>
          <p className="text-sm text-[#5B6470] mt-1 max-w-xl">
            Need custom pallet volumes, standing trade schedules, or bespoke SKU mixes? Send your
            requirements directly to our UK wholesale desk.
          </p>
        </div>

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md bg-[#1F9D55] text-white font-display text-xs font-bold uppercase tracking-wider hover:opacity-90 shrink-0"
          >
            Chat on WhatsApp →
          </a>
        )}
      </div>

      {submittedId ? (
        <div
          role="status"
          className="rounded-xl border border-[#19C3A6]/40 bg-[#E6F8F4] p-6 text-center flex flex-col items-center gap-2"
        >
          <span className="font-display text-2xl font-bold uppercase text-[#0B6B5B]">
            ✓ Wholesale Inquiry Received
          </span>
          <p className="text-sm text-[#0E1116]">
            Reference: <strong className="font-mono">{submittedId}</strong>.{' '}
            {customerEmailSent
              ? `A confirmation copy has been sent to `
              : `Our trade team will reply to `}
            <strong>{email}</strong>
            {customerEmailSent
              ? ' and our trade team will reply with lead times and pricing.'
              : ' with lead times and pricing.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSubmittedId(null)
              setMessage('')
            }}
            className="mt-2 min-h-[44px] px-5 rounded-md border border-[#0E1116] text-xs font-bold uppercase tracking-wider"
          >
            Send Another Inquiry
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          {/* Honeypot field hidden from screen readers and keyboard users */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="inq-website">Company Website</label>
            <input
              id="inq-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={companyWebsite}
              onChange={(e) => setCompanyWebsite(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="inq-name" className="block text-xs font-semibold text-[#0E1116] mb-1.5">
              Full Name *
            </label>
            <input
              id="inq-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="inq-email"
              className="block text-xs font-semibold text-[#0E1116] mb-1.5"
            >
              Business / Contact Email *
            </label>
            <input
              id="inq-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="inq-phone"
              className="block text-xs font-semibold text-[#0E1116] mb-1.5"
            >
              Phone Number
            </label>
            <input
              id="inq-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+44 ..."
              className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor="inq-qty" className="block text-xs font-semibold text-[#0E1116] mb-1.5">
              Estimated Quantity (Units) *
            </label>
            <input
              id="inq-qty"
              type="number"
              min={1}
              required
              value={estimatedQuantity}
              onChange={(e) => setEstimatedQuantity(e.target.value)}
              className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="inq-product"
              className="block text-xs font-semibold text-[#0E1116] mb-1.5"
            >
              Product Interest / Categories
            </label>
            <input
              id="inq-product"
              type="text"
              value={productInterest}
              onChange={(e) => setProductInterest(e.target.value)}
              placeholder="e.g. Injectable Steroids, Oral Steroids, Bundle Deals"
              className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="inq-message"
              className="block text-xs font-semibold text-[#0E1116] mb-1.5"
            >
              Order Notes / Delivery Requirements *
            </label>
            <textarea
              id="inq-message"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include preferred SKUs, destination country, and target dispatch schedule..."
              className="w-full border border-[#CFCDC5] rounded-md p-3.5 text-sm bg-white focus:outline-none focus:border-accent"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="sm:col-span-2 rounded-md border border-error/40 bg-error/10 p-3 text-xs font-semibold text-error"
            >
              {error}
            </div>
          )}

          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-1">
            <span className="text-xs text-[#5B6470]">
              Direct trade notifications sent to{' '}
              {wholesaleConfig.notificationEmail || brand.support.email}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] px-7 rounded-md bg-[#0E1116] text-[#F6F5F1] font-display text-xs font-bold uppercase tracking-wider hover:bg-black transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Bulk Inquiry'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
