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
