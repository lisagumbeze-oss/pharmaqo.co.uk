import type { Metadata } from 'next'
import Link from 'next/link'
import { getAllBlogPosts } from '@/lib/blog'
import { buildBreadcrumbSchema, buildCollectionSchema, buildPageMetadata } from '@/lib/seo'
import JsonLd from '@/components/json-ld'

export const dynamic = 'force-dynamic'

const BLOG_TITLE = 'Pharmaqo UK Guides & Lab Verification Journal'
const BLOG_DESC =
  'Factual UK & EU guides covering Pharmaqo Labs catalog specifications, ISO 17025 lab test verification, wholesale bulk pricing tiers, and tracked courier shipping.'

export const metadata: Metadata = buildPageMetadata({
  title: BLOG_TITLE,
  description: BLOG_DESC,
  path: '/blog',
})

const PAGE_SIZE = 9

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const params = await searchParams
  const allPosts = getAllBlogPosts()
  const totalPages = Math.max(1, Math.ceil(allPosts.length / PAGE_SIZE))
  const currentPage = Math.min(
    totalPages,
    Math.max(1, Number.parseInt(params.page || '1', 10) || 1),
  )
  const visiblePosts = allPosts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Blog & Guides', path: '/blog' },
  ])
  const collectionSchema = buildCollectionSchema({
    name: BLOG_TITLE,
    description: BLOG_DESC,
    path: '/blog',
    items: allPosts.map((p) => ({
      name: p.title,
      path: `/blog/${p.slug}`,
      image: p.images?.featured?.src,
    })),
  })

  return (
    <div className="w-full bg-[#F6F5F1] min-h-screen py-12 sm:py-16">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={collectionSchema} />

      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 flex flex-col gap-8">
        <nav className="flex items-center gap-2 text-xs text-[#5B6470]">
          <Link href="/" className="hover:text-accent">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#0E1116] font-medium">Blog &amp; Guides</span>
        </nav>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-accent">
              UK Quality &amp; Catalog Journal
            </span>
            <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase tracking-[0.02em] text-[#0E1116] mt-1">
              Pharmaqo UK Guides &amp; Lab Verification
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#3D4650] leading-relaxed">
              Verified guides on independent UKAS ISO 17025 lab test reports, retail vs wholesale
              bulk pricing tiers, and tracked UK, Ireland &amp; EU shipping.
            </p>
          </div>
          <a
            href="/blog/rss.xml"
            className="inline-flex items-center min-h-[40px] px-4 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold uppercase tracking-wider text-[#0E1116] hover:border-accent"
          >
            RSS Feed
          </a>
        </div>

        {visiblePosts.length === 0 ? (
          <div className="rounded-2xl border border-[#E3E1DA] bg-white p-10 text-center flex flex-col items-center gap-4 shadow-sm">
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              Scheduled Guides Publishing Soon
            </h2>
            <p className="text-sm text-[#5B6470] max-w-md">
              Our editorial calendar publishes 3 verified guides per week covering batch lab
              verification, bulk tier pricing, and UK/EU shipping. Browse our catalog or lab reports
              below in the meantime.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/shop"
                className="inline-flex items-center min-h-[44px] px-6 rounded-md bg-[#0E1116] text-white font-display text-xs font-bold uppercase tracking-wider"
              >
                Shop All Products
              </Link>
              <Link
                href="/lab-test"
                className="inline-flex items-center min-h-[44px] px-6 rounded-md border border-[#0E1116] text-[#0E1116] font-display text-xs font-bold uppercase tracking-wider"
              >
                Lab Test Results
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePosts.map((post) => (
              <article
                key={post.slug}
                className="bg-white border border-[#E3E1DA] rounded-2xl overflow-hidden shadow-sm flex flex-col hover:border-accent transition-colors"
              >
                <Link
                  href={`/blog/${post.slug}`}
                  className="block bg-[#0E1116] aspect-[1200/630] overflow-hidden"
                >
                  <img
                    src={post.images.featured.src}
                    alt={post.images.featured.alt}
                    width={post.images.featured.width}
                    height={post.images.featured.height}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </Link>
                <div className="p-6 flex flex-col gap-3 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#5B6470]">
                    <span className="uppercase tracking-wider text-accent">{post.category}</span>
                    <span>
                      {post.datePublished} · {post.readingTimeMinutes} min read
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-xl uppercase text-[#0E1116] leading-snug">
                    <Link
                      href={`/blog/${post.slug}`}
                      className="hover:text-accent transition-colors"
                    >
                      {post.title}
                    </Link>
                  </h2>
                  <p className="text-xs sm:text-sm text-[#3D4650] leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                  <div className="mt-auto pt-3 border-t border-[#E3E1DA] flex items-center justify-between text-xs font-bold">
                    <Link href={`/blog/${post.slug}`} className="text-[#5D0261] hover:underline">
                      Read Guide →
                    </Link>
                    <Link href={post.targetPage} className="text-[#5B6470] hover:text-[#0E1116]">
                      Related Page
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav aria-label="Blog pagination" className="flex justify-center gap-2 pt-4">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <Link
                key={n}
                href={n === 1 ? '/blog' : `/blog?page=${n}`}
                className={`inline-flex items-center justify-center min-w-[40px] h-10 px-3 rounded-md text-xs font-bold border ${
                  n === currentPage
                    ? 'bg-[#0E1116] text-white border-[#0E1116]'
                    : 'bg-white text-[#0E1116] border-[#CFCDC5] hover:border-accent'
                }`}
              >
                {n}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  )
}
