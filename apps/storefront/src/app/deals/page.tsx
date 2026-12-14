import type { Metadata } from 'next'
import Link from 'next/link'
import { brand } from '@/lib/brand'
import { products } from '@/lib/data'
import { getSeasonalPromoConfig, isSeasonalPromoActive } from '@/lib/promo'
import {
  buildBreadcrumbSchema,
  buildCollectionSchema,
  buildFaqSchema,
  buildPageMetadata,
} from '@/lib/seo'
import ProductCard from '@/components/product-card'
import PromoCountdown from '@/components/promo-countdown'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'
import JsonLd from '@/components/json-ld'

export const dynamic = 'force-dynamic'

const DEALS_TITLE = 'Winter Deals: Save Up to £25 + Free UK Delivery (£180+)'
const DEALS_DESC =
  'Winter Peak & Boxing Day Offer at Pharmaqo UK (14 Dec 2026 – 5 Jan 2027): Spend £120+ for £12 off, Spend £200+ for £25 off, and unlock Free UK Tracked 48 Delivery at £180+.'

export const metadata: Metadata = buildPageMetadata({
  title: DEALS_TITLE,
  description: DEALS_DESC,
  path: '/deals',
})

export default function DealsPage() {
  const promo = getSeasonalPromoConfig()
  const active = isSeasonalPromoActive(promo)

  const featuredDeals = products
    .filter((p) => p.categorySlug === 'pharmagrade' || p.categorySlug === 'bundle-deals')
    .slice(0, 8)

  const faqItems = [
    {
      question: 'What is the Winter Spend & Save offer at Pharmaqo UK and when does it end?',
      answer:
        'From 14 Dec 2026 to 5 Jan 2027 (23:59 GMT), eligible retail orders automatically receive £12 off at £120+ or £25 off at £200+ (excl. VAT), plus Free UK Royal Mail Tracked 48 delivery (£15.00 saved) on UK orders of £180.00+.',
    },
    {
      question: 'Do I need a promo code to get the Winter discount and Free UK Shipping?',
      answer:
        'No code is needed — both the £12/£25 spend discount and Free UK Tracked 48 delivery at £180+ apply automatically in your basket and at checkout.',
    },
    {
      question: 'Does Winter Spend & Save stack with 10+ unit wholesale bulk discounts?',
      answer:
        'To protect consistent pricing, Spend & Save applies automatically to eligible retail items (best-of rule; items already discounted by 10+/50+/100+ wholesale bulk tiers keep their bulk rate). Free UK delivery at £180+ and the 5% Cryptocurrency checkout discount still combine cleanly.',
    },
    {
      question: 'Which items are excluded from Winter Spend & Save?',
      answer:
        'Needles and Syringes and items already discounted under 10+ wholesale bulk tiers are excluded from the £12/£25 spend discount.',
    },
  ]

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Seasonal Deals', path: '/deals' },
  ])
  const collectionSchema = buildCollectionSchema({
    name: active ? DEALS_TITLE : `Deals & Bulk Offers — ${brand.name}`,
    description: DEALS_DESC,
    path: '/deals',
    items: featuredDeals.map((p) => ({
      name: p.name,
      path: `/product/${p.handle}`,
      image: p.image,
    })),
  })
  const faqSchema = buildFaqSchema(faqItems)

  return (
    <div className="w-full bg-[#F6F5F1] min-h-screen flex flex-col">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={collectionSchema} />
      <JsonLd data={faqSchema} />

      {/* Hero */}
      <section className="bg-[#0E1116] text-[#F6F5F1] border-b border-[#2B3440]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-20 flex flex-col gap-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#9CA3AF]">
            <Link href="/" className="hover:text-accent-on-dark">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#F6F5F1]">Deals</span>
          </nav>

          {active ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#690278]/40 border border-accent-on-dark/40 text-accent-on-dark font-display text-xs font-bold uppercase tracking-wider">
                  14 Dec 2026 – 5 Jan 2027
                </span>
                <PromoCountdown endAtIso={promo.endAt} />
              </div>

              <h1 className="font-display font-bold text-4xl sm:text-6xl uppercase tracking-[0.01em] text-white max-w-4xl leading-[0.96]">
                Winter Peak &amp; Boxing Day Spend &amp; Save
              </h1>
              <p className="text-base sm:text-lg text-[#C9CDD2] max-w-2xl leading-relaxed">
                Spend <strong className="text-white">£120+</strong> for{' '}
                <strong className="text-[#19C3A6]">£12 off</strong> or{' '}
                <strong className="text-white">£200+</strong> for{' '}
                <strong className="text-[#19C3A6]">£25 off</strong> automatically — plus{' '}
                <strong className="text-white">Free UK Royal Mail Tracked 48 Delivery</strong> on UK
                orders over <strong className="text-white">£180</strong>.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-center min-h-[48px] px-7 bg-accent text-white font-display font-bold text-sm uppercase tracking-wider rounded-md hover:bg-accent-bright transition-colors"
                >
                  Shop All Eligible Products →
                </Link>
                <Link
                  href="/category/pharmagrade"
                  className="inline-flex items-center justify-center min-h-[48px] px-7 border border-[#19C3A6] text-[#19C3A6] font-display font-bold text-sm uppercase tracking-wider rounded-md hover:bg-[#19C3A6] hover:text-[#0E1116] transition-colors"
                >
                  Explore PHARMAGRADE Stacks
                </Link>
              </div>
            </>
          ) : (
            <>
              <span className="w-fit px-3 py-1 rounded-full bg-white/10 text-[#C9CDD2] font-display text-xs font-bold uppercase tracking-wider">
                Seasonal Campaign Ended
              </span>
              <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase text-white max-w-3xl">
                Winter Spend &amp; Save Has Ended — Wholesale Tiers Remain Live
              </h1>
              <p className="text-base text-[#C9CDD2] max-w-2xl">
                Our seasonal Winter Spend &amp; Save window closed on 5 Jan 2027. Automatic 5%–15%
                bulk tier discounts on 10+ units and 5% Cryptocurrency checkout savings are still
                active year-round.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/wholesale"
                  className="inline-flex items-center justify-center min-h-[48px] px-7 bg-accent text-white font-display font-bold text-sm uppercase tracking-wider rounded-md"
                >
                  Open Bulk Order Builder →
                </Link>
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-center min-h-[48px] px-7 border border-white text-white font-display font-bold text-sm uppercase tracking-wider rounded-md"
                >
                  Browse Full Catalog
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      <QuickAnswer path="/deals" includeSchema={false} />

      {/* 3-Step Summary */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-12 grid gap-4 sm:grid-cols-3">
        <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm">
          <span className="font-display font-bold text-2xl text-accent">TIER 01</span>
          <h2 className="font-display font-bold text-xl uppercase text-[#0E1116] mt-1">
            Spend £120+ · Save £12
          </h2>
          <p className="text-xs text-[#5B6470] mt-2 leading-relaxed">
            Applied automatically in your basket on eligible non-bulk items (up to 10% instant
            savings).
          </p>
        </div>
        <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm">
          <span className="font-display font-bold text-2xl text-[#0B6B5B]">TIER 02</span>
          <h2 className="font-display font-bold text-xl uppercase text-[#0E1116] mt-1">
            Free UK Shipping £180+
          </h2>
          <p className="text-xs text-[#5B6470] mt-2 leading-relaxed">
            Waives the £15.00 UK Royal Mail Tracked 48 fee automatically at checkout once net
            subtotal hits £180.00.
          </p>
        </div>
        <div className="bg-white border-2 border-[#5D0261]/30 rounded-2xl p-6 shadow-sm">
          <span className="font-display font-bold text-2xl text-[#5D0261]">TIER 03</span>
          <h2 className="font-display font-bold text-xl uppercase text-[#0E1116] mt-1">
            Spend £200+ · Save £25
          </h2>
          <p className="text-xs text-[#5B6470] mt-2 leading-relaxed">
            Unlocks £25 off your subtotal + Free UK Tracked 48 Delivery (£40 total UK value) + extra
            5% off with Crypto.
          </p>
        </div>
      </section>

      {/* Featured Qualifying Bundles & PHARMAGRADE Stacks */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pb-14 flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-accent">
              Instant £180+ Free UK Shipping &amp; £25 Off Eligible
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase text-[#0E1116] mt-1">
              Featured PHARMAGRADE &amp; Bundle Deals
            </h2>
          </div>
          <Link href="/shop" className="text-xs font-bold uppercase text-[#5D0261] underline">
            View all {products.length} products →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {featuredDeals.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* Plain-Language Terms & FAQ */}
      <section className="bg-white border-y border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-12 grid gap-8 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              Offer Terms &amp; Conditions
            </h2>
            <p className="text-sm text-[#3D4650] leading-relaxed">{promo.termsSummary}</p>
            <ul className="text-xs text-[#5B6470] space-y-1.5 list-disc pl-5">
              <li>
                Promoter: {brand.legalName} (pharmaqo.co.uk), England &amp; Wales No. 14892019.
              </li>
              <li>20% UK VAT is calculated on the net discounted subtotal at checkout.</li>
              <li>30-day unopened return guarantee applies to all promotional orders.</li>
            </ul>
          </div>

          <div className="flex flex-col gap-4">
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {faqItems.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-[#E3E1DA] bg-paper/40 p-4">
                  <h3 className="font-bold text-sm text-[#0E1116]">{item.question}</h3>
                  <p className="mt-1 text-xs text-[#3D4650] leading-relaxed">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <InternalLinkHub path="/deals" />
    </div>
  )
}
