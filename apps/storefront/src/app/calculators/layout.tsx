import type { ReactNode } from 'react'
import { buildBreadcrumbSchema, buildPageMetadata, buildWebPageSchema } from '@/lib/seo'
import JsonLd from '@/components/json-ld'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'

const CALC_TITLE = 'Macro, Calorie & Supplement Serving Calculators'
const CALC_DESC =
  'Calculate your daily calorie, protein, carbohydrate, and fat targets plus serving duration and cost-per-day estimates using our free UK fitness calculators.'

export const metadata = buildPageMetadata({
  title: CALC_TITLE,
  description: CALC_DESC,
  path: '/calculators',
})

export default function CalculatorsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'Calculators', path: '/calculators' },
        ])}
      />
      <JsonLd
        data={buildWebPageSchema({
          type: 'WebPage',
          name: CALC_TITLE,
          description: CALC_DESC,
          path: '/calculators',
        })}
      />
      <QuickAnswer path="/calculators" includeSchema />
      {children}
      <InternalLinkHub path="/calculators" />
    </>
  )
}
