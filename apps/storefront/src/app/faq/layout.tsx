import type { ReactNode } from 'react'
import { brand } from '@/lib/brand'
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildPageMetadata,
  buildWebPageSchema,
} from '@/lib/seo'
import JsonLd from '@/components/json-ld'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'
import { getPageQuickAnswer } from '@/lib/quick-answer'

const FAQ_TITLE = 'Frequently Asked Questions — Shipping, Lab Reports & Payment'
const FAQ_DESC =
  'Answers to common questions about Pharmaqo batch lab verification, UK & EU tracked shipping rates, Bank Transfer & Cryptocurrency (5% off) payments, and 30-day returns.'

export const metadata = buildPageMetadata({
  title: FAQ_TITLE,
  description: FAQ_DESC,
  path: '/faq',
})

const faqSchema = buildFaqSchema([
  {
    question: 'How do I check the lab report for my tub?',
    answer:
      'Every tub has a 6-character batch code printed beside the expiry date (e.g. PQ-2401). Enter this code on our Batch Results page or directly on the product page to view the third-party Certificate of Analysis.',
  },
  {
    question: 'What are your UK, EU and worldwide shipping rates and times?',
    answer:
      'UK orders placed before 2 pm are dispatched the same working day via Royal Mail Tracked 48 (£15.00, 2–3 business days) or DPD Next Day Priority (£30.00). European orders ship via DPD Europe Tracked Road (£25.00, 4–6 business days) or DPD Europe Air Express (£45.00, 2–3 business days). Worldwide shipments outside Europe ship via International Tracked Courier (£35.00) or DHL Express Worldwide (£60.00).',
  },
  {
    question: 'What payment methods and bulk discounts do you offer?',
    answer:
      'We accept Bank Transfer and Cryptocurrency (BTC, USDT, USDC — with an automatic 5% checkout discount). Orders of 10+ units also qualify automatically for wholesale tier savings: 5% off at 10+ units, 10% off at 50+ units, and 15% off at 100+ units.',
  },
  {
    question: 'What is your 30-day guarantee?',
    answer: `We offer a no-questions-asked 30-day return policy for unopened items in their original sealed packaging. Contact ${brand.support.email} to generate a prepaid return label.`,
  },
  {
    question: 'Why do stimulant pre-workouts require age confirmation?',
    answer:
      'In accordance with UK voluntary standards and European Food Safety Authority (EFSA) guidance regarding high-potency caffeine formulas, we require purchasers to verify they are 21 years of age or older before adding stimulant formulas to their basket.',
  },
  {
    question: 'Are your products suitable for dietary restrictions?',
    answer:
      'All dietary flags (Vegan, Gluten-free, Stimulant-free) are verified by raw-material certificates and clearly displayed on each product card and nutrition facts label.',
  },
])

export default function FaqLayout({ children }: { children: ReactNode }) {
  const faqQuickAnswer = getPageQuickAnswer('/faq')
  const mergedMainEntity = [
    ...(faqQuickAnswer && faqQuickAnswer.question && faqQuickAnswer.answer
      ? [
          {
            '@type': 'Question',
            name: faqQuickAnswer.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faqQuickAnswer.answer,
            },
          },
        ]
      : []),
    ...((faqSchema.mainEntity as unknown[]) || []),
  ]

  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: 'FAQ', path: '/faq' },
        ])}
      />
      <JsonLd
        data={{
          ...buildWebPageSchema({
            type: 'FAQPage',
            name: FAQ_TITLE,
            description: FAQ_DESC,
            path: '/faq',
          }),
          mainEntity: mergedMainEntity,
        }}
      />
      <QuickAnswer path="/faq" includeSchema={false} />
      {children}
      <InternalLinkHub path="/faq" />
    </>
  )
}
