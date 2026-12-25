'use client'

import React, { useMemo, useState } from 'react'
import type { WholesalePricingConfig } from '@pharmaqo/calculators'
import { formatWholesalePrice } from '@/lib/wholesale'
import type { OrderStatus, WholesaleOrderRecord } from '@/lib/wholesale-server'
import type {
  EmailTimelineEntry,
  OrderUpdateAttachmentInput,
  OrderUpdateFields,
  OrderUpdateSubtype,
  OrderUpdateType,
} from '@/lib/order-updates'

const CARRIER_OPTIONS = [
  'Royal Mail Tracked 48',
  'DPD Next Day',
  'DPD Europe',
  'DHL Express',
  'International Tracked',
  'Other Carrier',
]

function buildClientTrackingUrl(carrier: string, trackingNumber: string): string {
  const clean = trackingNumber.trim()
  if (!clean) return ''
  const c = carrier.toLowerCase()
  if (c.includes('royal mail') || c.includes('international')) {
    return `https://www.royalmail.com/track-your-item#/tracking-results/${encodeURIComponent(clean)}`
  }
  if (c.includes('dpd europe')) {
    return `https://www.dpd.com/gb/en/receiving/track/?parcelNumber=${encodeURIComponent(clean)}`
  }
  if (c.includes('dpd')) {
    return `https://track.dpd.co.uk/parcels/${encodeURIComponent(clean)}`
  }
  if (c.includes('dhl')) {
    return `https://www.dhl.com/gb-en/home/tracking.html?tracking-id=${encodeURIComponent(clean)}`
  }
  return ''
}

function defaultSubjectFor(type: OrderUpdateType, ref: string): string {
  if (type === 'payment') return `Payment details for your order ${ref}`
  if (type === 'tracking') return `Your order ${ref} has shipped: tracking inside`
  if (type === 'request') return `Action needed: please confirm your details for order ${ref}`
  return `An update on your order ${ref}`
}

interface PreviewResponse {
  previewId: string
  subject: string
  html: string
  text: string
  renderedHtmlHash: string
  warnings: string[]
  blocks: string[]
}

interface OrderUpdateModalProps {
  order: WholesaleOrderRecord
  wholesaleConfig: WholesalePricingConfig
  onClose: () => void
  onSent: (updatedOrder: WholesaleOrderRecord, newEntry: EmailTimelineEntry) => void
}

