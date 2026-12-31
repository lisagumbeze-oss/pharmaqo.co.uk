import type { MetadataRoute } from 'next'
import { brand } from '@/lib/brand'

const DISALLOWED_PATHS = [
  '/api/',
  '/admin/',
  '/checkout',
  '/cart',
  '/styleguide',
  '/contact/whatsapp',
  '/contact/telegram',
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: DISALLOWED_PATHS,
      },
      // Search & AI retrieval crawlers powering live citations
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'Perplexity-User',
          'Claude-SearchBot',
          'Claude-User',
        ],
        allow: ['/'],
        disallow: DISALLOWED_PATHS,
      },
    ],
    sitemap: `${brand.url}/sitemap.xml`,
    host: brand.url,
  }
}
