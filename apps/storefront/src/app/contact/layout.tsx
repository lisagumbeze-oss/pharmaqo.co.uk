import type { ReactNode } from 'react'
import { buildBreadcrumbSchema, buildPageMetadata, buildWebPageSchema } from '@/lib/seo'
import JsonLd from '@/components/json-ld'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'

const CONTACT_TITLE = 'Contact UK Support — Order, Batch & Wholesale Help'
const CONTACT_DESC =
  'Contact the Pharmaqo UK support team for order queries, Certificate of Analysis batch verification, or wholesale trade inquiries. Responses within 24 business hours.'

export const metadata = buildPageMetadata({
  title: CONTACT_TITLE,
  description: CONTACT_DESC,
  path: '/contact',
})

export default function ContactLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Contact', path: '/contact' },
        ])}
      />
      <JsonLd
        data={buildWebPageSchema({
          type: 'ContactPage',
          name: CONTACT_TITLE,
          description: CONTACT_DESC,
          path: '/contact',
        })}
      />
      <QuickAnswer path="/contact" includeSchema={false} />
      {children}
      <InternalLinkHub path="/contact" />
    </>
  )
}
