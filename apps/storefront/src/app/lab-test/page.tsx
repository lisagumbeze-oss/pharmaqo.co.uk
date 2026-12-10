import type { Metadata } from 'next'
import Link from 'next/link'
import { brand } from '@/lib/brand'
import {
  LAST_UPDATED_ISO,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildPageMetadata,
  buildWebPageSchema,
} from '@/lib/seo'
import LabTestGallery from '@/components/lab-test-gallery'
import QuickAnswer from '@/components/quick-answer'
import InternalLinkHub from '@/components/internal-link-hub'
import JsonLd from '@/components/json-ld'
import { getPageQuickAnswer } from '@/lib/quick-answer'

const LAB_TITLE = 'Pharmaqo Labs Test Results — Quality Review & Lab Verification'
const LAB_DESC =
  'Verify Pharmaqo Labs authenticity and quality with published third-party lab test results covering purity, potency, stability, and microbial safety across UK-stocked batches.'

export const metadata: Metadata = buildPageMetadata({
  title: LAB_TITLE,
  description: LAB_DESC,
  path: '/lab-test',
})

const labFaqEntries = [
  {
    question: 'Is Pharmaqo Labs legit and independently lab tested?',
    answer:
      'Yes. Pharmaqo Supplements Ltd (registered in England and Wales, 71-75 Shelton Street, London, WC2H 9JQ) publishes independent third-party laboratory test certificates on this page covering active compound potency, purity, stability, and microbial screening so buyers can verify batch quality before ordering.',
  },
  {
    question: 'How can I review Pharmaqo Labs quality before buying?',
    answer:
      'Inspect the published lab test certificates in the gallery above for individual injectables, orals, SARMs, and PCT products, or enter your 6-character tub batch code on our Batch Results page to review the Certificate of Analysis.',
  },
  {
    question: 'What do Pharmaqo Labs third-party laboratory tests measure?',
    answer:
      'Independent testing covers four protocols: chemical purity (absence of contaminants), active ingredient potency against label claim, stability over shelf life, and microbiological safety.',
  },
]

const testingProtocols = [
  {
    title: 'Purity Testing',
    description:
      'Ensuring that our products contain only the highest quality ingredients without any contaminants.',
  },
  {
    title: 'Potency Testing',
    description:
      'Firstly, verifying the strength and effectiveness of each product to deliver the promised results.',
  },
  {
    title: 'Stability Testing',
    description:
      'Confirming that our products remain effective and safe over time, under various conditions.',
  },
  {
    title: 'Microbial Testing',
    description:
      'Checking for the presence of harmful microorganisms to ensure the safety of our products.',
  },
]

const essentialPoints = [
  {
    title: 'Proper Dosage',
    description:
      'Always follow the recommended dosage to avoid potential side effects and maximize benefits. You can also consult dosage conversion references carefully.',
  },
  {
    title: 'Cycle Management',
    description:
      'Plan your steroid cycles carefully, including appropriate on-cycle and post-cycle therapy to support your body’s natural functions.',
  },
  {
    title: 'Consultation',
    description:
      'Before starting any steroid regimen, consult with a healthcare professional to ensure that it is suitable for your specific needs and health condition.',
  },
  {
    title: 'Monitoring',
    description:
      'Regularly monitor your health and progress in order to make any necessary adjustments to your regimen.',
  },
]

