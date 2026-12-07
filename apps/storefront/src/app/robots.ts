import type { MetadataRoute } from 'next'
import { brand } from '@/lib/brand'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/wholesale', '/shop', '/category/', '/product/'],
        disallow: ['/api/', '/admin/', '/checkout', '/cart'],
      },
    ],
    sitemap: `${brand.url}/sitemap.xml`,
  }
}
