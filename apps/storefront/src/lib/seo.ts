import type { Metadata } from 'next'
import { brand } from '@/lib/brand'

export const SITE_URL = brand.url.replace(/\/+$/, '')
export const ORG_ID = `${SITE_URL}/#organization`
export const WEBSITE_ID = `${SITE_URL}/#website`
export const LAST_UPDATED_ISO = '2026-12-10'

export interface PageMetadataOptions {
  /** Page title WITHOUT brand suffix (root layout template appends `| Pharmaqo`) */
  title: string
  description: string
  /** Relative path starting with `/` (e.g. `/about`, `/shop`, `/product/slug`) */
  path: string
  /** Optional OG image URL (relative or absolute) */
  image?: string
  imageAlt?: string
  type?: 'website' | 'article'
  noIndex?: boolean
}

export function buildAbsoluteUrl(path: string): string {
  if (!path || path === '/') return SITE_URL
  const clean = path.startsWith('/') ? path : `/${path}`
  return `${SITE_URL}${clean}`
}

export function buildPageMetadata(options: PageMetadataOptions): Metadata {
  const canonicalPath = options.path.startsWith('/') ? options.path : `/${options.path}`
  const absoluteUrl = buildAbsoluteUrl(canonicalPath)
  const ogImage = options.image || '/og-image.png'
  const ogAlt = options.imageAlt || `${options.title} — ${brand.name}`

  return {
    title: options.title,
    description: options.description,
    alternates: {
      canonical: canonicalPath,
    },
    ...(options.noIndex
      ? {
          robots: {
            index: false,
            follow: false,
          },
        }
      : {}),
    openGraph: {
      type: options.type || 'website',
      locale: brand.locale,
      url: absoluteUrl,
      siteName: brand.name,
      title: `${options.title} | ${brand.name}`,
      description: options.description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: ogAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${options.title} | ${brand.name}`,
      description: options.description,
      images: [ogImage],
    },
  }
}

export function buildOrganizationAndWebsiteGraph(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: brand.name,
        legalName: brand.legalName,
        url: SITE_URL,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/images/logo.png`,
        },
        image: `${SITE_URL}/og-image.png`,
        email: brand.support.email,
        address: {
          '@type': 'PostalAddress',
          streetAddress: '71-75 Shelton Street, Covent Garden',
          addressLocality: 'London',
          postalCode: 'WC2H 9JQ',
          addressCountry: 'GB',
        },
        contactPoint: [
          {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: brand.support.email,
            areaServed: ['GB', 'EU'],
            availableLanguage: ['English'],
          },
        ],
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        url: SITE_URL,
        name: brand.name,
        description:
          'UK-based Pharmaqo Labs storefront delivering lab-tested formulations with public batch verification, retail and wholesale bulk pricing, and tracked UK & EU delivery.',
        inLanguage: 'en-GB',
        publisher: {
          '@id': ORG_ID,
        },
      },
    ],
  }
}

export interface BreadcrumbItem {
  name: string
  path: string
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildAbsoluteUrl(item.path),
    })),
  }
}

export function buildWebPageSchema(options: {
  type?: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage' | 'FAQPage'
  name: string
  description: string
  path: string
  dateModified?: string
}): Record<string, unknown> {
  const url = buildAbsoluteUrl(options.path)
  return {
    '@context': 'https://schema.org',
    '@type': options.type || 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: options.name,
    description: options.description,
    inLanguage: 'en-GB',
    dateModified: options.dateModified || LAST_UPDATED_ISO,
    isPartOf: {
      '@id': WEBSITE_ID,
    },
    about: {
      '@id': ORG_ID,
    },
  }
}

export function buildFaqSchema(
  entries: { question: string; answer: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: entries.map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: entry.answer,
      },
    })),
  }
}

export function buildCollectionSchema(options: {
  name: string
  description: string
  path: string
  items: { name: string; path: string; image?: string }[]
}): Record<string, unknown> {
  const url = buildAbsoluteUrl(options.path)
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#collection`,
    url,
    name: options.name,
    description: options.description,
    inLanguage: 'en-GB',
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: options.items.length,
      itemListElement: options.items.slice(0, 50).map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        url: buildAbsoluteUrl(item.path),
        ...(item.image ? { image: item.image } : {}),
      })),
    },
  }
}

export interface ProductSeoOverride {
  title: string
  description: string
}

/**
 * Targeted title/description overrides for high-impression and striking-distance
 * UK & Ireland organic ranking products identified from SEMrush position data.
 */
