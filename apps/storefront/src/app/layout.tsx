import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Script from 'next/script'
import { brand } from '@/lib/brand'
import Header from '@/components/header'
import Footer from '@/components/footer'
import MobileBottomNav from '@/components/mobile-bottom-nav'
import BackToTop from '@/components/back-to-top'
import ScrollToTopOnLoad from '@/components/scroll-to-top'
import { CartProvider } from '@/context/cart-context'
import CartDrawerShell from '@/components/cart-drawer-shell'
import JsonLd from '@/components/json-ld'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: `${brand.name} — ${brand.tagline}`,
    template: `%s | ${brand.name}`,
  },
  description: `${brand.name} is a UK-based supplier delivering lab-tested, transparently dosed formulations with retail & wholesale tier pricing and free UK delivery over £40.`,
  metadataBase: new URL(brand.url),
  openGraph: {
    type: 'website',
    locale: brand.locale,
    siteName: brand.name,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: `${brand.name} — ${brand.tagline}`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${brand.name} — ${brand.tagline}`,
    description: `${brand.name} is a UK-based supplier delivering lab-tested, transparently dosed formulations with retail & wholesale tier pricing and free UK delivery over £40.`,
    images: ['/og-image.png'],
  },
}

const orgSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: brand.name,
  legalName: brand.legalName,
  url: brand.url,
  logo: `${brand.url}/images/logo.png`,
  image: `${brand.url}/og-image.png`,
  email: brand.support.email,
}

const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: brand.name,
  url: brand.url,
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="flex min-h-screen flex-col bg-paper text-ink selection:bg-accent selection:text-white">
        <JsonLd data={orgSchema} />
        <JsonLd data={websiteSchema} />
        <CartProvider>
          <ScrollToTopOnLoad />
          <Header />
          <main className="flex-1 pb-20 md:pb-0">{children}</main>
          <Footer />
          <MobileBottomNav />
          <BackToTop />
          <CartDrawerShell />
        </CartProvider>
        {/* Smartsupp Live Chat script */}
        <Script id="smartsupp-live-chat" strategy="afterInteractive">
          {`
            var _smartsupp = _smartsupp || {};
            _smartsupp.key = '066c33c30d5a0cddcfb7a8750f96fe6b77709e72';
            _smartsupp.orientation = 'right';
            _smartsupp.offsetY = window.innerWidth < 768 ? 78 : 20;
            window.smartsupp||(function(d) {
              var s,c,o=smartsupp=function(){ o._.push(arguments)};o._=[];
              s=d.getElementsByTagName('script')[0];c=d.createElement('script');
              c.type='text/javascript';c.charset='utf-8';c.async=true;
              c.src='https://www.smartsuppchat.com/loader.js?';s.parentNode.insertBefore(c,s);
            })(document);
          `}
        </Script>
        <noscript>
          Powered by{' '}
          <a href="https://www.smartsupp.com" target="_blank" rel="noopener noreferrer">
            Smartsupp
          </a>
        </noscript>
      </body>
    </html>
  )
}
