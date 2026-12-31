'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Coins,
  ExternalLink,
  Mail,
  MessageCircle,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { brand } from '@/lib/brand'

type ProviderKey = 'moonpay' | 'bitcoincom' | 'coinbase'

interface CryptoProviderGuide {
  id: ProviderKey
  optionLabel: string
  name: string
  tagline: string
  url: string
  urlLabel: string
  bestFor: string
  steps: string[]
}

const PROVIDERS: [CryptoProviderGuide, ...CryptoProviderGuide[]] = [
  {
    id: 'moonpay',
    optionLabel: 'Option #1',
    name: 'MoonPay',
    tagline: 'Fast debit/credit card, Apple Pay & UK bank-to-crypto checkout in minutes.',
    url: 'https://www.moonpay.com/buy',
    urlLabel: 'Open MoonPay.com',
    bestFor: 'Fastest for first-time buyers',
    steps: [
      `Place your order on ${brand.domain}/checkout and select Cryptocurrency to automatically receive 5% OFF your order subtotal.`,
      `Copy your exact GBP order total and the ${brand.name} receiving wallet address provided via WhatsApp or your confirmation email.`,
      'Visit MoonPay.com, select Bitcoin (BTC), Tether (USDT), or USD Coin (USDC), and enter your discounted order total in GBP.',
      `Paste our ${brand.name} wallet address as the destination wallet (double-check every character before continuing).`,
      'Complete quick verification and pay with your debit/credit card, Apple Pay, or UK bank transfer.',
      'Once MoonPay shows the status as "Completed", take a screenshot and send it to us via WhatsApp or email with your order reference (PQ-ORD-...).',
    ],
  },
  {
    id: 'bitcoincom',
    optionLabel: 'Option #2',
    name: 'buy.bitcoin.com',
    tagline: 'Simple direct Bitcoin & crypto purchases sent straight to our wallet.',
    url: 'https://buy.bitcoin.com/',
    urlLabel: 'Open buy.bitcoin.com',
    bestFor: 'Direct BTC / USDT transfers',
    steps: [
      `Complete checkout on ${brand.domain} selecting Cryptocurrency (5% discount applied automatically).`,
      'Note your unique order reference (PQ-ORD-...) and our receiving wallet address from WhatsApp or your confirmation email.',
      'Go to buy.bitcoin.com, choose your cryptocurrency (BTC, USDT, or USDC), and enter your discounted GBP order total.',
      `Enter our ${brand.name} wallet address as the receiving address.`,
      'Follow the on-screen payment prompts to confirm your purchase.',
      'When the transaction status shows "Completed", send us a screenshot along with your order reference (PQ-ORD-...) via WhatsApp or email.',
    ],
  },
  {
    id: 'coinbase',
    optionLabel: 'Option #3',
    name: 'Coinbase.com',
    tagline: 'Trusted UK exchange for instant crypto purchases and wallet transfers.',
    url: 'https://www.coinbase.com/',
    urlLabel: 'Open Coinbase.com',
    bestFor: 'Existing crypto wallet users',
    steps: [
      `Place your order on ${brand.domain}/checkout and select Cryptocurrency to lock in your automatic 5% OFF.`,
      'Sign in to your Coinbase account (or create one) and purchase BTC, USDT, or USDC for your discounted GBP order amount.',
      'Select "Send & Receive" → "Send" in Coinbase.',
      `Paste the exact ${brand.name} wallet address we shared for your order and confirm the send amount.`,
      'Review the network fee and click "Send Now" to broadcast the transaction.',
      'Take a screenshot once the transfer is marked "Completed" and share it with us via WhatsApp or email with your order reference (PQ-ORD-...).',
    ],
  },
]