export const PRODUCT_SEO_OVERRIDES: Record<string, ProductSeoOverride> = {
  'hcg-5000iu-pharmaqo-labs': {
    title: 'Order HCG 5000iu Online UK — Lab Tested Pharmaqo Labs',
    description:
      'Order Pharmaqo Labs HCG 5000iu online in the UK with tracked Royal Mail or DPD Next Day delivery, independent lab verification, and up to 30% bulk savings.',
  },
  'clenbuterol-pharmaqo-labs': {
    title: 'Clenbuterol 40mcg Tablets UK (Clen Pills / Clenbolic) — Pharmaqo',
    description:
      'Buy Pharmaqo Labs Clenbuterol 40mcg tablets (Clenbolic / Clen pills) online in the UK. Independently batch tested with tracked UK & EU delivery and up to 30% bulk savings.',
  },
  'proviron-pharmaqo-labs-50tab-25mg': {
    title: 'Proviron 25mg Tablets (50 Tabs) — Pharmaqo Labs UK',
    description:
      'Buy authentic Pharmaqo Labs Proviron 25mg tablets (50 tabs, Mesterolone) online in the UK. Batch verified, tracked UK & EU dispatch, and 10–30% bulk tier discounts.',
  },
  'mt-2-melanotan-10mg-pharmaqo-labs': {
    title: 'MT-2 Melanotan 2 (10mg) — Pharmaqo Labs UK & Ireland',
    description:
      'Order Pharmaqo Labs MT-2 (Melanotan 2, 10mg) with tracked UK, Ireland & EU DPD delivery, public batch lab reports, and bulk tier savings up to 30%.',
  },
  'tri-ester-test-400-pharmaqo-labs': {
    title: 'Tri-Ester Test 400 (Test400 / Tri Test) UK — Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs Tri-Ester Test 400 (Test400 / Tri Test 400mg/ml) online in the UK. Lab-verified formulation with tracked Royal Mail & DPD Next Day delivery and up to 30% bulk discounts.',
  },
  'anavar-10mg-pharmaqo-labs': {
    title: 'Pharmaqo Anavar 10mg (Oxandrolone) UK — Lab Tested',
    description:
      'Order lab-tested Pharmaqo Labs Anavar 10mg in the UK. Public batch certificates, tracked UK & EU courier delivery, and automatic 10–30% wholesale tier discounts.',
  },
  'anavar-50mg-pharmaqo-labs': {
    title: 'Anavar 50mg (Oxandrolone) UK — Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs Anavar 50mg tablets online in the UK with independent batch lab testing, tracked UK & EU delivery, and bulk tier pricing up to 30% off.',
  },
  'caber-cabergoline-pharmaqo-labs-10tab1mg': {
    title: 'Buy Cabergoline 1mg (10 Tabs) UK — Pharmaqo Labs',
    description:
      'Buy Pharmaqo Labs Cabergoline 1mg (10 tablets) online in the UK. Independently batch tested with fast tracked UK & EU dispatch and bulk savings up to 30%.',
  },
  'primobolan-depot-pharmaqo-labs': {
    title: 'Primobolan Depot (100mg/ml) UK — Pharmaqo Labs',
    description:
      'Shop authentic Pharmaqo Labs Primobolan Depot online in the UK. Independent lab test verification, tracked UK & EU delivery, and automatic 10–30% bulk tier discounts.',
  },
  'testosterone-e-300mg-pharmaqo-labs-amps': {
    title: 'Testosterone E 300 (Testosterone 300 Amps) UK — Pharmaqo Labs',
    description:
      'Order Pharmaqo Labs Testosterone E 300 (300mg/ml ampoules) in the UK. Batch tested for purity and potency with tracked UK & EU courier dispatch and up to 30% bulk pricing.',
  },
  'testosterone-c-200mg-pharmaqo-labs-amps': {
    title: 'Testosterone C 200 (Test 200 Amps) UK — Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs Testosterone C 200mg/ml ampoules online in the UK. Independent lab verification, tracked UK & EU delivery, and up to 30% wholesale savings.',
  },
  'yk11-5mg-pharmaqo-labs': {
    title: 'YK-11 (5mg) SARMs UK — Pharmaqo Labs',
    description:
      'Order Pharmaqo Labs YK-11 5mg online in the UK. Lab-verified SARM formulation with tracked UK & EU shipping and automatic 10–30% wholesale tier discounts.',
  },
  'clomid-50mg-pharmaqo-labs': {
    title: 'Clomid Buy Online UK (50mg Clomiphene) — Pharmaqo Labs',
    description:
      'Buy authentic Pharmaqo Labs Clomid 50mg tablets online in the UK. Independently batch tested for purity and potency with tracked UK & EU delivery and 10–30% bulk savings.',
  },
  'tamoxifen-nolvadex-20mg-pharmaqo-labs': {
    title: 'Buy Nolvadex 20mg UK (Tamoxifen) — Pharmaqo Labs',
    description:
      'Order lab-tested Pharmaqo Labs Tamoxifen (Nolvadex) 20mg tablets online in the UK. Public batch lab reports, tracked UK & EU courier dispatch, and automatic 10–30% wholesale tiers.',
  },
  'halotestin-pharmaqo-labs-10mg-60tabs': {
    title: 'Buy Halotestin 10mg Tablets UK (60 Tabs) — Pharmaqo',
    description:
      'Check Pharmaqo Labs Halotestin 10mg (60 tablets) UK price and order online with independent lab verification, tracked UK & EU delivery, and automatic 10–30% bulk discounts.',
  },
  'winstrol-100-inject-pharmaqo-labs': {
    title: 'Winstrol 100 Injection UK Price — Pharmaqo Labs',
    description:
      'Order Pharmaqo Labs Winstrol 100mg/ml injectable online in the UK. Transparent GBP retail and bulk tier pricing (10–30% off), UKAS ISO 17025 lab testing, and tracked UK & EU dispatch.',
  },
  'dhb-1-testosterone-cypionate-test-cyp-dhb-pharmaqo-labs': {
    title: 'DHB 1-Testosterone Cypionate UK — Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs DHB 1-Testosterone Cypionate online in the UK. Independently batch verified with tracked Royal Mail & DPD delivery and automatic bulk discounts up to 30%.',
  },
  'masteron-drostanolone-propionate-100mg-pharmaqo-labs-amps': {
    title: 'Buy Masteron Propionate 100mg Amps UK — Pharmaqo Labs',
    description:
      'Buy Pharmaqo Labs Masteron (Drostanolone Propionate 100mg/ml ampoules) online in the UK. Independent lab certificates, tracked UK & EU delivery, and up to 30% bulk savings.',
  },
  'superdrol-25-pharmaqo-labs': {
    title: 'Superdrol 25mg Tablets UK — Lab-Tested Pharmaqo Labs',
    description:
      'Order Pharmaqo Labs Superdrol 25mg online in the UK. Independently batch verified with tracked UK & EU delivery and automatic 10–30% bulk tier discounts from 6+ units.',
  },
  'testosterone-aq-50-pharmaqo-labs': {
    title: 'Testosterone AQ 50 (50mg/ml) UK — Lab-Tested Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs Testosterone AQ 50 online in the UK. Public third-party lab verification, tracked UK & EU courier dispatch, and automatic 10–30% bulk savings.',
  },
  'boldenone-300-pharmaqo-labs': {
    title: 'Boldenone 300 (300mg/ml) UK — Lab-Tested Pharmaqo Labs',
    description:
      'Buy Pharmaqo Labs Boldenone 300 (Boldenone Undecylenate 300mg/ml) online in the UK. Independent lab verification, tracked UK & EU delivery, and 10–30% bulk tier discounts.',
  },
}

