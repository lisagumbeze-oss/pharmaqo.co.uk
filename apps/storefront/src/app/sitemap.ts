import type { MetadataRoute } from 'next'
import { brand } from '@/lib/brand'
import { categories, products } from '@/lib/data'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${brand.url}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${brand.url}/wholesale`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${brand.url}/lab-test`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${brand.url}/shop`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    {
      url: `${brand.url}/calculators`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${brand.url}/batch-results`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    { url: `${brand.url}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${brand.url}/shipping`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${brand.url}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${brand.url}/faq`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ]

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${brand.url}/category/${cat.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${brand.url}/product/${product.handle}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.7,
  }))

  return [...staticRoutes, ...categoryRoutes, ...productRoutes]
}
