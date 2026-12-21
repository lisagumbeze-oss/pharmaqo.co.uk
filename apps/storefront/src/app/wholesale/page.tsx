import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { brand } from '@/lib/brand'
import { categories, products } from '@/lib/data'
import { getWholesalePricingConfigServer } from '@/lib/wholesale-server'
import { formatWholesalePrice } from '@/lib/wholesale'
import JsonLd from '@/components/json-ld'
import WholesaleBuilderShell from '@/components/wholesale-builder-shell'
import WholesaleInquiryForm from '@/components/wholesale-inquiry-form'
import { WholesalePageTracker } from '@/components/wholesale-page-tracker'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'
import { getPageQuickAnswer } from '@/lib/quick-answer'

const ogImageUrl = products.find((p) => Boolean(p.image))?.image

export const metadata: Metadata = {
  title: 'Wholesale & Bulk Orders — Save Up to 30%',
  description:
    'Order Pharmaqo Labs wholesale and bulk UK stock directly. Mix and match from 6+ units: 10% off at 6+, 15% off at 12+, 20% off at 25+, 25% off at 50+, and 30% off at 100+ units.',
  alternates: {
    canonical: '/wholesale',
  },
  openGraph: {
    title: `Wholesale & Bulk Orders — Save Up to 30% | ${brand.name}`,
    description:
      'Public quantity-tier bulk pricing across 96 Pharmaqo Labs products. No trade login required.',
    url: `${brand.url}/wholesale`,
    type: 'website',
    images: ogImageUrl ? [{ url: ogImageUrl, alt: `${brand.name} Wholesale Catalog` }] : undefined,
  },
  twitter: {
    card: 'summary_large_image',
    title: `Wholesale & Bulk Orders | ${brand.name}`,
    description: 'Automatic wholesale quantity discounts up to 30% on Pharmaqo Labs stock in GBP.',
    images: ogImageUrl ? [ogImageUrl] : undefined,
  },
}

export const dynamic = 'force-dynamic'