export default function LabTestPage() {
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Lab Test Results', path: '/lab-test' },
  ])
  const webPageSchema = buildWebPageSchema({
    type: 'WebPage',
    name: LAB_TITLE,
    description: LAB_DESC,
    path: '/lab-test',
  })
  const labQuickAnswer = getPageQuickAnswer('/lab-test')
  const faqSchema = buildFaqSchema([
    ...(labQuickAnswer && labQuickAnswer.question && labQuickAnswer.answer
      ? [{ question: labQuickAnswer.question, answer: labQuickAnswer.answer }]
      : []),
    ...labFaqEntries,
  ])

  return (
    <div className="w-full bg-[#F6F5F1] flex flex-col">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={webPageSchema} />
      <JsonLd data={faqSchema} />

      {/* ── Hero Header ──────────────────────────────── */}
      <section className="bg-[#0E1116] text-[#F6F5F1] border-b border-[#2B3440]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-12 sm:py-16">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-[#9CA3AF] mb-5"
          >
            <Link href="/" className="hover:text-accent transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#F6F5F1]">Lab Test</span>
          </nav>

          <span className="text-xs font-bold uppercase tracking-[0.16em] text-accent">
            Transparency &amp; Quality Control
          </span>
          <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl uppercase text-white mt-2">
            Pharmaqo Labs Test Results
          </h1>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#C9CDD2] max-w-3xl">
            At Pharmaqo Labs, we are committed to maintaining the highest standards of quality and
            safety in our steroid products. Consequently, our rigorous testing protocols ensure that
            every product meets strict industry standards, providing our customers with the
            confidence they need in their fitness and health journey.
          </p>
        </div>
      </section>

      <QuickAnswer path="/lab-test" includeSchema={false} />

      {/* ── Published Lab Test Certificates Gallery ──── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 flex flex-col gap-8">
        <LabTestGallery />
      </section>

      {/* ── Strict Testing Protocols ─────────────────── */}
      <section className="bg-white border-y border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-16 flex flex-col gap-6">
          <div className="max-w-3xl">
            <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase text-[#0E1116]">
              Strict Testing Protocols
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#3D4650]">
              We understand the importance of safety and efficacy when it comes to steroids.
              Consequently, every batch of our products undergoes comprehensive testing in our
              state-of-the-art laboratories. Specifically, our testing protocols include:
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2">
            {testingProtocols.map((protocol, idx) => (
              <div
                key={protocol.title}
                className="rounded-xl border border-[#E3E1DA] bg-paper/50 p-5 flex flex-col gap-2"
              >
                <span className="font-display font-bold text-2xl text-accent">0{idx + 1}</span>
                <h3 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                  {protocol.title}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[#5B6470]">
                  {protocol.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Essential Points for Steroids ────────────── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 py-14 sm:py-16 flex flex-col gap-6">
        <div className="max-w-3xl">
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase text-[#0E1116]">
            Essential Points for Steroids
          </h2>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#3D4650]">
            Using steroids safely and effectively requires understanding key principles. Here are
            some essential points to consider:
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-5">
          {essentialPoints.map((point) => (
            <div
              key={point.title}
              className="bg-white border border-[#E3E1DA] rounded-xl p-6 flex flex-col gap-2 shadow-sm"
            >
              <h3 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                {point.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#5B6470]">{point.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Quality, Customer Assurance & Stay Informed ─ */}
      <section className="bg-white border-t border-[#E3E1DA]">
        <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-14 sm:py-16 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E3E1DA] bg-paper/40 p-6 flex flex-col gap-3">
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              Our Commitment to Quality
            </h2>
            <p className="text-sm leading-relaxed text-[#3D4650]">
              Pharmaqo is dedicated to providing top-quality products that you can trust. Moreover,
              our commitment to excellence is reflected in our stringent testing procedures and our
              focus on continuous improvement. We strive to exceed industry standards and ensure
              that our products deliver the best possible results for our customers.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E3E1DA] bg-paper/40 p-6 flex flex-col gap-3">
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
              Customer Assurance
            </h2>
            <p className="text-sm leading-relaxed text-[#3D4650]">
              We believe in transparency and accountability. Therefore, our lab test results are
              available for customers to review, providing assurance of the quality and safety of
              our products. Furthermore, we are proud of our rigorous testing processes and are
              committed to maintaining the highest standards in the industry.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E3E1DA] bg-[#0E1116] text-[#F6F5F1] p-6 flex flex-col gap-3">
            <h2 className="font-display font-bold text-2xl uppercase text-white">Stay Informed</h2>
            <p className="text-sm leading-relaxed text-[#C9CDD2]">
              Staying informed about the products you use is crucial. At Pharmaqo, we provide
              resources and support to help you make informed decisions about your fitness
              supplements. Explore our website for more information on our testing procedures and
              the benefits of our products.
            </p>
            <div className="mt-auto pt-3 flex flex-wrap gap-2">
              <Link
                href="/shop"
                className="inline-flex min-h-[42px] items-center px-4 rounded-md bg-accent text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-bright"
              >
                Shop Products
              </Link>
              <Link
                href="/wholesale"
                className="inline-flex min-h-[42px] items-center px-4 rounded-md border border-[#F6F5F1]/40 text-white font-display text-xs font-bold uppercase tracking-wider hover:border-accent-on-dark hover:text-accent-on-dark"
              >
                Wholesale
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Authenticity & Quality Verification FAQ (GEO / PAA) ── */}
      <section className="max-w-[1280px] w-full mx-auto px-6 sm:px-8 pb-14">
        <div className="rounded-2xl border border-[#E3E1DA] bg-white p-6 sm:p-8 shadow-sm flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#0B6B5B]">
                Authenticity &amp; Quality Review
              </span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase text-[#0E1116] mt-1">
                Is Pharmaqo Labs Legit? Verification FAQ
              </h2>
            </div>
            <span className="text-xs text-[#5B6470]">Last updated: {LAST_UPDATED_ISO}</span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {labFaqEntries.map((item) => (
              <div
                key={item.question}
                className="rounded-xl border border-[#E3E1DA] bg-paper/50 p-5 flex flex-col gap-2"
              >
                <h3 className="font-display font-bold text-base uppercase text-[#0E1116]">
                  {item.question}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[#3D4650]">{item.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <InternalLinkHub path="/lab-test" />
    </div>
  )
}
