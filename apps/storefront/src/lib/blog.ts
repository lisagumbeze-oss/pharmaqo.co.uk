import * as fs from 'node:fs'
import * as path from 'node:path'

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

export function getAllBlogPosts(): BlogPostRecord[] {
  const dir = getBlogContentDir()
  if (!fs.existsSync(dir)) return []
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as BlogPostRecord)
      .sort((a, b) => (b.datePublished || '').localeCompare(a.datePublished || ''))
  } catch {
    return []
  }
}

export function getBlogPostBySlug(slug: string): BlogPostRecord | null {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '')
  const filePath = path.join(getBlogContentDir(), `${safeSlug}.json`)
  if (!fs.existsSync(filePath)) return null
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BlogPostRecord
  } catch {
    return null
  }
}

export function getRelatedBlogPosts(currentSlug: string, limit = 3): BlogPostRecord[] {
  return getAllBlogPosts()
    .filter((p) => p.slug !== currentSlug)
    .slice(0, limit)
}