export default async function WholesalePage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>
}) {
  const params = await searchParams
  const config = await getWholesalePricingConfigServer()
  const maxDiscount = config.tiers.reduce((m, t) => Math.max(m, t.discountPercent), 0)
  const sampleProduct = products[0]

  const faqItems = [
    {
      question: `What is the minimum order quantity (MOQ) for ${brand.name} wholesale pricing?`,
      answer: `Bulk tier discounts start automatically at ${config.moq} units per product. When cross-variant counting is active, mixing different pack options of the same SKU counts toward the same tier.`,
    },
    {
      question: 'Do I need a trade account or manual approval to buy in bulk?',
      answer:
        'No. Bulk quantity pricing on pharmaqo.co.uk is completely public. Simply increase product quantities on any product page, in the shop, or in our Bulk Order Builder and tiers apply automatically.',
    },
    {
      question: 'How do quantity tier discounts work with existing sale prices?',
      answer: config.stackWithSale
        ? 'Tier discounts apply directly on top of active sale prices when stacked promotions are enabled.'
        : 'To protect margin consistency, bulk discounts do not stack with sale prices by default — our pricing engine automatically gives you whichever price is lower.',
    },
    {
      question: 'How are large UK and EU bulk orders shipped and what are lead times?',
      answer:
        'In-stock UK wholesale orders placed before 2 pm ship same working day via Royal Mail Tracked 48 (£15.00) or DPD Next Day Priority (£30.00). Orders above 500 units or pallet loads receive bespoke dispatch schedules upon inquiry.',
    },
    {
      question: 'Which payment methods are accepted for bulk orders?',
      answer:
        'Orders are settled via Bank Transfer (contact us via WhatsApp after placing your order for bank transfer details) or Cryptocurrency.',
    },
    {
      question: 'What is the return policy on bulk and wholesale orders?',
      answer: `All unopened items in original sealed packaging are covered by our 30-day return guarantee. Contact ${brand.support.email} with your order reference for return authorisation.`,
    },
  ]

  const wholesaleQuickAnswer = getPageQuickAnswer('/wholesale')
  const mergedFaqItems = [
    ...(wholesaleQuickAnswer && wholesaleQuickAnswer.question && wholesaleQuickAnswer.answer
      ? [{ question: wholesaleQuickAnswer.question, answer: wholesaleQuickAnswer.answer }]
      : []),
    ...faqItems,
  ]

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: mergedFaqItems.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: brand.url },
      { '@type': 'ListItem', position: 2, name: 'Wholesale', item: `${brand.url}/wholesale` },
    ],
  }

  return (
    <div className="w-full bg-[#F6F5F1] flex flex-col">
      <WholesalePageTracker />
      <JsonLd data={faqSchema} />
      <JsonLd data={breadcrumbSchema} />

      {/* ── 1. Hero Section ────────────────────────────── */}
      <section className="bg-[#0E1116] text-[#F6F5F1] border-b border-[#2B3440]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-20">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-[#9CA3AF] mb-6"
          >
            <Link href="/" className="hover:text-accent-on-dark transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#F6F5F1]">Wholesale &amp; Bulk Orders</span>
          </nav>

          <div className="max-w-3xl flex flex-col gap-5">
            <span className="inline-flex w-fit items-center px-3 py-1 rounded-full bg-[#690278]/30 border border-accent-on-dark/40 text-accent-on-dark font-display text-xs font-bold uppercase tracking-[0.14em]">
              Direct UK Fulfillment · No Trade Gate Required
            </span>
            <h1 className="font-display font-bold text-5xl sm:text-7xl leading-[0.94] uppercase text-white">
              Wholesale &amp; Bulk Orders
            </h1>
            <p className="text-base sm:text-lg text-[#C9CDD2] leading-relaxed max-w-2xl">
              Save up to {maxDiscount}% across {products.length} authentic {brand.name} Labs lines
              in {categories.length} categories with automatic quantity tiers from {config.moq}{' '}
              units.
            </p>
            <div className="flex flex-wrap gap-3.5 pt-2">
              <a
                href="#bulk-order-builder"
                className="inline-flex items-center justify-center min-h-[48px] px-7 bg-accent text-white font-display font-bold text-sm uppercase tracking-wider rounded-md hover:bg-accent-bright transition-colors border border-accent-on-dark/25"
              >
                Shop wholesale products
              </a>
              <a
                href="#wholesale-inquiry"
                className="inline-flex items-center justify-center min-h-[48px] px-7 border-[1.5px] border-[#F6F5F1] text-[#F6F5F1] font-display font-bold text-sm uppercase tracking-wider rounded-md hover:bg-white/10 transition-colors"
              >
                Ask about large orders
              </a>
            </div>
          </div>

          <div className="mt-10 overflow-hidden rounded-2xl border border-[#2B3440] bg-black shadow-2xl">
            <Image
              src="/images/brand/pharmaqo-training-collage.jpg"
              alt="Pharmaqo training and gym partner showcase"
              width={1024}
              height={384}
              className="w-full h-auto object-cover"
            />
          </div>
        </div>
      </section>

      <QuickAnswer path="/wholesale" includeSchema={false} />

      {/* ── 2. Tier Pricing Table (from pricing engine) ── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 sm:py-16 flex flex-col gap-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-[#5D0261]">
              Transparent Pricing Matrix
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-5xl uppercase text-[#0E1116] mt-1">
              Volume Discount Tiers
            </h2>
          </div>
          {sampleProduct && (
            <p className="text-xs text-[#5B6470]">
              Example based on {sampleProduct.name} (
              {formatWholesalePrice(sampleProduct.price, config)})
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {config.tiers.map((tier) => {
            const exampleUnitMinor = sampleProduct
              ? Math.round((sampleProduct.price * (10000 - tier.discountPercent * 100)) / 10000)
              : 0
            return (
              <div
                key={tier.id}
                className={`rounded-2xl border p-6 flex flex-col gap-3 shadow-sm ${
                  tier.discountPercent > 0
                    ? 'bg-white border-[#E3E1DA] hover:border-accent'
                    : 'bg-paper/70 border-[#E3E1DA]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-2xl uppercase text-[#0E1116]">
                    {tier.label}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      tier.discountPercent > 0
                        ? 'bg-[#F5EAF8] text-[#5D0261]'
                        : 'bg-[#E3E1DA] text-[#5B6470]'
                    }`}
                  >
                    {tier.discountPercent > 0 ? `Save ${tier.discountPercent}%` : 'Base Price'}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[#3D4650]">
                  {tier.maxQty === null
                    ? `${tier.minQty}+ units per SKU`
                    : `${tier.minQty} to ${tier.maxQty} units per SKU`}
                </div>
                {sampleProduct && (
                  <div className="mt-auto pt-3 border-t border-[#E3E1DA] text-xs text-[#5B6470]">
                    Example unit:{' '}
                    <strong className="text-[#0E1116]">
                      {formatWholesalePrice(exampleUnitMinor, config)}
                    </strong>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* ── 3. How It Works ────────────────────────────── */}
      <section className="bg-white border-y border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-16 flex flex-col gap-8">
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase text-[#0E1116]">
            How Bulk Ordering Works
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: 'Choose Products',
                desc: `Filter across all ${categories.length} ${brand.name} Labs categories or paste SKUs directly from CSV.`,
              },
              {
                step: '02',
                title: 'Set Quantities',
                desc: `Hit ${config.moq}+ units per SKU to unlock instant tier pricing with live savings calculation.`,
              },
              {
                step: '03',
                title: 'Place Your Order',
                desc: 'Add your bulk schedule straight into the basket and pay via Bank Transfer (WhatsApp details) or Cryptocurrency.',
              },
              {
                step: '04',
                title: 'Fast Tracked Delivery',
                desc: 'Orders over £40 qualify for free Royal Mail Tracked 48 dispatch, with DPD Next Day available.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-[#E3E1DA] bg-paper/40 p-5 flex flex-col gap-2"
              >
                <span className="font-display font-bold text-2xl text-accent">{item.step}</span>
                <h3 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-[#5B6470]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. Bulk Order Builder (Code-split interactive tool) ── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 sm:py-16 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-[#5D0261]">
              Multi-SKU Quick Order Grid
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-5xl uppercase text-[#0E1116] mt-1">
              Bulk Order Builder
            </h2>
          </div>
          <Link
            href="/shop"
            className="text-xs font-semibold uppercase tracking-wider text-[#0E1116] underline hover:text-accent"
          >
            Browse Standard Shop View →
          </Link>
        </div>

        <WholesaleBuilderShell />
      </section>

      {/* ── 5. Wholesale Guide Copy + Benefits & Trust ─── */}
      <section className="bg-white border-y border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-16 grid gap-10 lg:grid-cols-3">
          <div className="lg:col-span-2 flex flex-col gap-4 text-sm sm:text-base leading-relaxed text-[#3D4650]">
            <h2 className="font-display font-bold text-3xl uppercase text-[#0E1116]">
              Who {brand.name} Wholesale Is Built For
            </h2>
            <p>
              Our public bulk-buying program is designed for independent resellers, sports clubs,
              training clinics, and high-volume buyers seeking authentic{' '}
              <strong>{brand.name} Labs</strong> formulations without waiting weeks for manual
              account approvals or credit applications. Every price tier shown in our catalog is
              calculated deterministically in GBP ({config.currency}) from a single server-verified
              pricing engine, ensuring identical pricing across product pages, the basket drawer,
              and final checkout confirmation.
            </p>
            <h3 className="font-display font-bold text-xl uppercase text-[#0E1116] pt-2">
              Transparent Tier Rules &amp; Batch Provenance
            </h3>
            <p>
              Tier thresholds start at {config.moq} units per product, rewarding larger
              replenishment orders with tiered unit reductions up to {maxDiscount}% off retail
              pricing. Whether ordering injectables, orals, SARMs, peptides, growth hormone, PCT
              products, or curated bundle deals, every order ships with batch codes ready for
              independent verification on our{' '}
              <Link href="/batch-results" className="text-[#5D0261] font-semibold underline">
                Batch Results portal
              </Link>
              . Orders exceeding 500 units or bespoke distribution schedules can submit an inquiry
              below for priority stock allocation and scheduled dispatch.
            </p>
          </div>

          <div className="bg-paper rounded-2xl border border-[#E3E1DA] p-6 flex flex-col gap-4">
            <h3 className="font-display font-bold text-xl uppercase text-[#0E1116]">
              Dispatch &amp; Checkout Guarantees
            </h3>
            <ul className="space-y-3 text-xs text-[#3D4650]">
              <li className="flex gap-2">
                <span className="font-bold text-[#5D0261]">✓</span>
                <span>
                  <strong>Secure Payments:</strong> Existing Stripe &amp; Medusa encrypted payment
                  processing (Visa, Mastercard, Apple Pay, Google Pay, SEPA).
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#5D0261]">✓</span>
                <span>
                  <strong>Tracked Delivery:</strong> Free Royal Mail Tracked 48 over £40 and DPD
                  Next Day Priority across the UK &amp; EU.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[#5D0261]">✓</span>
                <span>
                  <strong>Returns Policy:</strong> 30-day unopened return window with full VAT
                  invoicing.{' '}
                  <Link href="/shipping" className="underline font-semibold text-[#0E1116]">
                    Read shipping &amp; returns
                  </Link>
                </span>
              </li>
            </ul>
            <div className="pt-2 border-t border-[#E3E1DA]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6470] mb-2">
                Popular Wholesale Categories
              </p>
              <div className="flex flex-wrap gap-1.5">
                {categories.slice(0, 6).map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/category/${cat.slug}`}
                    className="px-2.5 py-1 rounded border border-[#CFCDC5] bg-white text-[11px] font-semibold text-[#0E1116] hover:border-accent"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. Large-Order Contact Form ────────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 sm:py-16">
        <WholesaleInquiryForm initialProduct={params.product || ''} />
      </section>

      {/* ── 7. Wholesale FAQ ───────────────────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pb-14 sm:pb-16 flex flex-col gap-6">
        <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase text-[#0E1116]">
          Wholesale Frequently Asked Questions
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {faqItems.map((item) => (
            <div
              key={item.question}
              className="bg-white border border-[#E3E1DA] rounded-xl p-5 flex flex-col gap-2"
            >
              <h3 className="font-display font-bold text-lg uppercase text-[#0E1116]">
                {item.question}
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-[#5B6470]">{item.answer}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── 8. Final CTA Band ──────────────────────────── */}
      <section className="bg-[#0E1116] text-[#F6F5F1]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase text-white">
              Ready to Build Your Bulk Order?
            </h2>
            <p className="text-sm text-[#C9CDD2] mt-1">
              Mix SKUs in the builder or explore full retail &amp; wholesale specifications.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="#bulk-order-builder"
              className="inline-flex items-center justify-center min-h-[48px] px-6 bg-accent text-white font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-accent-bright border border-accent-on-dark/25"
            >
              Back to Order Builder
            </a>
            <Link
              href="/shop"
              className="inline-flex items-center justify-center min-h-[48px] px-6 border border-[#F6F5F1] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-white/10"
            >
              Shop Full Catalog
            </Link>
          </div>
        </div>
      </section>
      <InternalLinkHub path="/wholesale" />
    </div>
  )
}
