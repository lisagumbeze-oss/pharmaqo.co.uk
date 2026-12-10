import rawLinkPlan from '../../seo/link-plan.json'

export interface InternalLinkItem {
  href: string
  anchor: string
  anchorType: 'primary' | 'variant' | 'product_name'
  keyword: string
}

export interface OutboundLinkItem {
  href: string
  anchor: string
  domain: string
  sourceId: string
}

export interface PageLinkPlan {
  path: string
  contextualLinks: InternalLinkItem[]
  relatedLinks: InternalLinkItem[]
  outboundLinks: OutboundLinkItem[]
}

interface LinkPlanFile {
  version: number
  mode: string
  inputHash: string
  pages: Record<string, PageLinkPlan>
}

const linkPlan = rawLinkPlan as unknown as LinkPlanFile

export function getPageLinkPlan(pagePath: string): PageLinkPlan | null {
  const normalized = pagePath === '/' ? '/' : pagePath.replace(/\/+$/, '')
  return linkPlan.pages[normalized] ?? null
}
