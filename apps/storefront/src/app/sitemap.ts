import type { MetadataRoute } from 'next'
import { brand } from '@/lib/brand'
import { categories, products } from '@/lib/data'
import { getAllBlogPosts } from '@/lib/blog'
import { LAST_UPDATED_ISO } from '@/lib/seo'

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date(LAST_UPDATED_ISO)

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${brand.url}/`, lastModified, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${brand.url}/shop`, lastModified, changeFrequency: 'daily', priority: 0.9 },
    { url: `${brand.url}/deals`, lastModified, changeFrequency: 'daily', priority: 0.9 },
    { url: `${brand.url}/wholesale`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${brand.url}/blog`, lastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${brand.url}/lab-test`, lastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${brand.url}/batch-results`, lastModified, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${brand.url}/calculators`, lastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${brand.url}/about`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${brand.url}/shipping`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    {
      url: `${brand.url}/how-to-pay-with-crypto`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    { url: `${brand.url}/faq`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${brand.url}/contact`, lastModified, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${brand.url}/privacy`, lastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${brand.url}/terms`, lastModified, changeFrequency: 'yearly', priority: 0.3 },
  ]

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${brand.url}/category/${cat.slug}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${brand.url}/product/${product.handle}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.7,
  }))

  const blogRoutes: MetadataRoute.Sitemap = getAllBlogPosts().map((post) => ({
    url: `${brand.url}/blog/${post.slug}`,
    lastModified: new Date(post.dateModified || post.datePublished || LAST_UPDATED_ISO),
    changeFrequency: 'monthly',
    priority: 0.7,
  }))

  return [...staticRoutes, ...blogRoutes, ...categoryRoutes, ...productRoutes]
}
