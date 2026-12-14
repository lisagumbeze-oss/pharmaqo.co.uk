'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { categories } from '@/lib/data'
import type { SocialProofConfig, SocialProofFeedResult } from '@/lib/social-proof'

export default function AdminSocialProofPanel() {
  const [config, setConfig] = useState<SocialProofConfig | null>(null)
  const [previewFeed, setPreviewFeed] = useState<SocialProofFeedResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/social-proof', { cache: 'no-store' })
      const data = (await res.json()) as {
        config?: SocialProofConfig
        previewFeed?: SocialProofFeedResult
        error?: string
      }
      if (!res.ok || !data.config) {
        setError(data.error || 'Could not load social proof settings.')
      } else {
        setConfig(data.config)
        setPreviewFeed(data.previewFeed || null)
      }
    } catch {
      setError('Network error while loading social proof settings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!config || saving) return
    setSaving(true)
    setMessage(null)
    setError(null)
    try {
      const res = await fetch('/api/admin/social-proof', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      })
      const data = (await res.json()) as {
        config?: SocialProofConfig
        previewFeed?: SocialProofFeedResult
        error?: string
      }
      if (!res.ok || !data.config) {
        setError(data.error || 'Failed to save settings.')
      } else {
        setConfig(data.config)
        setPreviewFeed(data.previewFeed || null)
        setMessage('Social proof settings saved and public cache refreshed.')
      }
    } catch {
      setError('Network error while saving settings.')
    } finally {
      setSaving(false)
    }
  }

  const toggleExcludedCategory = (slug: string) => {
    if (!config) return
    const next = config.excludeCategories.includes(slug)
      ? config.excludeCategories.filter((c) => c !== slug)
      : [...config.excludeCategories, slug]
    setConfig({ ...config, excludeCategories: next })
  }

  if (loading) {
    return (
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-8 text-sm text-[#5B6470]">
        Loading Live Purchase Notification settings...
      </div>
    )
  }

  if (!config) {
    return (
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-8 text-sm text-error">
        {error || 'Unable to load settings.'}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Status Banner */}
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-accent">
            Privacy-First Social Proof Engine
          </span>
          <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116] mt-0.5">
            Live Purchase Notifications
          </h2>
          <p className="text-xs text-[#5B6470] mt-1">
            Real paid/processing/shipped orders only. Active mode:{' '}
            <strong className="text-[#0E1116] uppercase">{previewFeed?.mode || 'loading'}</strong> (
            {previewFeed?.qualifyingOrdersCount ?? 0} qualifying paid orders in window vs{' '}
            {config.minOrdersToEnablePurchases} minimum required).
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full border border-[#CFCDC5] bg-paper cursor-pointer">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            className="h-4 w-4 accent-accent"
          />
          <span className="font-display text-xs font-bold uppercase tracking-wider text-[#0E1116]">
            {config.enabled ? 'Widget Enabled' : 'Kill Switch: Disabled'}
          </span>
        </label>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        {/* Configuration Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-5"
        >
          <h3 className="font-display font-bold text-lg uppercase text-[#0E1116]">
            Timing, Privacy &amp; Threshold Controls
          </h3>

          <div className="grid sm:grid-cols-3 gap-4 text-xs">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[#5B6470]">Display Seconds (min 3)</span>
              <input
                type="number"
                min={3}
                max={15}
                value={config.displaySeconds}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    displaySeconds: Math.max(3, Number.parseInt(e.target.value, 10) || 4),
                  })
                }
                className="h-10 rounded border border-[#CFCDC5] px-3 text-sm font-bold text-[#0E1116]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[#5B6470]">Start Delay (seconds)</span>
              <input
                type="number"
                min={3}
                max={60}
                value={config.startDelaySeconds}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    startDelaySeconds: Math.max(3, Number.parseInt(e.target.value, 10) || 9),
                  })
                }
                className="h-10 rounded border border-[#CFCDC5] px-3 text-sm font-bold text-[#0E1116]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[#5B6470]">Interval (seconds)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={config.intervalSeconds}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    intervalSeconds: Math.max(15, Number.parseInt(e.target.value, 10) || 30),
                  })
                }
                className="h-10 rounded border border-[#CFCDC5] px-3 text-sm font-bold text-[#0E1116]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[#5B6470]">Max Per Session</span>
              <input
                type="number"
                min={1}
                max={10}
                value={config.maxPerSession}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    maxPerSession: Math.max(1, Number.parseInt(e.target.value, 10) || 4),
                  })
                }
                className="h-10 rounded border border-[#CFCDC5] px-3 text-sm font-bold text-[#0E1116]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[#5B6470]">Min Real Paid Orders</span>
              <input
                type="number"
                min={1}
                max={100}
                value={config.minOrdersToEnablePurchases}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    minOrdersToEnablePurchases: Math.max(
                      1,
                      Number.parseInt(e.target.value, 10) || 5,
                    ),
                  })
                }
                className="h-10 rounded border border-[#CFCDC5] px-3 text-sm font-bold text-[#0E1116]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-[#5B6470]">k-Anonymity Threshold</span>
              <input
                type="number"
                min={1}
                max={20}
                value={config.kThreshold}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    kThreshold: Math.max(1, Number.parseInt(e.target.value, 10) || 3),
                  })
                }
                className="h-10 rounded border border-[#CFCDC5] px-3 text-sm font-bold text-[#0E1116]"
              />
            </label>
          </div>

          <div className="border-t border-[#E3E1DA] pt-4 flex flex-col gap-3 text-xs">
            <span className="font-bold uppercase tracking-wider text-[#5B6470]">
              Product Kinds &amp; Privacy Options
            </span>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.productKindsEnabled.retail}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      productKindsEnabled: {
                        ...config.productKindsEnabled,
                        retail: e.target.checked,
                      },
                    })
                  }
                  className="accent-accent"
                />
                <span>Retail Orders</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.productKindsEnabled.wholesale}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      productKindsEnabled: {
                        ...config.productKindsEnabled,
                        wholesale: e.target.checked,
                      },
                    })
                  }
                  className="accent-accent"
                />
                <span>Wholesale Orders</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.productKindsEnabled.promo}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      productKindsEnabled: {
                        ...config.productKindsEnabled,
                        promo: e.target.checked,
                      },
                    })
                  }
                  className="accent-accent"
                />
                <span>Promo / Bundle Orders</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showQuantity}
                  onChange={(e) => setConfig({ ...config, showQuantity: e.target.checked })}
                  className="accent-accent"
                />
                <span>Show Bulk Quantities (off by default)</span>
              </label>
            </div>
          </div>

          <div className="border-t border-[#E3E1DA] pt-4 flex flex-col gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-[#5B6470]">
              Excluded Sensitive Categories
            </span>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const excluded = config.excludeCategories.includes(cat.slug)
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => toggleExcludedCategory(cat.slug)}
                    className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold transition-colors ${
                      excluded
                        ? 'bg-[#FEE2E2] border-[#991B1B]/40 text-[#991B1B]'
                        : 'bg-paper border-[#CFCDC5] text-[#0E1116]'
                    }`}
                  >
                    {excluded ? 'Excluded: ' : ''}
                    {cat.name}
                  </button>
                )
              })}
            </div>
          </div>

          {message && (
            <p className="text-xs font-semibold text-[#166534] bg-[#DCFCE7] border border-[#166534]/25 rounded-md p-3">
              ✓ {message}
            </p>
          )}
          {error && (
            <p className="text-xs font-semibold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B]/25 rounded-md p-3">
              ⚠ {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-fit min-h-[44px] px-6 rounded-md bg-accent text-white font-display font-bold text-xs uppercase tracking-wider hover:bg-accent-hover disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Social Proof Settings'}
          </button>
        </form>

        {/* Read-Only Preview of Next Notices */}
        <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5D0261]">
              Read-Only Queue Preview
            </span>
            <h3 className="font-display font-bold text-lg uppercase text-[#0E1116]">
              Next Notices ({previewFeed?.notices.length || 0})
            </h3>
          </div>

          {!previewFeed || previewFeed.notices.length === 0 ? (
            <p className="text-xs text-[#5B6470]">
              No active notices currently queued (widget disabled or all notices filtered).
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
              {previewFeed.notices.map((n, idx) => (
                <div
                  key={`${n.productId}-${idx}`}
                  className="rounded-xl border border-[#E3E1DA] bg-paper/50 p-3 text-xs flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#0E1116] text-white text-[10px] font-bold uppercase">
                      {n.type}
                    </span>
                    {n.locationLabel && (
                      <span className="text-[11px] font-semibold text-[#5D0261]">
                        {n.locationLabel}
                      </span>
                    )}
                  </div>
                  <div className="font-semibold text-[#0E1116]">{n.productName}</div>
                  <div className="text-[11px] text-[#5B6470]">
                    {n.productUrl}
                    {n.timeBucket ? ` · ${n.timeBucket}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
