'use client'

import React, { useState } from 'react'
import { Download, Mail } from 'lucide-react'
import type { WholesalePricingConfig } from '@pharmaqo/calculators'
import {
  buildWholesaleInvoiceData,
  buildWholesaleInvoicePdfBytes,
  type InvoiceLineInput,
} from '@/lib/wholesale-invoice'

interface WholesaleInvoiceActionsProps {
  items: InvoiceLineInput[]
  config: WholesalePricingConfig
}

export default function WholesaleInvoiceActions({ items, config }: WholesaleInvoiceActionsProps) {
  const [invoiceFeedback, setInvoiceFeedback] = useState<string | null>(null)
  const [showEmailPanel, setShowEmailPanel] = useState(false)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [buyerName, setBuyerName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [invoiceNotes, setInvoiceNotes] = useState('')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const disabled = items.length === 0

  const handleDownloadInvoice = () => {
    if (disabled) return
    setInvoiceFeedback(null)
    const invoice = buildWholesaleInvoiceData({
      items,
      config,
      customerName: buyerName || undefined,
      companyName: companyName || undefined,
      customerEmail: recipientEmail || undefined,
      notes: invoiceNotes || undefined,
    })
    const pdfBytes = buildWholesaleInvoicePdfBytes(invoice)
    const pdfBuffer = new ArrayBuffer(pdfBytes.byteLength)
    new Uint8Array(pdfBuffer).set(pdfBytes)
    const blob = new Blob([pdfBuffer], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const filename = `Pharmaqo-Wholesale-Invoice-${invoice.reference}.pdf`
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    setInvoiceFeedback(
      `Downloaded ${filename} (${invoice.skuCount} SKU${invoice.skuCount === 1 ? '' : 's'}, ${invoice.totalUnits} units).`,
    )
  }

  const handleSendInvoiceEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    if (disabled || sendingEmail) return
    setEmailStatus(null)
    setSendingEmail(true)
    try {
      const res = await fetch('/api/wholesale/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: recipientEmail.trim(),
          customerName: buyerName.trim(),
          companyName: companyName.trim(),
          notes: invoiceNotes.trim(),
          items: items.map((it) => ({
            productId: it.product.id,
            variant: it.variant || 'Standard',
            quantity: it.quantity,
          })),
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        reference?: string
        delivery?: { customer?: { sent?: boolean; error?: string } }
      }
      if (!res.ok || !data.ok) {
        setEmailStatus({
          type: 'err',
          text: data.error || 'Could not send invoice email. Please check your email address.',
        })
      } else if (data.delivery?.customer?.sent) {
        setEmailStatus({
          type: 'ok',
          text: `Invoice ${data.reference} (with PDF attached) emailed to ${recipientEmail.trim()}.`,
        })
      } else {
        setEmailStatus({
          type: 'ok',
          text: `Invoice ${data.reference} generated for ${recipientEmail.trim()} (${data.delivery?.customer?.error || 'admin copy logged'}).`,
        })
      }
    } catch {
      setEmailStatus({ type: 'err', text: 'Network error while emailing invoice. Please retry.' })
    } finally {
      setSendingEmail(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={handleDownloadInvoice}
        disabled={disabled}
        className="w-full min-h-[48px] px-4 rounded-md bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider hover:bg-black transition-colors shadow-sm disabled:opacity-45 flex items-center justify-center gap-2"
      >
        <Download size={15} aria-hidden="true" />
        Download your invoice
      </button>

      <button
        type="button"
        onClick={() => setShowEmailPanel((prev) => !prev)}
        disabled={disabled}
        className="w-full min-h-[44px] px-4 rounded-md border border-[#5D0261]/40 bg-[#F5EAF8] text-[#5D0261] font-display font-bold text-xs uppercase tracking-wider hover:bg-[#5D0261] hover:text-white transition-colors disabled:opacity-45 flex items-center justify-center gap-2"
      >
        <Mail size={15} aria-hidden="true" />
        {showEmailPanel ? 'Hide Email Invoice Form' : 'Send invoice via email'}
      </button>

      {showEmailPanel && !disabled && (
        <form
          onSubmit={handleSendInvoiceEmail}
          className="rounded-xl border border-[#5D0261]/30 bg-paper/60 p-3.5 flex flex-col gap-2.5 text-xs"
        >
          <div className="font-display font-bold uppercase tracking-wider text-[#5D0261] text-[11px]">
            Email Pro-Forma PDF Invoice
          </div>
          <input
            type="email"
            required
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            placeholder="Recipient email *"
            aria-label="Recipient email for invoice"
            className="h-10 rounded border border-[#CFCDC5] bg-white px-3 text-xs text-[#0E1116] focus:border-accent focus:outline-none"
          />
          <input
            type="text"
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder="Your name (optional)"
            aria-label="Your name"
            className="h-9 rounded border border-[#CFCDC5] bg-white px-3 text-xs text-[#0E1116] focus:border-accent focus:outline-none"
          />
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Company / Gym name (optional)"
            aria-label="Company or organisation name"
            className="h-9 rounded border border-[#CFCDC5] bg-white px-3 text-xs text-[#0E1116] focus:border-accent focus:outline-none"
          />
          <input
            type="text"
            value={invoiceNotes}
            onChange={(e) => setInvoiceNotes(e.target.value)}
            placeholder="PO / delivery note (optional)"
            aria-label="Invoice notes"
            className="h-9 rounded border border-[#CFCDC5] bg-white px-3 text-xs text-[#0E1116] focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingEmail}
            className="min-h-[42px] px-4 rounded-md bg-accent text-white font-display font-bold text-xs uppercase tracking-wider hover:bg-accent-hover transition-colors disabled:opacity-50"
          >
            {sendingEmail ? 'Sending PDF Invoice...' : 'Email PDF Invoice Now'}
          </button>
        </form>
      )}

      {invoiceFeedback && (
        <p className="text-xs font-semibold text-[#0E1116] bg-[#DCFCE7] border border-[#166534]/20 rounded-md p-3">
          ✓ {invoiceFeedback}
        </p>
      )}

      {emailStatus && (
        <p
          role="status"
          className={`text-xs font-semibold rounded-md p-3 border ${
            emailStatus.type === 'ok'
              ? 'bg-[#DCFCE7] text-[#166534] border-[#166534]/25'
              : 'bg-[#FEE2E2] text-[#991B1B] border-[#991B1B]/25'
          }`}
        >
          {emailStatus.type === 'ok' ? '✓ ' : '⚠ '}
          {emailStatus.text}
        </p>
      )}
    </div>
  )
}
