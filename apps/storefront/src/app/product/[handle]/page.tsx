import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { products, getProductByHandle, getProductsByCategory } from '@/lib/data'
import { brand } from '@/lib/brand'
import { ORG_ID, PRODUCT_SEO_OVERRIDES, buildBreadcrumbSchema, buildPageMetadata } from '@/lib/seo'
import { getProductTiers, getStorefrontWholesaleConfig } from '@/lib/wholesale'
import ProductView from '@/components/product-view'
import QuickAnswer from '@/components/quick-answer'
import QuestionBlock from '@/components/question-block'
import FaqSection from '@/components/faq-section'
import InternalLinkHub from '@/components/internal-link-hub'
import JsonLd from '@/components/json-ld'

interface ProductPageProps {
  params: Promise<{ handle: string }>
}

export async function generateStaticParams() {
  return products.map((p) => ({ handle: p.handle })).concat(products.map((p) => ({ handle: p.id })))
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { handle } = await params
  const product = getProductByHandle(handle) || products.find((p) => p.id === handle)
  if (!product) return {}
  const seoOverride = PRODUCT_SEO_OVERRIDES[product.handle]
  return buildPageMetadata({
    title: seoOverride?.title || `${product.name} — Retail & Wholesale Bulk`,
    description:
      seoOverride?.description ||
      `${product.description} Order single units or save up to 15% with wholesale bulk tier pricing.`,
    path: `/product/${product.handle}`,
    image: product.image || undefined,
    imageAlt: product.name,
  })
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { handle } = await params
  const product = getProductByHandle(handle) || products.find((p) => p.id === handle)
  if (!product) notFound()

  const related = getProductsByCategory(product.categorySlug).filter((p) => p.id !== product.id)
  const config = getStorefrontWholesaleConfig()
  const tiers = getProductTiers(product, config)
  const lowPriceMinor = tiers.reduce((min, t) => Math.min(min, t.unitPriceMinor), product.price)
  const highPriceMinor = product.price
  const productUrl = `${brand.url}/product/${product.handle}`

  const productSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${productUrl}#product`,
    name: product.name,
    description: product.description,
    sku: product.handle,
    category: product.category,
    image: product.images && product.images.length > 0 ? product.images : undefined,
    brand: {
      '@type': 'Brand',
      name: `${brand.name} Labs`,
    },
    offers:
      tiers.length > 1
        ? {
            '@type': 'AggregateOffer',
            url: productUrl,
            priceCurrency: config.currency,
            lowPrice: (lowPriceMinor / 100).toFixed(2),
            highPrice: (highPriceMinor / 100).toFixed(2),
            offerCount: tiers.length,
            availability:
              product.stock === 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
            seller: { '@id': ORG_ID },
            offers: tiers.map((tier) => ({
              '@type': 'Offer',
              name: `${tier.label} (${tier.maxQty === null ? `${tier.minQty}+` : `${tier.minQty}-${tier.maxQty}`} units)`,
              price: (tier.unitPriceMinor / 100).toFixed(2),
              priceCurrency: config.currency,
              url: productUrl,
              itemCondition: 'https://schema.org/NewCondition',
              availability:
                product.stock === 0
                  ? 'https://schema.org/OutOfStock'
                  : 'https://schema.org/InStock',
              seller: { '@id': ORG_ID },
              hasMerchantReturnPolicy: {
                '@type': 'MerchantReturnPolicy',
                applicableCountry: ['GB', 'EU'],
                returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
                merchantReturnDays: 30,
              },
              eligibleQuantity: {
                '@type': 'QuantitativeValue',
                minValue: tier.minQty,
                ...(tier.maxQty !== null ? { maxValue: tier.maxQty } : {}),
              },
            })),
          }
        : {
            '@type': 'Offer',
            url: productUrl,
            priceCurrency: config.currency,
            price: (product.price / 100).toFixed(2),
            itemCondition: 'https://schema.org/NewCondition',
            availability:
              product.stock === 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
            seller: { '@id': ORG_ID },
            hasMerchantReturnPolicy: {
              '@type': 'MerchantReturnPolicy',
              applicableCountry: ['GB', 'EU'],
              returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
              merchantReturnDays: 30,
            },
          },
  }

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
    { name: product.category, path: `/category/${product.categorySlug}` },
    { name: product.name, path: `/product/${product.handle}` },
  ])

  return (
    <>
      <JsonLd data={productSchema} />
      <JsonLd data={breadcrumbSchema} />
      <ProductView product={product} related={related} />
      <QuickAnswer path={`/product/${product.handle}`} includeSchema={false} />
      <QuestionBlock path={`/product/${product.handle}`} />
      <FaqSection path={`/product/${product.handle}`} />
      <InternalLinkHub path={`/product/${product.handle}`} />
    </>
  )
}
