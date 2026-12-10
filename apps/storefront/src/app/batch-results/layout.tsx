import type { ReactNode } from 'react'
import { buildBreadcrumbSchema, buildPageMetadata, buildWebPageSchema } from '@/lib/seo'
import JsonLd from '@/components/json-ld'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'

const BATCH_TITLE = 'Independent Batch Reports & Certificate of Analysis Lookup'
const BATCH_DESC =
  'Verify your Pharmaqo batch code to inspect third-party ISO 17025 laboratory test results for purity, potency, heavy metals, and microbial safety.'

export const metadata = buildPageMetadata({
  title: BATCH_TITLE,
  description: BATCH_DESC,
  path: '/batch-results',
})

export default function BatchResultsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Batch Results', path: '/batch-results' },
        ])}
      />
      <JsonLd
        data={buildWebPageSchema({
          type: 'WebPage',
          name: BATCH_TITLE,
          description: BATCH_DESC,
          path: '/batch-results',
        })}
      />
      <QuickAnswer path="/batch-results" includeSchema />
      {children}
      <InternalLinkHub path="/batch-results" />
    </>
  )
}
