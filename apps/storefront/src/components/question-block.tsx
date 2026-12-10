import React from 'react'
import { getPageQuestionPlan } from '@/lib/question-plan'

interface QuestionBlockProps {
  path: string
}

export default function QuestionBlock({ path }: QuestionBlockProps) {
  const plan = getPageQuestionPlan(path)
  if (!plan || !plan.descriptionQa || plan.descriptionQa.length === 0) return null

  return (
    <section
      aria-label="Quick Product Answers"
      data-qa-auto="1"
      className="w-full bg-white border-t border-[#E3E1DA]"
    >
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-10 flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
            Key Product Facts
          </span>
          <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.02em] text-[#0E1116]">
            Quick Answers Before You Order
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {plan.descriptionQa.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#E3E1DA] bg-[#F6F5F1]/60 p-5 flex flex-col gap-2"
            >
              <h3 className="font-display text-sm sm:text-base font-bold uppercase tracking-wide text-[#0E1116]">
                {item.question}
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-[#3D4650]">{item.answer}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
