'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from 'lucide-react'
import { categories, products } from '@/lib/data'
import { useCart } from '@/context/cart-context'
import {
  formatWholesalePrice,
  getProductFromPriceMinor,
  getProductUnitPrice,
} from '@/lib/wholesale'
import { TubGraphic } from '@pharmaqo/ui'

export default function Hero() {
  const { addItem, wholesaleConfig } = useCart()
  const featured = products.filter((p) => Boolean(p.image)).slice(0, 4)
  const [activeIndex, setActiveIndex] = useState(0)

  const activeProduct = featured[activeIndex] ?? products[0]
  const maxDiscount = wholesaleConfig.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)

  const bulkSample = activeProduct
    ? getProductUnitPrice(activeProduct, wholesaleConfig.moq, wholesaleConfig)
    : null
  const lowestBulkMinor = activeProduct
    ? getProductFromPriceMinor(activeProduct, wholesaleConfig)
    : 0

  return (
    <section className="relative overflow-hidden bg-[#0E1116] text-[#F6F5F1] border-b border-[#2B3440]">
      {/* Background Training Image */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <Image
          src="/images/brand/gym-coaching.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[center_20%] opacity-60"
        />
      </div>

      {/* Directional Protective Scrim (keeps background photo clearly visible while preserving text contrast) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0E1116]/85 via-[#0E1116]/50 to-[#0E1116]/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E1116]/85 via-transparent to-[#0E1116]/20"
      />

      {/* Architectural ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#d98ce626_1px,transparent_1px)] [background-size:26px_26px] opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-36 -left-32 h-[460px] w-[460px] rounded-full bg-[#690278]/35 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-0 h-[420px] w-[420px] rounded-full bg-[#5D0261]/35 blur-[120px]"
      />

      <div className="relative z-10 max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-20 lg:py-24 grid gap-12 lg:grid-cols-12 items-center">
        {/* ── Left Column: Editorial Typography & Dual CTAs ── */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="inline-flex w-fit items-center gap-2.5 rounded-full border border-accent-on-dark/35 bg-[#690278]/30 px-4 py-1.5 backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-on-dark opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-on-dark" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-[0.16em] text-accent-on-dark">
              Pharmaqo Labs UK · Direct Storefront
            </span>
          </div>

          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl leading-[0.96] tracking-[0.01em] uppercase text-white">
            Pharmaqo Labs UK
            <span className="block text-accent-on-dark">Pharmaceutical Precision.</span>
            <span className="block text-[#F6F5F1]">Lab Verified.</span>
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-[#C9CDD2] max-w-[540px]">
            Browse {products.length} authentic formulations across {categories.length} categories —
            from injectables and orals to SARMs, peptides, and PCT — with public batch checking and
            automatic wholesale savings up to {maxDiscount}%.
          </p>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <Link
              href="/shop"
              className="group inline-flex items-center justify-center gap-2.5 min-h-[54px] px-7 bg-accent text-white font-display font-bold text-sm uppercase tracking-wider rounded-lg hover:bg-accent-bright transition-all shadow-[0_8px_24px_rgba(93,2,97,0.45)] border border-accent-on-dark/25"
            >
              Shop All Products
              <ArrowRight
                size={16}
                className="transition-transform duration-150 group-hover:translate-x-1"
              />
            </Link>

            {wholesaleConfig.enabled && (
              <Link
                href="/wholesale"
                className="inline-flex items-center justify-center gap-2 min-h-[54px] px-7 border border-[#3A4452] bg-white/5 text-[#F6F5F1] font-display font-bold text-sm uppercase tracking-wider rounded-lg hover:border-accent-on-dark hover:bg-white/10 transition-all backdrop-blur-sm"
              >
                <Layers size={16} className="text-accent-on-dark" />
                Wholesale Bulk (−{maxDiscount}%)
              </Link>
            )}

            <Link
              href="/lab-test"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] hover:text-accent-on-dark transition-colors"
            >
              <ShieldCheck size={15} className="text-accent-on-dark" />
              Lab Tests
            </Link>
          </div>

          {/* Live Catalog Metric Bar */}
          <div className="grid grid-cols-3 gap-4 border-t border-[#2B3440] pt-6 mt-2 max-w-[520px]">
            <div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-white">
                {products.length}
              </div>
              <div className="text-xs text-[#9CA3AF]">Pharmaqo SKUs</div>
            </div>
            <div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-accent-on-dark">
                Up to {maxDiscount}%
              </div>
              <div className="text-xs text-[#9CA3AF]">Bulk Tier Off ({wholesaleConfig.moq}+)</div>
            </div>
            <div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-white">
                UK &amp; EU
              </div>
              <div className="text-xs text-[#9CA3AF]">Tracked Courier</div>
            </div>
          </div>
        </div>

        {/* ── Right Column: Interactive Bento Product Spotlight ── */}
        {activeProduct && (
          <div className="lg:col-span-5 flex flex-col gap-3">
            {/* Spotlight Card */}
            <div className="relative rounded-2xl border border-[#2B3440] bg-gradient-to-b from-[#1A2029] to-[#13171F] p-5 sm:p-6 shadow-2xl">
              {/* Top Meta Badges */}
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E1116] border border-[#2B3440] px-3 py-1 text-[11px] font-semibold text-[#F6F5F1]">
                  <CheckCircle2 size={13} className="text-accent-on-dark" />
                  {activeProduct.category}
                </span>
                <span className="rounded-full bg-[#690278]/35 border border-accent-on-dark/35 px-3 py-1 text-[11px] font-bold text-accent-on-dark">
                  {wholesaleConfig.moq}+ Bulk:{' '}
                  {bulkSample
                    ? formatWholesalePrice(bulkSample.unitPriceMinor, wholesaleConfig)
                    : ''}
                </span>
              </div>

              {/* Product Visual Frame */}
              <Link
                href={`/product/${activeProduct.handle}`}
                className="group relative flex h-64 sm:h-72 w-full items-center justify-center rounded-xl bg-[#F6F5F1] p-6 overflow-hidden"
              >
                {activeProduct.image ? (
                  <Image
                    src={activeProduct.image}
                    alt={activeProduct.name}
                    width={280}
                    height={260}
                    priority
                    className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <TubGraphic tubColor="#5D0261" size="xl" className="h-48" />
                )}
              </Link>

              {/* Details & Instant Actions */}
              <div className="mt-5 flex flex-col gap-3">
                <div>
                  <Link
                    href={`/product/${activeProduct.handle}`}
                    className="font-display font-bold text-lg sm:text-xl uppercase tracking-wide text-white hover:text-accent-on-dark transition-colors line-clamp-1"
                  >
                    {activeProduct.name}
                  </Link>
                  <p className="text-xs text-[#9CA3AF] line-clamp-1 mt-0.5">
                    {activeProduct.servingSize}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#2B3440]">
                  <div>
                    <div className="text-xl font-bold text-white">
                      {formatWholesalePrice(activeProduct.price, wholesaleConfig)}
                    </div>
                    <div className="text-[11px] text-accent-on-dark font-medium">
                      From {formatWholesalePrice(lowestBulkMinor, wholesaleConfig)} at 100+
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/product/${activeProduct.handle}`}
                      className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg border border-[#3A4452] text-xs font-display font-bold uppercase tracking-wider text-[#F6F5F1] hover:border-accent-on-dark transition-colors"
                    >
                      Specs
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        addItem({
                          id: activeProduct.id,
                          name: activeProduct.name,
                          price: activeProduct.price,
                          baseUnitPrice: activeProduct.price,
                          image: activeProduct.image,
                          variant: 'Standard',
                        })
                      }
                      className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-lg bg-accent text-white font-display font-bold text-xs uppercase tracking-wider hover:bg-accent-bright transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Switcher Strip */}
            <div className="grid grid-cols-4 gap-2.5" role="tablist" aria-label="Featured products">
              {featured.map((item, idx) => {
                const isSelected = idx === activeIndex
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Spotlight ${item.name}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`group rounded-xl p-2 flex flex-col items-center gap-1.5 border transition-all min-h-[76px] ${
                      isSelected
                        ? 'border-accent-on-dark bg-[#1A2029] shadow-[0_0_0_1px_#D98CE6]'
                        : 'border-[#2B3440] bg-[#13171F] hover:border-[#5B6470]'
                    }`}
                  >
                    <div className="h-11 w-full rounded-md bg-white/95 flex items-center justify-center p-1 overflow-hidden">
                      {item.image && (
                        <Image
                          src={item.image}
                          alt=""
                          width={44}
                          height={44}
                          className="max-h-full max-w-full w-auto h-auto object-contain"
                        />
                      )}
                    </div>
                    <span className="text-[10px] font-semibold text-[#C9CDD2] line-clamp-1 w-full text-center">
                      {item.name}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
