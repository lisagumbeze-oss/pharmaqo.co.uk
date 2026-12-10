import React from 'react'
import Link from 'next/link'
import { getPageLinkPlan } from '@/lib/link-plan'

interface InternalLinkHubProps {
  path: string
  heading?: string
}

export default function InternalLinkHub({
  path,
  heading = 'Explore Pharmaqo & Related Resources',
}: InternalLinkHubProps) {
  const plan = getPageLinkPlan(path)
  if (!plan) return null

  return (
    <section
      aria-label={heading}
      data-autolink="1"
      className="w-full border-t border-[#E3E1DA] bg-white"
    >
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-10 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#0B6B5B]">
            Quick Navigation &amp; Guides
          </span>
          <h2 className="font-display font-bold text-xl sm:text-2xl uppercase tracking-[0.02em] text-[#0E1116]">
            {heading}
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* Contextual Keyword Links */}
          <div className="rounded-xl border border-[#E3E1DA] bg-[#F6F5F1]/60 p-5 flex flex-col gap-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#0E1116]">
              Featured Storefront Links
            </h3>
            <p className="text-xs leading-relaxed text-[#3D4650]">
              Explore{' '}
              {plan.contextualLinks.map((link, idx) => (
                <React.Fragment key={link.href}>
                  {idx > 0 && (idx === plan.contextualLinks.length - 1 ? ', and ' : ', ')}
                  <Link
                    href={link.href}
                    data-autolink="1"
                    className="font-semibold text-[#0E1116] underline decoration-[#5D0261]/50 underline-offset-2 hover:text-accent transition-colors"
                  >
                    {link.anchor}
                  </Link>
                </React.Fragment>
              ))}
              .
            </p>
          </div>

          {/* Related Pages */}
          <div className="rounded-xl border border-[#E3E1DA] bg-[#F6F5F1]/60 p-5 flex flex-col gap-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#0E1116]">
              Related Pages
            </h3>
            <ul className="flex flex-wrap gap-2">
              {plan.relatedLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    data-autolink="1"
                    className="inline-flex items-center min-h-[36px] rounded-md border border-[#E3E1DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#0E1116] hover:border-accent hover:text-accent transition-colors"
                  >
                    {link.anchor}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Vetted Independent Outbound References (strictly 2-3 per page) */}
          <div className="rounded-xl border border-[#E3E1DA] bg-[#F6F5F1]/60 p-5 flex flex-col gap-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#0E1116]">
              Independent References
            </h3>
            <ul className="flex flex-col gap-2 text-xs text-[#3D4650]">
              {plan.outboundLinks.map((ext) => (
                <li key={ext.href}>
                  <a
                    href={ext.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-autolink="1"
                    className="font-medium text-[#0E1116] underline decoration-[#5B6470]/50 underline-offset-2 hover:text-accent transition-colors"
                  >
                    {ext.anchor}
                  </a>
                  <span className="ml-1.5 text-[11px] text-[#5B6470]">({ext.domain})</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
