import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Inter, Barlow_Condensed } from 'next/font/google'
import { brand } from '@/lib/brand'
import { buildOrganizationAndWebsiteGraph } from '@/lib/seo'
import Header from '@/components/header'
import Footer from '@/components/footer'
import MobileBottomNav from '@/components/mobile-bottom-nav'
import BackToTop from '@/components/back-to-top'
import ContactIconSprite from '@/components/contact-icon-sprite'
import ScrollToTopOnLoad from '@/components/scroll-to-top'
import { CartProvider } from '@/context/cart-context'
import CartDrawerShell from '@/components/cart-drawer-shell'
import LivePurchaseToast from '@/components/live-purchase-toast'
import JsonLd from '@/components/json-ld'
import SmartsuppWidget from '@/components/smartsupp-widget'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-inter',
})

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-barlow-condensed',
})

const DEFAULT_TITLE = 'Pharmaqo Labs UK — Official Storefront, Lab Tests & Bulk'
const DEFAULT_DESCRIPTION =
  'Official Pharmaqo Labs UK storefront: browse 102 lab-tested formulations with public batch verification, 10–30% wholesale tier discounts, and tracked UK, Ireland & EU delivery.'

export const metadata: Metadata = {
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${brand.name}`,
  },
  description: DEFAULT_DESCRIPTION,
  metadataBase: new URL(brand.url),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: brand.locale,
    siteName: brand.name,
    url: brand.url,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: `${brand.name} Labs UK — ${brand.tagline}`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: ['/og-image.png'],
  },
}

const siteGraph = buildOrganizationAndWebsiteGraph()

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${barlowCondensed.variable}`}>
      <body className="flex min-h-screen flex-col bg-paper text-ink selection:bg-accent selection:text-white">
        <div
          id="page-top-sentinel"
          aria-hidden="true"
          className="h-px w-full pointer-events-none"
        />
        <div id="page-top-anchor" tabIndex={-1} className="sr-only" />
        <ContactIconSprite />
        <JsonLd data={siteGraph} />
        <CartProvider>
          <ScrollToTopOnLoad />
          <Header />
          <main className="flex-1 pb-20 md:pb-0">{children}</main>
          <Footer />
          <MobileBottomNav />
          <BackToTop />
          <CartDrawerShell />
          <LivePurchaseToast />
        </CartProvider>
        <SmartsuppWidget />
      </body>
    </html>
  )
}
