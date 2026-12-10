import rawManifest from '../../seo/quick-answer-manifest.json'

export interface QuickAnswerLink {
  href: string
  anchor: string
}

export interface QuickAnswerEntry {
  url: string
  templateType: string
  status: 'done' | 'excluded'
  exclusionReason: string | null
  id: string | null
  question: string | null
  answer: string | null
  link: QuickAnswerLink | null
  wordCount: number
  source: string
  schemaOk: boolean
  lastGenerated: string
}

interface QuickAnswerManifestFile {
  version: number
  inputHash: string
  updatedAt: string
  pages: Record<string, QuickAnswerEntry>
}

const manifest = rawManifest as unknown as QuickAnswerManifestFile

export function getPageQuickAnswer(pagePath: string): QuickAnswerEntry | null {
  const normalized = pagePath === '/' ? '/' : pagePath.replace(/\/+$/, '')
  const entry = manifest.pages[normalized]
  if (!entry || entry.status !== 'done' || !entry.question || !entry.answer) {
    return null
  }
  return entry
}