export default function HowToPayCryptoGuide() {
  const [activeProvider, setActiveProvider] = useState<ProviderKey>('moonpay')
  const currentGuide = PROVIDERS.find((p) => p.id === activeProvider) ?? PROVIDERS[0]

  const whatsappUrl = `https://wa.me/${brand.support.whatsapp}?text=${encodeURIComponent(
    `Hello ${brand.name}, I'm ready to send my completed crypto payment screenshot for my order on ${brand.domain}.`,
  )}`

  const mailtoUrl = `mailto:${brand.support.email}?subject=${encodeURIComponent(
    `Crypto Payment Screenshot — ${brand.name} UK`,
  )}`

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-[#E3E1DA] bg-white p-6 sm:p-10 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#5D0261]/25 bg-[#F5EAF8] px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#5D0261] uppercase">
          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Automatic 5% OFF · No Coupon Code Needed</span>
        </div>

        <h1 className="mt-4 font-display font-bold text-4xl sm:text-5xl uppercase leading-tight tracking-[0.02em] text-[#0E1116]">
          How to Buy &amp; Pay with Crypto (Save 5%)
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5B6470] sm:text-base">
          Paying with Cryptocurrency (<strong className="text-[#0E1116]">BTC / USDT / USDC</strong>)
          in <strong className="text-[#0E1116]">GBP (£)</strong> on{' '}
          <strong className="text-[#0E1116]">{brand.name} Labs UK</strong> automatically deducts{' '}
          <strong className="text-[#5D0261]">5% off your order subtotal</strong> at checkout.
          Don&apos;t have crypto yet? Follow one of our 3 straightforward payment options below.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/shop" className="btn-primary min-h-[44px]">
            <span>Shop &amp; Save 5%</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#0E1116] px-5 font-display text-sm font-semibold uppercase tracking-wider text-[#F6F5F1] transition-colors hover:bg-black"
          >
            <MessageCircle className="h-4 w-4 text-[#19C3A6]" aria-hidden="true" />
            <span>Need Help? Chat on WhatsApp</span>
          </a>
        </div>
      </section>

      {/* 3 Payment Option Selector Cards */}
      <section aria-labelledby="provider-selector-heading">
        <p
          id="provider-selector-heading"
          className="font-display text-xs font-bold tracking-[0.12em] text-[#5D0261] uppercase"
        >
          Payment Instructions — Choose Your Provider
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PROVIDERS.map((provider) => {
            const selected = provider.id === activeProvider
            return (
              <button
                key={provider.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveProvider(provider.id)}
                className={`flex flex-col justify-between rounded-xl border p-5 text-left transition-all cursor-pointer ${
                  selected
                    ? 'border-[#5D0261] bg-[#F5EAF8]/70 shadow-sm ring-1 ring-[#5D0261]/25'
                    : 'border-[#E3E1DA] bg-white hover:border-[#5D0261]/45 hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#5D0261]">
                      {provider.optionLabel}
                    </span>
                    <span className="rounded-full border border-[#E3E1DA] bg-[#F6F5F1] px-2.5 py-0.5 text-[10px] font-semibold text-[#5B6470]">
                      {provider.bestFor}
                    </span>
                  </div>
                  <h2 className="mt-2.5 font-display text-2xl font-bold uppercase tracking-wide text-[#0E1116]">
                    {provider.name}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5B6470]">
                    {provider.tagline}
                  </p>
                </div>

                <span
                  className={`mt-4 inline-flex items-center gap-1 font-display text-xs font-bold uppercase tracking-wider ${
                    selected ? 'text-[#5D0261]' : 'text-[#0E1116]'
                  }`}
                >
                  <span>{selected ? 'Viewing Instructions' : 'View Step-by-Step Guide'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Active Step-by-Step Guide Card */}
      <section className="rounded-2xl border border-[#E3E1DA] bg-white p-6 shadow-sm sm:p-9">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E3E1DA] pb-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5EAF8] text-[#5D0261]">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-xs font-bold text-[#5D0261] uppercase">
                {currentGuide.optionLabel} · Step-by-Step
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[#0E1116]">
                How to Pay with {currentGuide.name}
              </h2>
            </div>
          </div>

          <a
            href={currentGuide.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-md border border-[#5D0261]/30 bg-[#F5EAF8] px-4 font-display text-xs font-bold uppercase tracking-wider text-[#5D0261] transition-colors hover:bg-[#5D0261] hover:text-white"
          >
            <span>{currentGuide.urlLabel}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <ol className="mt-6 space-y-3.5">
          {currentGuide.steps.map((stepText, idx) => (
            <li
              key={stepText}
              className="flex items-start gap-3.5 rounded-xl border border-[#E3E1DA] bg-[#F6F5F1]/70 p-4"
            >
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5D0261] font-mono text-xs font-bold text-white">
                {idx + 1}
              </span>
              <p className="pt-0.5 text-sm leading-relaxed text-[#0E1116]">{stepText}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Important Final Step — Screenshot & Proof of Payment Notice */}
      <section className="rounded-2xl border border-[#5D0261]/25 bg-[#F5EAF8] p-6 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#5D0261]/20 bg-white text-[#5D0261] shadow-sm">
              <Camera className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-xs font-bold tracking-widest text-[#5D0261] uppercase">
                Important Final Step
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-[#0E1116]">
                Send Your Screenshot Once &ldquo;Completed&rdquo;
              </h2>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#3D4650]">
                After payment is sent, please share a screenshot once the transaction status shows{' '}
                <strong className="text-[#0E1116]">&ldquo;Completed&rdquo;</strong> along with your
                order reference (
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-[#5D0261]">
                  PQ-ORD-...
                </code>
                ) via WhatsApp, email ({brand.support.email}), or our{' '}
                <Link href="/contact" className="font-semibold text-[#5D0261] underline">
                  support page
                </Link>{' '}
                for prompt UK &amp; EU dispatch.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[#0E1116] px-5 font-display text-xs font-bold uppercase tracking-wider text-[#F6F5F1] shadow-sm transition-colors hover:bg-black"
            >
              <MessageCircle className="h-4 w-4 text-[#19C3A6]" aria-hidden="true" />
              <span>Send via WhatsApp</span>
            </a>
            <a
              href={mailtoUrl}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#5D0261]/30 bg-white px-5 font-display text-xs font-bold uppercase tracking-wider text-[#5D0261] transition-colors hover:bg-[#5D0261] hover:text-white"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>Email Screenshot</span>
            </a>
          </div>
        </div>
      </section>

      {/* Trust Strip */}
      <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-xs font-medium text-[#5B6470]">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-[#5D0261]" aria-hidden="true" />
          Automatic 5% OFF Crypto Orders
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#5D0261]" aria-hidden="true" />
          BTC · USDT · USDC Accepted (GBP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#5D0261]" aria-hidden="true" />
          Minimum Order £100 · Tracked UK &amp; EU Dispatch
        </span>
      </div>
    </div>
  )
}
