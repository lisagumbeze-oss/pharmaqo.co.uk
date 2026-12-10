import React from 'react'
import Link from 'next/link'
import { getPageQuestionPlan } from '@/lib/question-plan'
import { getPageQuickAnswer } from '@/lib/quick-answer'
import { buildFaqSchema } from '@/lib/seo'
import JsonLd from '@/components/json-ld'

interface FaqSectionProps {
  path: string
  heading?: string
  eyebrow?: string
  includeSchema?: boolean
  openFirst?: boolean
}

export default function FaqSection({
  path,
  heading,
  eyebrow = 'Questions & Answers',
  includeSchema = true,
  openFirst = true,
}: FaqSectionProps) {
  const plan = getPageQuestionPlan(path)
  if (!plan || plan.faqs.length === 0) return null

  const sectionHeading = heading || plan.heading
  const quickAnswer = getPageQuickAnswer(path)
  const mergedFaqEntries = [
    ...(quickAnswer && quickAnswer.question && quickAnswer.answer
      ? [{ question: quickAnswer.question, answer: quickAnswer.answer }]
      : []),
    ...plan.faqs
      .filter(
        (f) => !quickAnswer || f.question.toLowerCase() !== quickAnswer.question?.toLowerCase(),
      )
      .map((f) => ({ question: f.question, answer: f.answer })),
  ]
  const faqSchema = includeSchema ? buildFaqSchema(mergedFaqEntries) : null

  return (
    <section
      aria-label={sectionHeading}
      data-qa-auto="1"
      className="w-full border-t border-[#E3E1DA] bg-[#F6F5F1]"
    >
      {faqSchema && <JsonLd data={faqSchema} />}
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-12 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
            {eyebrow}
          </span>
          <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.02em] text-[#0E1116]">
            {sectionHeading}
          </h2>
        </div>

        <div className="bg-white border border-[#E3E1DA] rounded-2xl divide-y divide-[#E3E1DA] shadow-sm overflow-hidden">
          {plan.faqs.map((item, idx) => (
            <details
              key={item.id}
              open={openFirst && idx === 0 ? true : undefined}
              className="group"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 sm:px-7 py-4 sm:py-5 text-left font-semibold text-sm sm:text-base text-[#0E1116] hover:bg-paper/50 focus-visible:outline-2 focus-visible:outline-accent transition-colors [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E3E1DA] bg-paper text-ink-muted transition-transform duration-200 group-open:rotate-180 group-open:border-accent group-open:text-accent"
                >
                  <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
                    <path
                      d="M5.5 7.75L10 12.25L14.5 7.75"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </summary>
              <div className="px-5 sm:px-7 pb-5 pt-1 text-sm text-[#3D4650] leading-relaxed flex flex-col gap-3">
                <p>{item.answer}</p>
                {item.links && item.links.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                    {item.links.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        className="font-semibold text-[#5D0261] underline underline-offset-2 hover:text-[#0E1116] transition-colors"
                      >
                        {link.label} →
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
