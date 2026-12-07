'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useCart } from '@/context/cart-context'
import type { WholesaleConfig, WholesaleTierRule } from '@pharmaqo/config'
import { categories, products } from '@/lib/data'
import type { WholesaleInquiryRecord } from '@/lib/wholesale-server'

export default function AdminWholesalePage() {
  const { refreshWholesaleConfig } = useCart()
  const [settings, setSettings] = useState<WholesaleConfig | null>(null)
  const [inquiries, setInquiries] = useState<WholesaleInquiryRecord[]>([])
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [overrideProductId, setOverrideProductId] = useState(products[0]?.id || '')
  const [overrideCategorySlug, setOverrideCategorySlug] = useState(categories[0]?.slug || '')

  useEffect(() => {
    void (async () => {
      try {
        const [sRes, iRes] = await Promise.all([
          fetch('/api/wholesale/settings', { cache: 'no-store' }),
          fetch('/api/wholesale/inquiry', { cache: 'no-store' }),
        ])
        if (sRes.ok) {
          const sData = (await sRes.json()) as { settings: WholesaleConfig }
          setSettings(sData.settings)
        }
        if (iRes.ok) {
          const iData = (await iRes.json()) as { inquiries: WholesaleInquiryRecord[] }
          setInquiries(iData.inquiries || [])
        }
      } catch {
        // Ignore
      }
    })()
  }, [])

  const updateTier = (index: number, patch: Partial<WholesaleTierRule>) => {
    if (!settings) return
    const nextTiers = settings.tiers.map((t, i) => (i === index ? { ...t, ...patch } : t))
    setSettings({ ...settings, tiers: nextTiers })
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    setSaving(true)
    setSaveMessage(null)

    try {
      const res = await fetch('/api/wholesale/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      if (res.ok) {
        const data = (await res.json()) as { settings: WholesaleConfig }
        setSettings(data.settings)
        await refreshWholesaleConfig()
        setSaveMessage('Settings saved and active across shop, product pages, and checkout.')
      } else {
        setSaveMessage('Failed to save wholesale settings.')
      }
    } catch {
      setSaveMessage('Network error while saving settings.')
    } finally {
      setSaving(false)
    }
  }

  const toggleProductOptOut = (productId: string) => {
    if (!settings || !productId) return
    const existing = settings.productOverrides[productId]
    const nextOptOut = !(existing?.optOut === true)
    const nextOverrides = { ...settings.productOverrides }
    if (!nextOptOut && !existing?.tiers) {
      delete nextOverrides[productId]
    } else {
      nextOverrides[productId] = { ...existing, productId, optOut: nextOptOut }
    }
    setSettings({ ...settings, productOverrides: nextOverrides })
  }

  const toggleCategoryOptOut = (categorySlug: string) => {
    if (!settings || !categorySlug) return
    const existing = settings.categoryRules[categorySlug]
    const nextOptOut = !(existing?.optOut === true)
    const nextRules = { ...settings.categoryRules }
    if (!nextOptOut && !existing?.tiers) {
      delete nextRules[categorySlug]
    } else {
      nextRules[categorySlug] = { ...existing, categorySlug, optOut: nextOptOut }
    }
    setSettings({ ...settings, categoryRules: nextRules })
  }

  if (!settings) {
    return (
      <div className="max-w-[1100px] mx-auto px-6 py-16 text-sm text-[#5B6470]">
        Loading wholesale configuration...
      </div>
    )
  }

  return (
    <div className="w-full bg-[#F6F5F1] py-10 sm:py-14 min-h-screen">
      <div className="max-w-[1100px] mx-auto px-6 sm:px-8 flex flex-col gap-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#0B6B5B]">
              Store Operations
            </span>
            <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase text-[#0E1116] mt-1">
              Wholesale Settings &amp; Inquiries
            </h1>
          </div>
          <Link
            href="/wholesale"
            className="inline-flex min-h-[44px] px-5 rounded-md bg-[#0E1116] text-[#F6F5F1] font-display text-xs font-bold uppercase tracking-wider items-center"
          >
            View Live /wholesale Page →
          </Link>
        </div>

        {/* Settings Form */}
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E3E1DA] rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-6"
        >
          <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
            Engine Configuration
          </h2>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#E3E1DA] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span className="text-sm font-semibold text-[#0E1116]">Wholesale Enabled</span>
            </label>

            <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#E3E1DA] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.stackWithSale}
                onChange={(e) => setSettings({ ...settings, stackWithSale: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span className="text-sm font-semibold text-[#0E1116]">Stack with Sale Price</span>
            </label>

            <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#E3E1DA] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.stackWithCoupon}
                onChange={(e) => setSettings({ ...settings, stackWithCoupon: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span className="text-sm font-semibold text-[#0E1116]">Stack with Coupons</span>
            </label>

            <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#E3E1DA] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.countAcrossVariants}
                onChange={(e) =>
                  setSettings({ ...settings, countAcrossVariants: e.target.checked })
                }
                className="h-4 w-4 accent-accent"
              />
              <span className="text-sm font-semibold text-[#0E1116]">
                Count Qty Across Variants
              </span>
            </label>

            <div>
              <label htmlFor="adm-moq" className="block text-xs font-semibold text-[#0E1116] mb-1">
                Global Bulk MOQ
              </label>
              <input
                id="adm-moq"
                type="number"
                min={1}
                value={settings.moq}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    moq: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                  })
                }
                className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="adm-email"
                className="block text-xs font-semibold text-[#0E1116] mb-1"
              >
                Inquiry Notification Email
              </label>
              <input
                id="adm-email"
                type="email"
                value={settings.notificationEmail}
                onChange={(e) => setSettings({ ...settings, notificationEmail: e.target.value })}
                className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="adm-wa" className="block text-xs font-semibold text-[#0E1116] mb-1">
                WhatsApp Number (digits with country code, optional — leave blank to hide WhatsApp
                CTA)
              </label>
              <input
                id="adm-wa"
                type="text"
                value={settings.whatsappNumber}
                onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                placeholder="e.g. 447700900123"
                className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm"
              />
            </div>
          </div>

          {/* Quantity Tiers Editor */}
          <div className="flex flex-col gap-3">
            <h3 className="font-display font-bold text-lg uppercase text-[#0E1116]">
              Quantity Tiers
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {settings.tiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="border border-[#E3E1DA] rounded-xl p-4 bg-paper/40 flex flex-col gap-2"
                >
                  <div className="text-xs font-bold uppercase text-[#0E1116]">{tier.label}</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[#5B6470] block">Min Qty</span>
                      <input
                        type="number"
                        min={1}
                        value={tier.minQty}
                        onChange={(e) =>
                          updateTier(idx, {
                            minQty: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="w-full h-9 rounded border border-[#CFCDC5] bg-white px-2"
                      />
                    </div>
                    <div>
                      <span className="text-[#5B6470] block">Max Qty</span>
                      <input
                        type="number"
                        min={1}
                        value={tier.maxQty ?? ''}
                        placeholder="∞"
                        onChange={(e) =>
                          updateTier(idx, {
                            maxQty: e.target.value
                              ? Math.max(1, Number.parseInt(e.target.value, 10) || 1)
                              : null,
                          })
                        }
                        className="w-full h-9 rounded border border-[#CFCDC5] bg-white px-2"
                      />
                    </div>
                  </div>
                  <div className="text-xs">
                    <span className="text-[#5B6470] block">Discount (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={tier.discountPercent}
                      onChange={(e) =>
                        updateTier(idx, {
                          discountPercent: Math.max(
                            0,
                            Math.min(90, Number.parseInt(e.target.value, 10) || 0),
                          ),
                        })
                      }
                      className="w-full h-9 rounded border border-[#CFCDC5] bg-white px-2 font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Category & Per-Product Opt-Out Rules */}
          <div className="grid sm:grid-cols-2 gap-4 border-t border-[#E3E1DA] pt-5">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase text-[#0E1116]">
                Category Opt-Out Toggle
              </span>
              <div className="flex gap-2">
                <select
                  aria-label="Select category rule"
                  value={overrideCategorySlug}
                  onChange={(e) => setOverrideCategorySlug(e.target.value)}
                  className="flex-1 h-11 rounded-md border border-[#CFCDC5] px-3 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name} {settings.categoryRules[c.slug]?.optOut ? '(Opted Out)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => toggleCategoryOptOut(overrideCategorySlug)}
                  className="h-11 px-4 rounded-md border border-[#0E1116] text-xs font-bold"
                >
                  {settings.categoryRules[overrideCategorySlug]?.optOut
                    ? 'Enable Wholesale'
                    : 'Opt Out'}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase text-[#0E1116]">
                Product Opt-Out Toggle
              </span>
              <div className="flex gap-2">
                <select
                  aria-label="Select product override"
                  value={overrideProductId}
                  onChange={(e) => setOverrideProductId(e.target.value)}
                  className="flex-1 h-11 rounded-md border border-[#CFCDC5] px-3 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {settings.productOverrides[p.id]?.optOut ? '(Opted Out)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => toggleProductOptOut(overrideProductId)}
                  className="h-11 px-4 rounded-md border border-[#0E1116] text-xs font-bold"
                >
                  {settings.productOverrides[overrideProductId]?.optOut
                    ? 'Enable Wholesale'
                    : 'Opt Out'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            {saveMessage && (
              <span className="text-xs font-semibold text-[#0B6B5B]">✓ {saveMessage}</span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="ml-auto min-h-[48px] px-7 rounded-md bg-accent text-[#0E1116] font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-hover"
            >
              {saving ? 'Saving...' : 'Save Wholesale Settings'}
            </button>
          </div>
        </form>

        {/* Inquiries List */}
        <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-4">
          <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
            Submitted Bulk Inquiries ({inquiries.length})
          </h2>

          {inquiries.length === 0 ? (
            <p className="text-sm text-[#5B6470]">No large-order inquiries submitted yet.</p>
          ) : (
            <div className="divide-y divide-[#E3E1DA]">
              {inquiries.map((inq) => (
                <div key={inq.id} className="py-4 flex flex-col gap-1 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0E1116]">
                      {inq.name} · {inq.email} {inq.phone ? `· ${inq.phone}` : ''}
                    </span>
                    <span className="rounded-full bg-[#E6F8F4] px-2.5 py-0.5 text-xs font-bold text-[#0B6B5B]">
                      {inq.estimatedQuantity} units · {inq.status}
                    </span>
                  </div>
                  {inq.productInterest && (
                    <span className="text-xs font-semibold text-[#5B6470]">
                      Interest: {inq.productInterest}
                    </span>
                  )}
                  <p className="text-xs text-[#3D4650]">{inq.message}</p>
                  <span className="text-[11px] text-[#5B6470]">
                    {new Date(inq.createdAt).toLocaleString('en-GB')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
