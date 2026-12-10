import { brand } from '@/lib/brand'
import { getAllBlogPosts } from '@/lib/blog'

export const dynamic = 'force-dynamic'

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export async function GET() {
  const posts = getAllBlogPosts()
  const itemsXml = posts
    .map(
      (post) => `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(`${brand.url}/blog/${post.slug}`)}</link>
      <guid isPermaLink="true">${escapeXml(`${brand.url}/blog/${post.slug}`)}</guid>
      <pubDate>${new Date(post.datePublished).toUTCString()}</pubDate>
      <description>${escapeXml(post.metaDescription)}</description>
      <category>${escapeXml(post.category)}</category>
    </item>`,
    )
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(`${brand.name} UK Guides & Lab Verification Journal`)}</title>
    <link>${escapeXml(`${brand.url}/blog`)}</link>
    <description>${escapeXml('Verified UK guides covering Pharmaqo Labs catalog specifications, ISO 17025 lab test reports, wholesale bulk pricing, and tracked shipping.')}</description>
    <language>en-GB</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>
`

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  })
}
