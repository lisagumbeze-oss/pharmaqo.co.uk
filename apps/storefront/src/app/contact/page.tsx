'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { brand } from '@/lib/brand'
import FaqSection from '@/components/faq-section'
import ContactChannelIcons from '@/components/contact-channel-icons'

interface ContactSubmissionResult {
  reference: string
  email: string
  customerEmailSent?: boolean
}

export default function ContactPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [companyWebsite, setCompanyWebsite] = useState('') // honeypot
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<ContactSubmissionResult | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          companyWebsite,
        }),
      })
      const data = (await res.json()) as {
        error?: string
        contactMessage?: { reference?: string; email?: string }
        notified?: { customer?: { sent?: boolean } }
      }

      if (!res.ok) {
        setError(data.error || 'Unable to send your message right now. Please try again.')
      } else {
        setSubmitted({
          reference: data.contactMessage?.reference || 'PQ-MSG',
          email: data.contactMessage?.email || email,
          customerEmailSent: Boolean(data.notified?.customer?.sent),
        })
        setMessage('')
        setSubject('')
      }
    } catch {
      setError('Network error while sending message. Please try again or reach us on WhatsApp.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full bg-[#F6F5F1] py-12 sm:py-16 min-h-screen">
      <div className="max-w-[800px] mx-auto px-6 sm:px-8 flex flex-col gap-8">
        <nav className="flex items-center gap-2 text-xs text-[#5B6470]">
          <Link href="/" className="hover:text-accent">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#0E1116] font-medium">Contact</span>
        </nav>

        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-accent">
            UK Support
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-6xl uppercase tracking-[0.02em] text-[#0E1116] mt-1">
            Contact Support
          </h1>
        </div>

        <div className="bg-white border border-[#E3E1DA] rounded-2xl p-7 sm:p-10 shadow-sm">
          {submitted ? (
            <div role="status" className="text-center py-10 flex flex-col items-center gap-4">
              <span className="w-12 h-12 rounded-full bg-[#F5EAF8] text-[#5D0261] flex items-center justify-center text-2xl font-bold">
                ✓
              </span>
              <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116]">
                Message Received
              </h2>
              <p className="text-xs sm:text-sm text-[#5B6470] max-w-md leading-relaxed">
                Ticket reference:{' '}
                <strong className="font-mono text-[#0E1116]">{submitted.reference}</strong>.{' '}
                {submitted.customerEmailSent
                  ? `A confirmation copy has been emailed to ${submitted.email}. `
                  : `Confirmation prepared for ${submitted.email}. `}
                Our support team will respond within 24 business hours.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(null)}
                className="mt-2 min-h-[44px] px-5 rounded-md border border-[#0E1116] text-xs font-bold uppercase tracking-wider hover:bg-paper transition-colors"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              {/* Honeypot field hidden from screen readers and keyboard users */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Company Website</label>
                <input
                  id="contact-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="name"
                    className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                  >
                    Your Name *
                  </label>
                  <input
                    id="name"
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="John Smith"
                    className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="email"
                    className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                  >
                    Email Address *
                  </label>
                  <input
                    id="email"
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="subject"
                  className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                >
                  Subject / Batch Number
                </label>
                <input
                  id="subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Question regarding batch report PQ-2401"
                  className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="message"
                  className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                >
                  Message *
                </label>
                <textarea
                  id="message"
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can our technical nutrition team assist you?"
                  className="w-full border border-[#CFCDC5] rounded-md p-3.5 text-sm bg-white focus:outline-none focus:border-accent resize-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-error/40 bg-error/10 p-3 text-xs font-semibold text-error"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="h-13 bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-black transition-colors disabled:opacity-50"
              >
                {submitting ? 'Sending Message...' : 'Send Message'}
              </button>
            </form>
          )}

          <div className="border-t border-[#E3E1DA] pt-6 mt-6 flex flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <span className="font-bold text-xs uppercase tracking-wider text-ink">
                Instant Messaging
              </span>
              <ContactChannelIcons
                variant="buttons"
                location="contact_page"
                ctx="general"
                page="/contact"
                title="Contact Support"
              />
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-[#5B6470]">
              <div>
                <span className="font-bold text-ink block">Email</span>
                <a href={`mailto:${brand.support.email}`} className="text-accent underline">
                  {brand.support.email}
                </a>
              </div>
              <div>
                <span className="font-bold text-ink block">Registered Office</span>
                <span>71-75 Shelton Street, Covent Garden, London, WC2H 9JQ</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-12">
        <FaqSection path="/contact" />
      </div>
    </div>
  )
}