export default function OrderUpdateModal({
  order,
  wholesaleConfig,
  onClose,
  onSent,
}: OrderUpdateModalProps) {
  const [updateId] = useState(
    () => `upd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  )
  const [step, setStep] = useState<'type' | 'compose' | 'preview'>('type')
  const [type, setType] = useState<OrderUpdateType>('tracking')
  const [subtype, setSubtype] = useState<OrderUpdateSubtype>('shipped')
  const [subject, setSubject] = useState(() => defaultSubjectFor('tracking', order.reference))
  const [note, setNote] = useState('')
  const [fields, setFields] = useState<OrderUpdateFields>({
    paymentMethod: order.paymentMethod === 'crypto' ? 'Cryptocurrency' : 'Bank Transfer',
    paymentReference: order.reference,
    carrier: order.shipment?.carrier || 'Royal Mail Tracked 48',
    trackingNumber: order.shipment?.trackingNumber || '',
    trackingUrl: order.shipment?.trackingUrl || '',
    shippedDate: new Date().toISOString().slice(0, 10),
    shippedItemKeys: order.lines.map((l) => `${l.productId}::${l.variant}`),
    neededItem: 'Delivery address confirmation',
    question: '',
    headline: `Update on Order ${order.reference}`,
    richBodyHtml: '<p></p>',
  })

  const [linkedStatusEnabled, setLinkedStatusEnabled] = useState(false)
  const [copyToAdmin, setCopyToAdmin] = useState(false)
  const [attachOrderInvoicePdf, setAttachOrderInvoicePdf] = useState(false)
  const [attachments, setAttachments] = useState<OrderUpdateAttachmentInput[]>([])
  const [allowPaidOverride, setAllowPaidOverride] = useState(false)
  const [paymentChecked, setPaymentChecked] = useState(false)

  const [preview, setPreview] = useState<PreviewResponse | null>(null)
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile' | 'text'>('desktop')
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [testNotice, setTestNotice] = useState<string | null>(null)

  const suggestedNextStatus: OrderStatus | null = useMemo(() => {
    if (type === 'tracking' && (subtype === 'shipped' || subtype === 'out_for_delivery')) {
      return order.status !== 'shipped' ? 'shipped' : null
    }
    if (type === 'payment' && subtype === 'payment_received') {
      return order.status !== 'paid' ? 'paid' : null
    }
    return null
  }, [type, subtype, order.status])

  const selectUpdateType = (nextType: OrderUpdateType) => {
    setType(nextType)
    setSubject(defaultSubjectFor(nextType, order.reference))
    setLinkedStatusEnabled(false)
    setPaymentChecked(false)
    setPreview(null)
    setError(null)
    if (nextType === 'payment') setSubtype('payment_instructions')
    else if (nextType === 'tracking') setSubtype('shipped')
    else if (nextType === 'request') setSubtype('info_request')
    else setSubtype('custom_message')
    setStep('compose')
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setError(null)
    const nextList: OrderUpdateAttachmentInput[] = [...attachments]
    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) {
        setError(`"${file.name}" exceeds 5 MB per-file limit.`)
        continue
      }
      const arrBuf = await file.arrayBuffer()
      const bytes = new Uint8Array(arrBuf)
      let bin = ''
      for (let i = 0; i < bytes.byteLength; i++) {
        bin += String.fromCharCode(bytes[i]!)
      }
      nextList.push({
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Content: btoa(bin),
      })
    }
    setAttachments(nextList)
    e.target.value = ''
  }

  const buildDraftPayload = (customSubject?: string) => ({
    orderId: order.id,
    updateId,
    type,
    subtype,
    subject: (customSubject ?? subject).trim(),
    note: note.trim(),
    fields,
    linkedStatus: linkedStatusEnabled ? suggestedNextStatus : null,
    copyToAdmin,
    attachOrderInvoicePdf,
    attachments,
    allowPaidOverride,
  })

  const handleGeneratePreview = async (customSubject?: string) => {
    setError(null)
    setTestNotice(null)
    setLoadingPreview(true)
    try {
      const res = await fetch('/api/admin/orders/update-email/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildDraftPayload(customSubject)),
      })
      const data = (await res.json()) as PreviewResponse & { error?: string }
      if (!res.ok) {
        setError(data.error || 'Could not render email preview.')
      } else {
        setPreview(data)
        setStep('preview')
      }
    } catch {
      setError('Network error while generating preview.')
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleSend = async (isTestSend: boolean) => {
    if (!preview) return
    setError(null)
    setTestNotice(null)
    if (isTestSend) setSendingTest(true)
    else setSending(true)

    try {
      const res = await fetch('/api/admin/orders/update-email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previewId: preview.previewId,
          isTestSend,
          input: buildDraftPayload(),
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        order?: WholesaleOrderRecord
        record?: {
          id: string
          type: string
          subtype: string
          subject: string
          recipient: string
          adminUserEmail: string
          status: string
          resendEmailId: string | null
          lastError: string | null
          attachments: { filename: string; mimeType: string; sizeBytes: number }[]
          linkedStatusChange: OrderStatus | null
          renderedHtml: string
          renderedText: string
          createdAt: string
        }
      }
      if (!res.ok || !data.ok || !data.record) {
        setError(data.error || 'Failed to send email.')
      } else if (isTestSend) {
        setTestNotice(`Test email sent to ${data.record.recipient}.`)
      } else {
        onSent(data.order || order, {
          id: data.record.id,
          source: 'manual',
          type: data.record.type,
          subtype: data.record.subtype,
          subject: data.record.subject,
          recipient: data.record.recipient,
          adminUserEmail: data.record.adminUserEmail,
          status: data.record.status,
          resendEmailId: data.record.resendEmailId,
          lastError: data.record.lastError,
          attachments: data.record.attachments,
          linkedStatusChange: data.record.linkedStatusChange,
          renderedHtml: data.record.renderedHtml,
          renderedText: data.record.renderedText,
          createdAt: data.record.createdAt,
        })
      }
    } catch {
      setError('Network error while sending email.')
    } finally {
      setSending(false)
      setSendingTest(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-update-modal-title"
    >
      <div className="bg-white border border-[#E3E1DA] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E3E1DA] bg-paper flex items-center justify-between gap-3">
          <div>
            <h2
              id="order-update-modal-title"
              className="font-display font-bold text-xl uppercase text-[#0E1116]"
            >
              Send Update to Customer · {order.reference}
            </h2>
            <p className="text-xs text-[#5B6470]">
              Recipient locked to <strong>{order.customerName}</strong> &lt;{order.customerEmail}
              &gt; · Order Total {formatWholesalePrice(order.totalMinor, wholesaleConfig)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close update composer"
            className="h-9 px-3 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold text-[#0E1116] hover:bg-paper"
          >
            ✕ Close
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-xs font-semibold text-error"
            >
              {error}
            </div>
          )}

          {testNotice && (
            <div className="rounded-lg border border-[#19C3A6]/40 bg-[#EEFBF7] px-4 py-3 text-xs font-semibold text-[#0B5D4E]">
              {testNotice}
            </div>
          )}

          {step === 'type' && (
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                {
                  id: 'payment' as const,
                  title: 'Payment Details',
                  desc: 'Bank details, payment reference, reminder, or payment received confirmation.',
                },
                {
                  id: 'tracking' as const,
                  title: 'Tracking & Delivery',
                  desc: 'Carrier, tracking number, tracking link, partial shipment items, or delay notice.',
                },
                {
                  id: 'message' as const,
                  title: 'Custom Message',
                  desc: 'Formatted update for stock questions, substitutions, or goodwill notes.',
                },
                {
                  id: 'request' as const,
                  title: 'Request Information',
                  desc: 'Ask the customer to confirm address, phone, or order details by replying.',
                },
              ].map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => selectUpdateType(card.id)}
                  className="text-left p-4 rounded-xl border border-[#E3E1DA] bg-paper/40 hover:border-accent hover:bg-[#F5EAF8]/40 transition-colors"
                >
                  <div className="font-display font-bold text-base uppercase text-[#0E1116]">
                    {card.title}
                  </div>
                  <p className="text-xs text-[#5B6470] mt-1 leading-relaxed">{card.desc}</p>
                </button>
              ))}
            </div>
          )}

          {step === 'compose' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep('type')}
                  className="text-xs font-bold text-[#5D0261] underline"
                >
                  ← Change Update Type
                </button>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5B6470]">
                  Type: {type}
                </span>
              </div>

              {type === 'payment' && (
                <div className="space-y-3 bg-paper/40 border border-[#E3E1DA] rounded-xl p-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Payment Update Subtype
                      </label>
                      <select
                        value={subtype}
                        onChange={(e) => setSubtype(e.target.value as OrderUpdateSubtype)}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      >
                        <option value="payment_instructions">Payment Instructions</option>
                        <option value="payment_reminder">Payment Reminder</option>
                        <option value="payment_received">Payment Received Confirmation</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Payment Method
                      </label>
                      <input
                        type="text"
                        value={fields.paymentMethod || ''}
                        onChange={(e) => setFields({ ...fields, paymentMethod: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Bank / Provider Name
                      </label>
                      <input
                        type="text"
                        value={fields.bankName || ''}
                        onChange={(e) => setFields({ ...fields, bankName: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Account Name
                      </label>
                      <input
                        type="text"
                        value={fields.accountName || ''}
                        onChange={(e) => setFields({ ...fields, accountName: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Account Number (digits only)
                      </label>
                      <input
                        type="text"
                        value={fields.accountNumber || ''}
                        onChange={(e) => setFields({ ...fields, accountNumber: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Sort Code / IBAN / SWIFT
                      </label>
                      <input
                        type="text"
                        value={fields.sortCodeOrIban || ''}
                        onChange={(e) => setFields({ ...fields, sortCodeOrIban: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Reference to Quote
                      </label>
                      <input
                        type="text"
                        value={fields.paymentReference || ''}
                        onChange={(e) => setFields({ ...fields, paymentReference: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Due Date (optional)
                      </label>
                      <input
                        type="date"
                        value={fields.dueDate || ''}
                        onChange={(e) => setFields({ ...fields, dueDate: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                      Payment Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={fields.instructions || ''}
                      onChange={(e) => setFields({ ...fields, instructions: e.target.value })}
                      className="w-full rounded-md border border-[#CFCDC5] p-2.5 text-xs bg-white"
                    />
                  </div>
                  {order.status === 'paid' && (
                    <label className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                      <input
                        type="checkbox"
                        checked={allowPaidOverride}
                        onChange={(e) => setAllowPaidOverride(e.target.checked)}
                        className="h-4 w-4 accent-accent"
                      />
                      Order is already Paid — I confirm I still want to send a payment email.
                    </label>
                  )}
                </div>
              )}

              {type === 'tracking' && (
                <div className="space-y-3 bg-paper/40 border border-[#E3E1DA] rounded-xl p-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Delivery Subtype
                      </label>
                      <select
                        value={subtype}
                        onChange={(e) => setSubtype(e.target.value as OrderUpdateSubtype)}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      >
                        <option value="shipped">Shipped</option>
                        <option value="out_for_delivery">Out for Delivery</option>
                        <option value="pickup_ready">Ready for Pickup</option>
                        <option value="delivery_delay">Delivery Delay Notice</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Carrier
                      </label>
                      <select
                        value={fields.carrier || 'Royal Mail Tracked 48'}
                        onChange={(e) => {
                          const nextCarrier = e.target.value
                          setFields({
                            ...fields,
                            carrier: nextCarrier,
                            trackingUrl: buildClientTrackingUrl(
                              nextCarrier,
                              fields.trackingNumber || '',
                            ),
                          })
                        }}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      >
                        {CARRIER_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Tracking Number
                      </label>
                      <input
                        type="text"
                        value={fields.trackingNumber || ''}
                        onChange={(e) => {
                          const num = e.target.value
                          setFields({
                            ...fields,
                            trackingNumber: num,
                            trackingUrl: buildClientTrackingUrl(fields.carrier || '', num),
                          })
                        }}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Tracking URL (HTTPS)
                      </label>
                      <input
                        type="url"
                        value={fields.trackingUrl || ''}
                        onChange={(e) => setFields({ ...fields, trackingUrl: e.target.value })}
                        placeholder="https://..."
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Shipped Date
                      </label>
                      <input
                        type="date"
                        value={fields.shippedDate || ''}
                        onChange={(e) => setFields({ ...fields, shippedDate: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Estimated Delivery Window
                      </label>
                      <input
                        type="text"
                        value={fields.estimatedDelivery || ''}
                        placeholder="e.g. 2–3 business days"
                        onChange={(e) =>
                          setFields({ ...fields, estimatedDelivery: e.target.value })
                        }
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                  </div>
                  {subtype === 'delivery_delay' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Delay Reason
                      </label>
                      <input
                        type="text"
                        value={fields.delayReason || ''}
                        onChange={(e) => setFields({ ...fields, delayReason: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#0E1116] mb-1.5">
                      Items Included in This Shipment (uncheck for partial shipment)
                    </p>
                    <div className="space-y-1">
                      {order.lines.map((line) => {
                        const key = `${line.productId}::${line.variant}`
                        const checked = (fields.shippedItemKeys || []).includes(key)
                        return (
                          <label
                            key={key}
                            className="flex items-center gap-2 text-xs text-[#3D4650]"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const prev = fields.shippedItemKeys || []
                                const next = e.target.checked
                                  ? [...prev, key]
                                  : prev.filter((k) => k !== key)
                                setFields({ ...fields, shippedItemKeys: next })
                              }}
                              className="h-4 w-4 accent-accent"
                            />
                            {line.productName} ({line.variant}) × {line.quantity}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {type === 'message' && (
                <div className="space-y-3 bg-paper/40 border border-[#E3E1DA] rounded-xl p-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                      Headline
                    </label>
                    <input
                      type="text"
                      value={fields.headline || ''}
                      onChange={(e) => setFields({ ...fields, headline: e.target.value })}
                      className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                      Message Body (supports &lt;p&gt;, &lt;strong&gt;, &lt;em&gt;, &lt;ul&gt;,
                      &lt;li&gt;, &lt;a href=&quot;https://...&quot;&gt;)
                    </label>
                    <textarea
                      rows={5}
                      value={fields.richBodyHtml || ''}
                      onChange={(e) => setFields({ ...fields, richBodyHtml: e.target.value })}
                      className="w-full rounded-md border border-[#CFCDC5] p-2.5 text-xs bg-white font-mono"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        CTA Button Label (optional)
                      </label>
                      <input
                        type="text"
                        value={fields.ctaLabel || ''}
                        onChange={(e) => setFields({ ...fields, ctaLabel: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        CTA URL (HTTPS, optional)
                      </label>
                      <input
                        type="url"
                        value={fields.ctaUrl || ''}
                        onChange={(e) => setFields({ ...fields, ctaUrl: e.target.value })}
                        placeholder="https://pharmaqo.co.uk/..."
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {type === 'request' && (
                <div className="space-y-3 bg-paper/40 border border-[#E3E1DA] rounded-xl p-4">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        What is needed?
                      </label>
                      <select
                        value={fields.neededItem || 'Delivery address confirmation'}
                        onChange={(e) => setFields({ ...fields, neededItem: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      >
                        <option value="Delivery address confirmation">
                          Delivery address confirmation
                        </option>
                        <option value="Phone number confirmation">Phone number confirmation</option>
                        <option value="Product variant / size choice">
                          Product variant / size choice
                        </option>
                        <option value="Document / verification">Document / verification</option>
                        <option value="Order decision">Order decision</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                        Response Deadline (optional)
                      </label>
                      <input
                        type="text"
                        value={fields.deadline || ''}
                        placeholder="e.g. Within 48 hours"
                        onChange={(e) => setFields({ ...fields, deadline: e.target.value })}
                        className="w-full h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                      Question / Details Needed
                    </label>
                    <textarea
                      rows={3}
                      value={fields.question || ''}
                      onChange={(e) => setFields({ ...fields, question: e.target.value })}
                      className="w-full rounded-md border border-[#CFCDC5] p-2.5 text-xs bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Personal Note */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-[#0E1116] mb-1">
                  <label htmlFor="order-update-note">Personal Note (optional, plain text)</label>
                  <span className="text-[#5B6470]">{note.length}/1000</span>
                </div>
                <textarea
                  id="order-update-note"
                  rows={2}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-md border border-[#CFCDC5] p-2.5 text-xs bg-white"
                />
              </div>

              {/* Attachments & Options */}
              <div className="grid sm:grid-cols-2 gap-4 border-t border-[#E3E1DA] pt-4">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#0E1116]">
                    <input
                      type="checkbox"
                      checked={attachOrderInvoicePdf}
                      onChange={(e) => setAttachOrderInvoicePdf(e.target.checked)}
                      className="h-4 w-4 accent-accent"
                    />
                    Attach Order Invoice (PDF)
                  </label>
                  <div>
                    <label className="block text-xs font-semibold text-[#0E1116] mb-1">
                      Attach Files (PDF, PNG, JPG · max 5 MB each)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                      multiple
                      onChange={(e) => void handleFileChange(e)}
                      className="text-xs"
                    />
                    {attachments.length > 0 && (
                      <ul className="mt-1.5 space-y-1 text-[11px] text-[#5B6470]">
                        {attachments.map((att, idx) => (
                          <li key={`${att.filename}-${idx}`} className="flex items-center gap-2">
                            <span>{att.filename}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAttachments(attachments.filter((_, i) => i !== idx))
                              }
                              className="text-error underline"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {suggestedNextStatus && (
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#0E1116]">
                      <input
                        type="checkbox"
                        checked={linkedStatusEnabled}
                        onChange={(e) => setLinkedStatusEnabled(e.target.checked)}
                        className="h-4 w-4 accent-accent"
                      />
                      Also update order status to{' '}
                      <span className="uppercase text-[#5D0261]">{suggestedNextStatus}</span> (no
                      duplicate email)
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#0E1116]">
                    <input
                      type="checkbox"
                      checked={copyToAdmin}
                      onChange={(e) => setCopyToAdmin(e.target.checked)}
                      className="h-4 w-4 accent-accent"
                    />
                    Send me a separate copy ([Copy])
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleGeneratePreview()}
                  disabled={loadingPreview}
                  className="h-10 px-5 rounded-md bg-accent text-white font-display font-bold text-xs uppercase tracking-wider hover:bg-accent-hover disabled:opacity-50"
                >
                  {loadingPreview ? 'Rendering Preview...' : 'Preview Email →'}
                </button>
              </div>
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setStep('compose')}
                  className="text-xs font-bold text-[#5D0261] underline"
                >
                  ← Edit Fields
                </button>
                <div className="flex items-center gap-1.5">
                  {(['desktop', 'mobile', 'text'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewMode(m)}
                      className={`h-8 px-3 rounded-md text-xs font-bold uppercase ${
                        previewMode === m
                          ? 'bg-[#0E1116] text-white'
                          : 'bg-paper text-[#5B6470] border border-[#E3E1DA]'
                      }`}
                    >
                      {m === 'mobile' ? 'Mobile 320px' : m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editable Subject */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-[#0E1116] mb-1">
                  <label htmlFor="preview-subject">Subject Line</label>
                  <span className="text-[#5B6470]">{subject.length}/160</span>
                </div>
                <div className="flex gap-2">
                  <input
                    id="preview-subject"
                    type="text"
                    maxLength={160}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="flex-1 h-9 rounded-md border border-[#CFCDC5] px-3 text-xs"
                  />
                  {subject.trim() !== preview.subject && (
                    <button
                      type="button"
                      onClick={() => void handleGeneratePreview(subject)}
                      className="h-9 px-3 rounded-md border border-accent text-accent text-xs font-bold"
                    >
                      Re-preview
                    </button>
                  )}
                </div>
              </div>

              {preview.blocks.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-error/40 bg-error/10 p-3 text-xs font-semibold text-error"
                >
                  {preview.blocks.join(' ')}
                </div>
              )}
              {preview.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                  {preview.warnings.join(' ')}
                </div>
              )}

              {/* Sandboxed Preview */}
              {previewMode === 'text' ? (
                <pre className="w-full max-h-[360px] overflow-auto rounded-xl border border-[#E3E1DA] bg-paper p-4 text-xs whitespace-pre-wrap font-mono">
                  {preview.text}
                </pre>
              ) : (
                <div className="flex justify-center bg-paper border border-[#E3E1DA] rounded-xl p-3">
                  <iframe
                    title="Branded email preview"
                    sandbox=""
                    srcDoc={preview.html}
                    className={`bg-white rounded-lg border border-[#E3E1DA] h-[380px] ${
                      previewMode === 'mobile' ? 'w-[320px]' : 'w-full'
                    }`}
                  />
                </div>
              )}

              {type === 'payment' && (
                <label className="flex items-center gap-2 text-xs font-bold text-[#0E1116]">
                  <input
                    type="checkbox"
                    checked={paymentChecked}
                    onChange={(e) => setPaymentChecked(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  I have checked the account details are correct.
                </label>
              )}

              <div className="rounded-xl border border-[#E3E1DA] bg-paper p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#0E1116]">
                  Send this <strong>{type}</strong> email to{' '}
                  <strong>
                    {order.customerName} &lt;{order.customerEmail}&gt;
                  </strong>{' '}
                  for order <strong>{order.reference}</strong>?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSend(true)}
                    disabled={sendingTest || sending}
                    className="h-10 px-4 rounded-md border border-[#0E1116] bg-white text-xs font-bold text-[#0E1116] hover:bg-paper disabled:opacity-50"
                  >
                    {sendingTest ? 'Sending Test...' : 'Send Test to Me'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSend(false)}
                    disabled={
                      sending ||
                      sendingTest ||
                      preview.blocks.length > 0 ||
                      subject.trim() !== preview.subject ||
                      (type === 'payment' && !paymentChecked)
                    }
                    className="h-10 px-5 rounded-md bg-accent text-white font-display font-bold text-xs uppercase tracking-wider hover:bg-accent-hover disabled:opacity-50"
                  >
                    {sending ? 'Sending...' : 'Confirm & Send'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
