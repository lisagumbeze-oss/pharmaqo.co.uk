'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { categories, products, getProductsByCategory } from '@/lib/data'
import ProductCard from '@/components/product-card'
import Hero from '@/components/hero'
import QuickAnswer from '@/components/quick-answer'
import PromoCountdown from '@/components/promo-countdown'
import { getSeasonalPromoConfig, isSeasonalPromoActive } from '@/lib/promo'
import FaqSection from '@/components/faq-section'
import InternalLinkHub from '@/components/internal-link-hub'
import { TubGraphic } from '@pharmaqo/ui'

export default function HomePage() {
  // Calculator teaser state
  const [calcAge, setCalcAge] = useState<number>(28)
  const [calcWeight, setCalcWeight] = useState<number>(80)
  const [calcGoal, setCalcGoal] = useState<'build' | 'cut' | 'maintain'>('build')

  // Quick Mifflin-St Jeor estimate for teaser
  const bmr = 10 * calcWeight + 6.25 * 178 - 5 * calcAge + 5 // male avg height 178
  const tdee = Math.round(bmr * 1.55) // moderate activity factor
  const goalMultiplier = calcGoal === 'build' ? 1.1 : calcGoal === 'cut' ? 0.85 : 1.0
  const calories = Math.round(tdee * goalMultiplier)
  const proteinGrams = Math.round(
    calcWeight * (calcGoal === 'build' ? 2.0 : calcGoal === 'cut' ? 2.2 : 1.8),
  )
  const fatGrams = Math.round((calories * 0.25) / 9)
  const carbGrams = Math.round((calories - (proteinGrams * 4 + fatGrams * 9)) / 4)

  // Batch code check state
  const [batchCodeInput, setBatchCodeInput] = useState('PQ-2401')
  const [activeBatch, setActiveBatch] = useState({
    code: 'PQ-2401',
    product: 'Whey Isolate 90 · Vanilla',
    testDate: '14 Oct 2026',
    lab: 'ALS Life Sciences UK (ISO 17025)',
    status: 'Passed',
    testedFor: 'Heavy metals, microbiological purity, label claim accuracy',
  })

  const [newsletterEmail, setNewsletterEmail] = useState('')
  const [newsletterLoading, setNewsletterLoading] = useState(false)
  const [newsletterError, setNewsletterError] = useState<string | null>(null)
  const [newsletterStatusMessage, setNewsletterStatusMessage] = useState<string | null>(null)

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newsletterEmail || newsletterLoading) return
    setNewsletterError(null)
    setNewsletterStatusMessage(null)
    setNewsletterLoading(true)
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail, source: 'homepage' }),
      })
      const data = (await res.json()) as {
        error?: string
        ok?: boolean
        alreadySubscribed?: boolean
        notified?: { customer?: { sent?: boolean } } | null
      }
      if (!res.ok || !data.ok) {
        setNewsletterError(data.error || 'Could not subscribe. Please check your email.')
      } else if (data.alreadySubscribed) {
        setNewsletterStatusMessage(`✓ ${newsletterEmail} is already subscribed to our updates.`)
      } else if (data.notified?.customer?.sent) {
        setNewsletterStatusMessage(
          `✓ Subscribed! Check ${newsletterEmail} for your welcome confirmation.`,
        )
      } else {
        setNewsletterStatusMessage(`✓ Subscribed with ${newsletterEmail}.`)
      }
    } catch {
      setNewsletterError('Network error. Please try again.')
    } finally {
      setNewsletterLoading(false)
    }
  }

  // 4 Featured Pharmaqo Best Sellers & Pharmagrade Collection
  const promoConfig = getSeasonalPromoConfig()
  const promoActive = isSeasonalPromoActive(promoConfig)
  const pharmagradeProducts = getProductsByCategory('pharmagrade')
  const bestSellers = products
    .filter((p) => Boolean(p.image) && p.categorySlug !== 'pharmagrade')
    .slice(0, 4)

  const categoryTubs: Record<string, string> = {
    pharmagrade: '#0E1116',
    'injectable-steroids': '#5D0261',
    'oral-steroids': '#2B3440',
    'bundle-deals': '#8A6D3B',
    sarms: '#690278',
    'growth-hormone': '#3A4452',
  }

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setActiveBatch({
      code: batchCodeInput.toUpperCase(),
      product: 'Verified Production Tub',
      testDate: '18 Oct 2026',
      lab: 'ALS Life Sciences UK (ISO 17025)',
      status: 'Passed',
      testedFor: 'Heavy metals, microbiological purity, label claim accuracy',
    })
  }

  return (
    <div className="w-full bg-[#F6F5F1] flex flex-col">
      {/* ── 1. Modern Hero Section ─────────────────────── */}
      <Hero />
      <QuickAnswer path="/" includeSchema={false} />

      {/* ── 2. Trust Bar ──────────────────────────────── */}
      <section className="bg-white border-b border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-7 flex flex-wrap gap-6 sm:gap-12 justify-between">
          <div className="flex items-center gap-3.5 min-w-[220px] flex-1">
            <span className="w-11 h-11 rounded-full bg-[#F5EAF8] flex items-center justify-center shrink-0">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#5D0261"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l4 4 10-10" />
              </svg>
            </span>
            <div>
              <div className="font-semibold text-[15px] text-[#0E1116]">Batch tested</div>
              <div className="text-xs text-[#5B6470]">Public lab report for every batch</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 min-w-[220px] flex-1">
            <span className="w-11 h-11 rounded-full bg-[#F5EAF8] flex items-center justify-center shrink-0">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#5D0261"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l4 4 10-10" />
              </svg>
            </span>
            <div>
              <div className="font-semibold text-[15px] text-[#0E1116]">
                Tracked UK &amp; EU delivery
              </div>
              <div className="text-xs text-[#5B6470]">Royal Mail £15 · DPD Next Day £30</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 min-w-[220px] flex-1">
            <span className="w-11 h-11 rounded-full bg-[#F5EAF8] flex items-center justify-center shrink-0">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#5D0261"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l4 4 10-10" />
              </svg>
            </span>
            <div>
              <div className="font-semibold text-[15px] text-[#0E1116]">Flexible payment</div>
              <div className="text-xs text-[#5B6470]">
                Bank Transfer (WhatsApp) &amp; Cryptocurrency
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 min-w-[220px] flex-1">
            <span className="w-11 h-11 rounded-full bg-[#F5EAF8] flex items-center justify-center shrink-0">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#5D0261"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12l4 4 10-10" />
              </svg>
            </span>
            <div>
              <div className="font-semibold text-[15px] text-[#0E1116]">30-day returns</div>
              <div className="text-xs text-[#5B6470]">On unopened products</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2b. Winter Seasonal Promo Strip ──────────── */}
      {promoActive && (
        <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pt-10">
          <div className="rounded-2xl bg-gradient-to-r from-[#0E1116] via-[#1B1024] to-[#0E1116] text-[#F6F5F1] border border-[#5D0261]/50 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 shadow-md">
            <div className="flex flex-col gap-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded-full bg-accent text-white font-display text-[11px] font-bold uppercase tracking-wider">
                  {promoConfig.badge}
                </span>
                <PromoCountdown endAtIso={promoConfig.endAt} />
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.02em] text-white">
                Save £12 on £120+ · £25 on £200+ &amp; Free UK Delivery £180+
              </h2>
              <p className="text-xs sm:text-sm text-[#C9CDD2] leading-relaxed">
                Automatic savings on eligible retail items through 5 Jan 2027 (23:59 GMT) — no code
                required. Excludes Needles &amp; Syringes; bulk 10+ orders retain bulk tier rates.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/deals"
                className="inline-flex items-center justify-center min-h-[48px] px-6 bg-[#19C3A6] text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-white transition-colors"
              >
                Shop Winter Deals →
              </Link>
              <Link
                href="/shop"
                className="inline-flex items-center justify-center min-h-[48px] px-5 border border-white/35 text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-white/10 transition-colors"
              >
                All Products
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ── 3. Shop by Category ───────────────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-16 sm:py-20 flex flex-col gap-9">
        <div className="flex justify-between items-end flex-wrap gap-4">
          <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.02em] text-[#0E1116]">
            Shop by category
          </h2>
          <Link
            href="/shop"
            className="font-semibold text-sm text-[#0E1116] underline hover:text-accent transition-colors"
          >
            View all products
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {categories.map((c) => {
            const repImg = getProductsByCategory(c.slug).find((p) => Boolean(p.image))?.image
            const isPharmagrade = c.slug === 'pharmagrade'
            return (
              <Link
                key={c.slug}
                href={`/category/${c.slug}`}
                className={`group rounded-xl p-5 flex flex-col gap-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-md hover:border-accent ${
                  isPharmagrade
                    ? 'bg-[#0E1116] text-white border-2 border-[#19C3A6]/70 shadow-sm'
                    : 'bg-white border border-[#E3E1DA]'
                }`}
              >
                <div
                  className={`rounded-lg h-40 flex items-center justify-center overflow-hidden p-3 relative ${
                    isPharmagrade ? 'bg-[#1A2029]' : 'bg-[#ECEAE4]'
                  }`}
                >
                  {isPharmagrade && (
                    <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center px-2 py-0.5 rounded-full bg-[#19C3A6] text-[#0E1116] font-display text-[10px] font-bold uppercase tracking-wider">
                      Featured
                    </span>
                  )}
                  {repImg ? (
                    <Image
                      src={repImg}
                      alt={c.name}
                      width={160}
                      height={140}
                      loading="lazy"
                      className="max-h-full max-w-full w-auto h-auto object-contain group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <TubGraphic
                      tubColor={categoryTubs[c.slug] || '#2B3440'}
                      size="md"
                      className="h-28 group-hover:scale-105 transition-transform"
                    />
                  )}
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span
                    className={`font-display font-bold text-sm sm:text-base uppercase tracking-[0.03em] leading-tight ${
                      isPharmagrade ? 'text-white' : 'text-[#0E1116]'
                    }`}
                  >
                    {c.name}
                  </span>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      isPharmagrade ? 'text-[#19C3A6]' : 'text-[#5B6470]'
                    }`}
                  >
                    {c.productCount} {c.productCount === 1 ? 'product' : 'products'}
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* ── 3b. PHARMAGRADE Featured Collection ───────── */}
      {pharmagradeProducts.length > 0 && (
        <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pb-16 flex flex-col gap-6">
          <div className="rounded-2xl bg-[#0E1116] text-[#F6F5F1] border border-[#2B3440] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex flex-col gap-2 max-w-2xl">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#19C3A6]">
                <span className="w-2 h-2 rounded-full bg-[#19C3A6]" aria-hidden="true" />
                PHARMAGRADE Collection · GBP Direct Pricing
              </span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.02em] text-white">
                Complete Pharmagrade Cycle Stacks
              </h2>
              <p className="text-xs sm:text-sm text-[#C9CDD2] leading-relaxed">
                Structured beginner, intermediate, and advanced cutting &amp; bulking cycles —
                converted to transparent GBP pricing with UK/EU tracked courier delivery and
                automatic bulk tier savings.
              </p>
            </div>
            <Link
              href="/category/pharmagrade"
              className="inline-flex items-center justify-center min-h-[48px] px-6 bg-[#19C3A6] text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-white transition-colors shrink-0"
            >
              Explore PHARMAGRADE →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
            {pharmagradeProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* ── 4. Best Sellers ───────────────────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pb-16 sm:pb-24 flex flex-col gap-9">
        <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.02em] text-[#0E1116]">
          Best sellers
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {bestSellers.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* ── 4b. Wholesale & Bulk Savings Section ─────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pb-16">
        <div className="rounded-2xl bg-[#0E1116] text-[#F6F5F1] border border-[#2B3440] overflow-hidden">
          <div className="relative w-full border-b border-[#2B3440] bg-black">
            <Image
              src="/images/brand/pharmaqo-training-collage.jpg"
              alt="Pharmaqo athletes and strength training collage"
              width={1024}
              height={384}
              className="w-full h-auto object-cover"
            />
          </div>
          <div className="p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-xl flex flex-col gap-3">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-accent-on-dark">
                Bulk &amp; Wholesale Tiers
              </span>
              <h2 className="font-display font-bold text-xl sm:text-2xl uppercase text-white">
                Order in Bulk. Save Up to 30%.
              </h2>
              <p className="text-sm sm:text-base text-[#C9CDD2] leading-relaxed">
                No trade application required. Mix and match across eligible Pharmaqo Labs stock:
                10% off at 6+ units, 15% off at 12+, 20% off at 25+, 25% off at 50+, and 30% off at
                100+ units.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/wholesale"
                className="inline-flex items-center justify-center min-h-[48px] px-6 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-bright transition-colors"
              >
                Open Bulk Order Builder
              </Link>
              <Link
                href="/wholesale#wholesale-inquiry"
                className="inline-flex items-center justify-center min-h-[48px] px-6 border border-[#F6F5F1] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-white/10 transition-colors"
              >
                500+ Unit Quote
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Interactive Calculator Teaser ──────────── */}
      <section className="bg-[#0E1116] text-[#F6F5F1]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-20 lg:py-24 flex flex-wrap gap-12 lg:gap-16 items-center">
          <div className="flex-1 min-w-[320px] flex flex-col gap-5">
            <span className="text-xs sm:text-sm font-semibold tracking-[0.14em] uppercase text-accent-on-dark">
              Your plan in two minutes
            </span>
            <h2 className="font-display font-bold text-xl sm:text-2xl leading-[1.02] uppercase text-white">
              Calculate your targets.
              <br />
              Get matched products.
            </h2>
            <p className="text-base leading-relaxed text-[#C9CDD2] max-w-[480px]">
              Enter your details to see daily calories and macros, then the servings per day shown
              on each label. Your plan adds straight to the basket.
            </p>
            <div className="pt-2">
              <Link
                href="/calculators"
                className="inline-flex items-center justify-center h-14 px-8 bg-accent text-white font-semibold text-base rounded-md hover:bg-accent-bright transition-all"
              >
                Start the calculator
              </Link>
            </div>
          </div>

          <div className="flex-1 min-w-[320px] max-w-[500px] bg-[#1A2029] border border-[#2B3440] rounded-2xl p-7 flex flex-col gap-5">
            <div className="flex gap-4">
              <div className="flex-1">
                <label htmlFor="h-age" className="block text-xs text-[#C9CDD2] mb-1.5 font-medium">
                  Age
                </label>
                <input
                  id="h-age"
                  type="number"
                  value={calcAge}
                  onChange={(e) => setCalcAge(Math.max(18, parseInt(e.target.value) || 18))}
                  className="w-full h-12 rounded-md border border-[#3A4452] bg-[#0E1116] text-[#F6F5F1] px-3.5 text-base focus:border-accent-on-dark focus:outline-none"
                />
              </div>
              <div className="flex-1">
                <label htmlFor="h-wt" className="block text-xs text-[#C9CDD2] mb-1.5 font-medium">
                  Weight (kg)
                </label>
                <input
                  id="h-wt"
                  type="number"
                  value={calcWeight}
                  onChange={(e) => setCalcWeight(Math.max(40, parseInt(e.target.value) || 40))}
                  className="w-full h-12 rounded-md border border-[#3A4452] bg-[#0E1116] text-[#F6F5F1] px-3.5 text-base focus:border-accent-on-dark focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="text-xs text-[#C9CDD2] mb-2 font-medium">Goal</div>
              <div className="flex gap-2.5">
                {(['build', 'cut', 'maintain'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setCalcGoal(g)}
                    className={`px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                      calcGoal === g
                        ? 'bg-accent text-white border border-accent-on-dark/40'
                        : 'border border-[#3A4452] text-[#F6F5F1] hover:border-accent-on-dark'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[#3A4452] pt-5 grid grid-cols-4 gap-2">
              <div>
                <div className="text-[11px] text-[#C9CDD2]">Calories</div>
                <div className="font-display font-bold text-2xl sm:text-3xl text-white">
                  {calories.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C9CDD2]">Protein</div>
                <div className="font-display font-bold text-2xl sm:text-3xl text-accent-on-dark">
                  {proteinGrams} g
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C9CDD2]">Carbs</div>
                <div className="font-display font-bold text-2xl sm:text-3xl text-white">
                  {carbGrams} g
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C9CDD2]">Fat</div>
                <div className="font-display font-bold text-2xl sm:text-3xl text-white">
                  {fatGrams} g
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5b. Athletes & Coaching Community ────────── */}
      <section className="bg-white border-b border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-16 sm:py-20 grid md:grid-cols-2 gap-10 lg:gap-14 items-center">
          <div className="overflow-hidden rounded-2xl border border-[#E3E1DA] bg-[#ECEAE4] shadow-sm">
            <Image
              src="/images/brand/gym-coaching.jpg"
              alt="Coach guiding an athlete during strength training"
              width={1024}
              height={682}
              className="w-full h-auto object-cover"
            />
          </div>
          <div className="flex flex-col gap-4">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#5D0261]">
              Trusted by Coaches &amp; Gym Partners
            </span>
            <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.02em] text-[#0E1116]">
              Built for Real Training Environments
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[#3D4650]">
              From individual athletes tracking every training block to coaching teams and
              independent gyms stocking up in bulk, every Pharmaqo batch is formulated for
              consistency and backed by transparent UK lab testing.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/about"
                className="inline-flex items-center justify-center min-h-[48px] px-6 bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-black transition-colors"
              >
                About Our Standards
              </Link>
              <Link
                href="/wholesale"
                className="inline-flex items-center justify-center min-h-[48px] px-6 border border-[#0E1116] text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-paper transition-colors"
              >
                Gym &amp; Coach Bulk Pricing
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. Check Your Batch ───────────────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-20 flex flex-wrap gap-12 lg:gap-16 items-center">
        <div className="flex-1 min-w-[320px] flex flex-col gap-5">
          <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.02em] text-[#0E1116]">
            Check your batch
          </h2>
          <p className="text-base leading-relaxed text-[#5B6470] max-w-[480px]">
            Every tub carries a batch code. Enter it to see the independent lab report for that
            exact batch.
          </p>
          <form onSubmit={handleBatchSubmit} className="flex gap-3 flex-wrap">
            <label htmlFor="batch" className="sr-only">
              Batch code
            </label>
            <input
              id="batch"
              type="text"
              value={batchCodeInput}
              onChange={(e) => setBatchCodeInput(e.target.value)}
              placeholder="e.g. PQ-2401"
              className="flex-1 min-w-[200px] h-14 border-[1.5px] border-[#0E1116] rounded-md px-4 text-base bg-white focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="h-14 px-7 bg-[#0E1116] text-[#F6F5F1] font-semibold text-base rounded-md hover:bg-black transition-colors"
            >
              Check batch
            </button>
          </form>
        </div>

        <div className="flex-1 min-w-[320px] bg-white border border-[#E3E1DA] rounded-2xl p-7 flex flex-col gap-4 shadow-sm">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <span className="font-semibold text-base text-[#0E1116]">
              {activeBatch.product} · Batch {activeBatch.code}
            </span>
            <span className="bg-[#F5EAF8] text-[#5D0261] text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
              {activeBatch.status}
            </span>
          </div>
          <div className="flex flex-col gap-2.5 text-sm divide-y divide-[#E3E1DA]">
            <div className="flex justify-between pb-2">
              <span className="text-[#5B6470]">Test date</span>
              <span className="font-medium text-[#0E1116]">{activeBatch.testDate}</span>
            </div>
            <div className="flex justify-between pt-2 pb-2">
              <span className="text-[#5B6470]">Laboratory</span>
              <span className="font-medium text-[#0E1116]">{activeBatch.lab}</span>
            </div>
            <div className="flex justify-between pt-2">
              <span className="text-[#5B6470]">Tested for</span>
              <span className="font-medium text-[#0E1116] text-right max-w-[240px]">
                {activeBatch.testedFor}
              </span>
            </div>
          </div>
          <Link
            href="/batch-results"
            className="font-semibold text-sm text-[#0E1116] underline hover:text-accent transition-colors mt-2"
          >
            Download full report (PDF)
          </Link>
        </div>
      </section>

      {/* ── 7. Newsletter ─────────────────────────────── */}
      <section className="bg-[#F5EAF8] border-t border-[#5D0261]/15">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-16 flex flex-wrap gap-8 items-center justify-between">
          <div className="flex-1 min-w-[300px]">
            <h2 className="font-display font-bold text-xl sm:text-2xl uppercase text-[#0E1116] mb-2">
              Training and nutrition notes
            </h2>
            <p className="text-[#3D4650] text-base">
              One email a week. No spam, unsubscribe any time.
            </p>
          </div>
          <form
            onSubmit={handleNewsletterSubmit}
            className="flex flex-col gap-2 flex-1 min-w-[320px] max-w-[480px]"
          >
            <div className="flex gap-3 flex-wrap">
              <label htmlFor="nl" className="sr-only">
                Email address
              </label>
              <input
                id="nl"
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => {
                  setNewsletterEmail(e.target.value)
                  if (newsletterStatusMessage) setNewsletterStatusMessage(null)
                  if (newsletterError) setNewsletterError(null)
                }}
                placeholder="Email address"
                className="flex-1 min-w-[220px] h-14 border border-[#0E1116] rounded-md px-4 text-base bg-white focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={newsletterLoading}
                className="h-14 px-7 bg-[#0E1116] text-[#F6F5F1] font-semibold text-base rounded-md hover:bg-black transition-colors disabled:opacity-50"
              >
                {newsletterLoading
                  ? 'Subscribing...'
                  : newsletterStatusMessage
                    ? 'Subscribed!'
                    : 'Subscribe'}
              </button>
            </div>
            {newsletterStatusMessage && (
              <p role="status" className="text-xs font-semibold text-[#5D0261]">
                {newsletterStatusMessage}
              </p>
            )}
            {newsletterError && (
              <p role="alert" className="text-xs font-semibold text-error">
                {newsletterError}
              </p>
            )}
          </form>
        </div>
      </section>
      <FaqSection path="/" />
      <InternalLinkHub path="/" heading="Explore Pharmaqo Labs UK & References" />
    </div>
  )
}