export const CATEGORY_SEO_OVERRIDES: Record<string, ProductSeoOverride> = {
  pharmagrade: {
    title: 'PHARMAGRADE Cycle Stacks UK (GBP) — Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs PHARMAGRADE beginner & advanced cutting and bulking cycle stacks priced in GBP with automatic 10–30% bulk tier discounts and tracked UK & EU delivery.',
  },
  pct: {
    title: 'PCT Supplements & Post Cycle Support UK — Pharmaqo Labs',
    description:
      'Shop lab-tested Pharmaqo Labs PCT supplements and post-cycle support products in the UK with public batch reports, tracked UK & EU delivery, and up to 30% bulk savings.',
  },
  sustanon: {
    title: 'Buy Sustanon 250 UK — Lab-Tested Pharmaqo Labs',
    description:
      'Buy authentic Pharmaqo Labs Sustanon online in the UK. Independently lab tested with tracked Royal Mail & DPD Next Day delivery and automatic 10–30% bulk tier discounts.',
  },
  sarms: {
    title: 'Buy SARMs Capsules UK — Lab-Tested Pharmaqo Labs',
    description:
      'Shop Pharmaqo Labs SARMs capsules online in the UK (including YK-11, MK-677 and more). Public third-party lab verification, tracked UK & EU shipping, and up to 30% bulk savings.',
  },
  testosterone: {
    title: 'Pharmaqo Testosterone UK — Lab-Tested Formulations',
    description:
      'Order authentic Pharmaqo Labs Testosterone formulations online in the UK with independent batch certificates, tracked UK & EU courier dispatch, and automatic bulk savings.',
  },
}
