import * as fs from 'node:fs'
import * as path from 'node:path'
import bundledPostsJson from '../../content/blog/_manifest.json'

export interface BlogSectionTable {
  headers: string[]
  rows: string[][]
}

export interface BlogSection {
  heading: string
  body: string
  bullets?: string[]
  table?: BlogSectionTable | null
}

export interface BlogFaqItem {
  question: string
  answer: string
}

export interface BlogImageAsset {
  src: string
  width: number
  height: number
  alt: string
}

export interface BlogPostRecord {
  slug: string
  topicId: string
  title: string
  metaDescription: string
  excerpt: string
  keyword: string
  secondaryKeywords: string[]
  intent: string
  contentType: string
  targetPage: string
  category: string
  tags: string[]
  author: {
    name: string
    role: string
    bio: string
    url: string
  }
  aiAssistedDisclosure?: boolean
  datePublished: string
  dateModified: string
  wordCount: number
  readingTimeMinutes: number
  images: {
    featured: BlogImageAsset
    inPost?: BlogImageAsset
  }
  quickAnswer: {
    question: string
    answer: string
  }
  sections: BlogSection[]
  faq: BlogFaqItem[]
  internalLinks: { href: string; anchor: string }[]
  outboundSources: { href: string; anchor: string; domain: string }[]
  reciprocalLinks?: { href: string; anchor: string }[]
}

function resolveStorefrontDir(): string {
  const subdir = path.join(process.cwd(), 'apps', 'storefront')
  return fs.existsSync(subdir) ? subdir : process.cwd()
}

export function getBlogContentDir(): string {
  return path.join(resolveStorefrontDir(), 'content', 'blog')
}

const BUNDLED_POSTS: BlogPostRecord[] = Array.isArray(bundledPostsJson)
  ? (bundledPostsJson as unknown as BlogPostRecord[])
  : []

export function getAllBlogPosts(): BlogPostRecord[] {
  const bySlug = new Map<string, BlogPostRecord>()
  for (const post of BUNDLED_POSTS) {
    if (post?.slug) bySlug.set(post.slug, post)
  }

  const dir = getBlogContentDir()
  if (fs.existsSync(dir)) {
    try {
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith('.json') || f.startsWith('_')) continue
        const parsed = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as BlogPostRecord
        if (parsed?.slug) bySlug.set(parsed.slug, parsed)
      }
    } catch {
      // Fall back to statically bundled posts on serverless runtimes
    }
  }

  return Array.from(bySlug.values()).sort((a, b) =>
    (b.datePublished || '').localeCompare(a.datePublished || ''),
  )
}

export function getBlogPostBySlug(slug: string): BlogPostRecord | null {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '')
  const filePath = path.join(getBlogContentDir(), `${safeSlug}.json`)
  if (fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BlogPostRecord
    } catch {
      // Fall through to bundled manifest
    }
  }
  return BUNDLED_POSTS.find((p) => p.slug === safeSlug) || null
}

export function getRelatedBlogPosts(currentSlug: string, limit = 3): BlogPostRecord[] {
  return getAllBlogPosts()
    .filter((p) => p.slug !== currentSlug)
    .slice(0, limit)
}
