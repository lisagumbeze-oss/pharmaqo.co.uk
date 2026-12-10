import React from 'react'
import Link from 'next/link'
import { getPageQuickAnswer } from '@/lib/quick-answer'
import { buildFaqSchema } from '@/lib/seo'
import JsonLd from '@/components/json-ld'

interface QuickAnswerProps {
  path: string
  /** Set false when the page merges this Quick Answer into an existing FAQPage schema */
  includeSchema?: boolean
  /** Visual wrapper width container (set false when already inside a constrained container) */
  contained?: boolean
  className?: string
}

function renderAnswerWithLink(answer: string, link: { href: string; anchor: string } | null) {
  if (!link || !link.anchor || !link.href) return answer
  const idx = answer.indexOf(link.anchor)
  if (idx === -1) return answer
  const before = answer.slice(0, idx)
  const after = answer.slice(idx + link.anchor.length)
  return (
    <>
      {before}
      <Link
        href={link.href}
        className="font-semibold text-[#5D0261] underline decoration-[#5D0261]/50 underline-offset-2 hover:text-[#0E1116] transition-colors"
      >
        {link.anchor}
      </Link>
      {after}
    </>
  )
}

export default function QuickAnswer({
  path,
  includeSchema = true,
  contained = true,
  className = '',
}: QuickAnswerProps) {
  const entry = getPageQuickAnswer(path)
  if (!entry || !entry.question || !entry.answer) return null

  const headingId = entry.id || `qa-${path.replace(/[^a-z0-9]+/gi, '-')}`
  const faqSchema = includeSchema
    ? buildFaqSchema([{ question: entry.question, answer: entry.answer }])
    : null

  const card = (
    <section
      aria-labelledby={headingId}
      data-quick-answer="1"
      className={`rounded-xl border border-[#E3E1DA] border-l-4 border-l-[#5D0261] bg-[#F5EAF8]/45 px-5 py-4 sm:px-6 sm:py-5 ${className}`}
    >
      {faqSchema && <JsonLd data={faqSchema} />}
      <h2
        id={headingId}
        className="font-display text-base sm:text-lg font-bold tracking-[0.01em] normal-case text-[#0E1116]"
      >
        <span className="uppercase tracking-[0.08em] text-[#5D0261] mr-1.5">Quick answer:</span>
        {entry.question}
      </h2>
      <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#2B3440]">
        {renderAnswerWithLink(entry.answer, entry.link)}
      </p>
    </section>
  )

  if (!contained) return card

  return (
    <div className="w-full bg-[#F6F5F1] pt-6 pb-2">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8">{card}</div>
    </div>
  )
}
