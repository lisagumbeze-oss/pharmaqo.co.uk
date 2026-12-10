import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { brand } from '@/lib/brand'
import { getBlogPostBySlug, getRelatedBlogPosts } from '@/lib/blog'
import {
  ORG_ID,
  WEBSITE_ID,
  buildAbsoluteUrl,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildPageMetadata,
} from '@/lib/seo'
import JsonLd from '@/components/json-ld'

export const dynamic = 'force-dynamic'

interface BlogPostPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params
  const post = getBlogPostBySlug(slug)
  if (!post) return {}
  return buildPageMetadata({
    title: post.title,
    description: post.metaDescription,
    path: `/blog/${post.slug}`,
    image: post.images?.featured?.src,
    imageAlt: post.images?.featured?.alt || post.title,
    type: 'article',
  })
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params
  const post = getBlogPostBySlug(slug)
  if (!post) notFound()

  const relatedPosts = getRelatedBlogPosts(post.slug, 3)
  const postUrl = buildAbsoluteUrl(`/blog/${post.slug}`)

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Blog & Guides', path: '/blog' },
    { name: post.title, path: `/blog/${post.slug}` },
  ])

  const blogPostingSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${postUrl}#article`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': postUrl },
    headline: post.title,
    description: post.metaDescription,
    image: buildAbsoluteUrl(post.images.featured.src),
    datePublished: post.datePublished,
    dateModified: post.dateModified,
    inLanguage: 'en-GB',
    wordCount: post.wordCount,
    author: {
      '@type': 'Organization',
      name: post.author.name,
      url: buildAbsoluteUrl(post.author.url),
    },
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
  }

  const mergedFaqSchema = buildFaqSchema([
    { question: post.quickAnswer.question, answer: post.quickAnswer.answer },
    ...post.faq,
  ])

  return (
    <article className="w-full bg-[#F6F5F1] py-10 sm:py-14">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={blogPostingSchema} />
      <JsonLd data={mergedFaqSchema} />

      <div className="max-w-[920px] mx-auto px-6 sm:px-8 flex flex-col gap-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs text-[#5B6470]"
        >
          <Link href="/" className="hover:text-accent">
            Home
          </Link>
          <span>/</span>
          <Link href="/blog" className="hover:text-accent">
            Blog &amp; Guides
          </Link>
          <span>/</span>
          <span className="text-[#0E1116] font-medium line-clamp-1">{post.title}</span>
        </nav>

        <header className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#5B6470]">
            <span className="rounded-full bg-[#F5EAF8] text-[#5D0261] px-3 py-0.5 uppercase tracking-wider font-bold">
              {post.category}
            </span>
            <span>Published {post.datePublished}</span>
            <span>·</span>
            <span>Updated {post.dateModified}</span>
            <span>·</span>
            <span>{post.readingTimeMinutes} min read</span>
          </div>

          <h1 className="font-display font-bold text-3xl sm:text-5xl uppercase tracking-[0.02em] text-[#0E1116] leading-tight">
            {post.title}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B6470] border-y border-[#E3E1DA] py-3">
            <div>
              By{' '}
              <Link href={post.author.url} className="font-bold text-[#0E1116] hover:text-accent">
                {post.author.name}
              </Link>{' '}
              · {post.author.role}
            </div>
            <div className="flex items-center gap-3">
              <Link href="/about" className="underline hover:text-accent">
                Editorial Standards
              </Link>
              {post.aiAssistedDisclosure && <span>AI-assisted, fact-verified against catalog</span>}
            </div>
          </div>
        </header>

        {/* Quick Answer Block */}
        <section
          aria-labelledby="blog-quick-answer"
          data-quick-answer="1"
          className="rounded-xl border border-[#E3E1DA] border-l-4 border-l-[#5D0261] bg-[#F5EAF8]/45 px-5 py-4 sm:px-6 sm:py-5"
        >
          <h2
            id="blog-quick-answer"
            className="font-display text-base sm:text-lg font-bold normal-case text-[#0E1116]"
          >
            <span className="uppercase tracking-[0.08em] text-[#5D0261] mr-1.5">Quick answer:</span>
            {post.quickAnswer.question}
          </h2>
          <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#2B3440]">
            {post.quickAnswer.answer}
          </p>
        </section>

        {/* Featured Image (LCP, fetchPriority high) */}
        <div className="rounded-2xl overflow-hidden border border-[#E3E1DA] bg-[#0E1116]">
          <img
            src={post.images.featured.src}
            alt={post.images.featured.alt}
            width={post.images.featured.width}
            height={post.images.featured.height}
            fetchPriority="high"
            className="w-full h-auto object-cover"
          />
        </div>

        {/* Table of Contents */}
        <nav
          aria-label="Table of contents"
          className="rounded-xl border border-[#E3E1DA] bg-white p-5 shadow-sm"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-[#0E1116] block mb-2.5">
            In This Guide
          </span>
          <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-[#3D4650]">
            {post.sections.map((sec, idx) => (
              <li key={idx}>
                <a href={`#section-${idx + 1}`} className="hover:text-accent hover:underline">
                  {sec.heading}
                </a>
              </li>
            ))}
            <li>
              <a href="#post-faq" className="hover:text-accent hover:underline">
                Frequently Asked Questions
              </a>
            </li>
          </ol>
        </nav>

        {/* Main Body Sections */}
        <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 sm:p-10 shadow-sm flex flex-col gap-8">
          {post.sections.map((sec, idx) => (
            <section
              key={idx}
              id={`section-${idx + 1}`}
              className="scroll-mt-24 flex flex-col gap-4"
            >
              <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase text-[#0E1116]">
                {sec.heading}
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#3D4650]">{sec.body}</p>

              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-2 text-sm text-[#3D4650]">
                  {sec.bullets.map((b, bIdx) => (
                    <li key={bIdx}>{b}</li>
                  ))}
                </ul>
              )}

              {sec.table && (
                <div className="overflow-x-auto rounded-xl border border-[#E3E1DA]">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#F6F5F1] border-b border-[#E3E1DA] text-[#0E1116] font-bold uppercase">
                      <tr>
                        {sec.table.headers.map((h, hIdx) => (
                          <th key={hIdx} scope="col" className="px-4 py-3">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3E1DA]">
                      {sec.table.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-4 py-2.5 text-[#3D4650]">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {idx === 1 && post.images.inPost && (
                <figure className="rounded-xl overflow-hidden border border-[#E3E1DA] bg-[#F6F5F1] p-4 flex flex-col items-center gap-2">
                  <img
                    src={post.images.inPost.src}
                    alt={post.images.inPost.alt}
                    width={post.images.inPost.width}
                    height={post.images.inPost.height}
                    loading="lazy"
                    className="max-h-[340px] w-auto object-contain rounded-lg"
                  />
                  <figcaption className="text-xs text-[#5B6470]">
                    {post.images.inPost.alt}
                  </figcaption>
                </figure>
              )}
            </section>
          ))}

          {/* Target Page CTA */}
          <div className="rounded-xl bg-[#0E1116] text-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-accent-on-dark">
                Direct Storefront Access
              </span>
              <p className="font-display font-bold text-xl uppercase mt-0.5">
                Explore {post.keyword} on {brand.domain}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href={post.targetPage}
                className="inline-flex items-center min-h-[44px] px-5 rounded-md bg-accent text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-bright"
              >
                View {post.keyword} →
              </Link>
              <Link
                href="/wholesale"
                className="inline-flex items-center min-h-[44px] px-5 rounded-md border border-white/30 text-white font-display text-xs font-bold uppercase tracking-wider hover:border-accent-on-dark"
              >
                Bulk Order Builder
              </Link>
            </div>
          </div>

          {/* Internal Links + Verified Sources */}
          <div className="grid gap-5 md:grid-cols-2 pt-4 border-t border-[#E3E1DA]">
            <div>
              <h3 className="font-display text-sm font-bold uppercase text-[#0E1116] mb-2">
                Related Storefront Links
              </h3>
              <ul className="space-y-1.5 text-xs">
                {post.internalLinks.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      data-autolink="1"
                      className="font-semibold text-[#5D0261] underline underline-offset-2 hover:text-[#0E1116]"
                    >
                      {l.anchor}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold uppercase text-[#0E1116] mb-2">
                Verified Sources
              </h3>
              <ul className="space-y-1.5 text-xs">
                {post.outboundSources.map((src) => (
                  <li key={src.href}>
                    <a
                      href={src.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#0E1116] underline underline-offset-2 hover:text-accent"
                    >
                      {src.anchor}
                    </a>{' '}
                    <span className="text-[#5B6470]">({src.domain})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Post FAQ */}
        <section
          id="post-faq"
          className="bg-white border border-[#E3E1DA] rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-4"
        >
          <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-[#E3E1DA]">
            {post.faq.map((item, idx) => (
              <div key={idx} className="py-4">
                <h3 className="font-semibold text-sm sm:text-base text-[#0E1116]">
                  {item.question}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[#3D4650] leading-relaxed">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Related / Reciprocal Posts */}
        {relatedPosts.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              More UK Guides
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {relatedPosts.map((rel) => (
                <Link
                  key={rel.slug}
                  href={`/blog/${rel.slug}`}
                  className="rounded-xl border border-[#E3E1DA] bg-white p-4 hover:border-accent transition-colors flex flex-col gap-1.5"
                >
                  <span className="text-[11px] font-bold uppercase text-accent">
                    {rel.category}
                  </span>
                  <span className="font-display font-bold text-base uppercase text-[#0E1116] leading-snug">
                    {rel.title}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  )
}
