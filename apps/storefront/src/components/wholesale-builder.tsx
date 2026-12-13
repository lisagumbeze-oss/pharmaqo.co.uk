'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Download, Mail, ShoppingBag } from 'lucide-react'
import { useCart } from '@/context/cart-context'
import { categories, products } from '@/lib/data'
import {
  formatWholesalePrice,
  getProductLineTotal,
  getProductNextTier,
  isWholesaleProduct,
  resolveVariantBasePriceMinor,
  STOREFRONT_SIZES,
} from '@/lib/wholesale'
import { buildWholesaleInvoiceData, buildWholesaleInvoicePdfBytes } from '@/lib/wholesale-invoice'
import { TubGraphic } from '@pharmaqo/ui'

export default function BulkOrderBuilder() {
  const router = useRouter()
  const { addManyItems, itemCount, wholesaleConfig } = useCart()
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string>('all')
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [variants, setVariants] = useState<Record<string, string>>({})
  const [showCsvPanel, setShowCsvPanel] = useState(false)
  const [csvInput, setCsvInput] = useState('')
  const [csvMessage, setCsvMessage] = useState<string | null>(null)
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null)
  const [invoiceFeedback, setInvoiceFeedback] = useState<string | null>(null)
  const [showEmailPanel, setShowEmailPanel] = useState(false)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [buyerName, setBuyerName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [invoiceNotes, setInvoiceNotes] = useState('')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const eligibleProducts = useMemo(
    () => products.filter((p) => isWholesaleProduct(p, wholesaleConfig)),
    [wholesaleConfig],
  )

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return eligibleProducts.filter((p) => {
      if (activeCategory !== 'all' && p.categorySlug !== activeCategory) {
        return false
      }
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.handle.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.servingSize.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [eligibleProducts, activeCategory, search])

  const setProductQty = (id: string, rawQty: number, stock?: number | null) => {
    const clean = Math.max(0, Math.floor(rawQty))
    const capped = typeof stock === 'number' && stock > 0 ? Math.min(stock, clean) : clean
    setQuantities((prev) => {
      if (capped === 0) {
        const copy = { ...prev }
        delete copy[id]
        return copy
      }
      return { ...prev, [id]: capped }
    })
  }

  const setProductVariant = (id: string, variant: string) => {
    setVariants((prev) => ({ ...prev, [id]: variant }))
  }

  const summary = useMemo(() => {
    let totalUnits = 0
    let retailTotalMinor = 0
    let discountedTotalMinor = 0
    const selectedLines: {
      product: (typeof products)[number]
      variant: string
      quantity: number
      baseMinor: number
      line: ReturnType<typeof getProductLineTotal>
    }[] = []

    for (const product of products) {
      const qty = quantities[product.id] || 0
      if (qty <= 0) continue
      const variant = variants[product.id] || 'Standard'
      const baseMinor = resolveVariantBasePriceMinor(product, variant)
      const pricedProd = { ...product, price: baseMinor }
      const line = getProductLineTotal(pricedProd, qty, wholesaleConfig)
      totalUnits += qty
      retailTotalMinor += line.retailTotalMinor
      discountedTotalMinor += line.lineTotalMinor
      selectedLines.push({ product, variant, quantity: qty, baseMinor, line })
    }

    const vatMinor = Math.round(discountedTotalMinor * 0.2)
    const totalWithVatMinor = discountedTotalMinor + vatMinor

    return {
      totalUnits,
      skuCount: selectedLines.length,
      retailTotalMinor,
      discountedTotalMinor,
      vatMinor,
      totalWithVatMinor,
      savingsMinor: Math.max(0, retailTotalMinor - discountedTotalMinor),
      selectedLines,
    }
  }, [quantities, variants, wholesaleConfig])

  const handleApplyCsv = () => {
    const lines = csvInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    let matched = 0
    let unmatched = 0
    const nextMap = { ...quantities }

    for (const line of lines) {
      const parts = line.split(/[,\t;]+/).map((s) => s.trim())
      if (parts.length < 2) {
        unmatched++
        continue
      }
      const skuRaw = parts[0]!.toLowerCase()
      const qtyRaw = Number.parseInt(parts[1]!, 10)
      if (!Number.isFinite(qtyRaw) || qtyRaw <= 0) {
        unmatched++
        continue
      }
      const found = products.find(
        (p) =>
          p.handle.toLowerCase() === skuRaw ||
          p.id.toLowerCase() === skuRaw ||
          p.name.toLowerCase() === skuRaw,
      )
      if (!found) {
        unmatched++
        continue
      }
      nextMap[found.id] = (nextMap[found.id] || 0) + qtyRaw
      matched++
    }

    setQuantities(nextMap)
    setCsvMessage(
      matched > 0
        ? `Loaded ${matched} SKU(s)${unmatched > 0 ? ` (${unmatched} skipped)` : ''}.`
        : 'No matching SKUs found. Use format: product-handle,quantity (one per line).',
    )
  }

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setCsvInput(text)
    setCsvMessage('CSV loaded — click "Apply SKU Quantities" to populate your order.')
  }

  const handleAddAllToCart = () => {
    if (summary.selectedLines.length === 0) return
    addManyItems(
      summary.selectedLines.map(({ product, variant, quantity, baseMinor, line }) => ({
        id: product.id,
        name: product.name,
        variant,
        price: line.unitPriceMinor,
        baseUnitPrice: baseMinor,
        quantity,
        image: product.image,
      })),
    )
    setAddedFeedback(
      `Added ${summary.totalUnits} units across ${summary.skuCount} product(s) to your basket.`,
    )
    setQuantities({})
  }

  const handleDownloadInvoice = () => {
    if (summary.selectedLines.length === 0) return
    setInvoiceFeedback(null)
    const invoice = buildWholesaleInvoiceData({
      items: summary.selectedLines.map(({ product, variant, quantity }) => ({
        product,
        variant,
        quantity,
      })),
      config: wholesaleConfig,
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
    if (summary.selectedLines.length === 0 || sendingEmail) return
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
          items: summary.selectedLines.map(({ product, variant, quantity }) => ({
            productId: product.id,
            variant,
            quantity,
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

  const handleProceedToCheckout = () => {
    if (summary.selectedLines.length > 0) {
      addManyItems(
        summary.selectedLines.map(({ product, variant, quantity, baseMinor, line }) => ({
          id: product.id,
          name: product.name,
          variant,
          price: line.unitPriceMinor,
          baseUnitPrice: baseMinor,
          quantity,
          image: product.image,
        })),
      )
      setQuantities({})
    }
    router.push('/checkout')
  }

  return (
    <div id="bulk-order-builder" className="scroll-mt-24 flex flex-col gap-6">
      {/* Toolbar */}
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-1 flex-wrap gap-3">
            <label htmlFor="bulk-search" className="sr-only">
              Search bulk catalog
            </label>
            <input
              id="bulk-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name, compound, or SKU handle..."
              className="flex-1 min-w-[220px] h-11 rounded-md border border-[#CFCDC5] bg-white px-3.5 text-sm text-[#0E1116] focus:border-accent focus:outline-none"
            />

            <label htmlFor="bulk-category" className="sr-only">
              Filter by category
            </label>
            <select
              id="bulk-category"
              value={activeCategory}
              onChange={(e) => setActiveCategory(e.target.value)}
              className="h-11 rounded-md border border-[#CFCDC5] bg-white px-3 text-sm text-[#0E1116] focus:border-accent focus:outline-none"
            >
              <option value="all">All categories ({eligibleProducts.length})</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name} ({cat.productCount})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCsvPanel((prev) => !prev)}
              className="min-h-[44px] px-4 rounded-md border border-[#0E1116] bg-white text-xs font-display font-bold uppercase tracking-wider text-[#0E1116] hover:bg-paper transition-colors"
            >
              {showCsvPanel ? 'Hide CSV / Quick-Paste' : 'CSV / Paste-SKU Quick Add'}
            </button>
            {summary.totalUnits > 0 && (
              <button
                type="button"
                onClick={() => setQuantities({})}
                className="min-h-[44px] px-4 rounded-md border border-[#CFCDC5] text-xs font-semibold text-[#5B6470] hover:text-error"
              >
                Clear quantities
              </button>
            )}
          </div>
        </div>

        {/* CSV / Paste SKU Panel */}
        {showCsvPanel && (
          <div className="border-t border-[#E3E1DA] pt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#3D4650]">
                Paste lines as <code className="bg-paper px-1.5 py-0.5 rounded">handle,qty</code>{' '}
                (e.g.{' '}
                <code className="bg-paper px-1.5 py-0.5 rounded">anavar-10mg-pharmaqo-labs,20</code>
                ) or upload a CSV file:
              </p>
              <label className="inline-flex items-center min-h-[36px] px-3 rounded border border-[#CFCDC5] bg-paper text-xs font-semibold cursor-pointer hover:border-accent">
                Upload .csv
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleCsvFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
            <label htmlFor="csv-paste-area" className="sr-only">
              Paste SKU and quantity list
            </label>
            <textarea
              id="csv-paste-area"
              rows={3}
              value={csvInput}
              onChange={(e) => setCsvInput(e.target.value)}
              placeholder={
                'testosterone-e-300-test-e-pharmaqo-labs,10\nanavar-10mg-pharmaqo-labs,50'
              }
              className="w-full rounded-md border border-[#CFCDC5] bg-paper/40 p-3 text-xs font-mono focus:border-accent focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleApplyCsv}
                className="min-h-[44px] px-5 rounded-md bg-[#0E1116] text-[#F6F5F1] font-display text-xs font-bold uppercase tracking-wider hover:bg-black"
              >
                Apply SKU Quantities
              </button>
              {csvMessage && (
                <span className="text-xs font-semibold text-[#5D0261]">{csvMessage}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Grid: Table/Cards + Running Summary */}
      <div className="grid gap-6 lg:grid-cols-3 items-start">
        <div className="lg:col-span-2 flex flex-col gap-3">
          {/* Desktop Semantic Table */}
          <div className="hidden md:block bg-white border border-[#E3E1DA] rounded-2xl overflow-hidden shadow-sm">
            <div className="max-h-[680px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[#0E1116] text-[#F6F5F1] font-display uppercase tracking-wider">
                  <tr>
                    <th scope="col" className="px-4 py-3.5">
                      Product
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Quantity
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Unit Price
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Tier
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Line Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E1DA]">
                  {filteredProducts.map((product) => {
                    const qty = quantities[product.id] || 0
                    const selectedVariant = variants[product.id] || 'Standard'
                    const baseMinor = resolveVariantBasePriceMinor(product, selectedVariant)
                    const pricedProd = { ...product, price: baseMinor }
                    const effectiveQty = qty > 0 ? qty : 1
                    const line = getProductLineTotal(pricedProd, effectiveQty, wholesaleConfig)
                    const nextTier = getProductNextTier(pricedProd, effectiveQty, wholesaleConfig)
                    return (
                      <tr
                        key={product.id}
                        className={qty > 0 ? 'bg-[#F5EAF8]/50' : 'hover:bg-paper/40'}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-11 w-11 rounded bg-[#ECEAE4] flex items-center justify-center shrink-0 overflow-hidden p-1">
                              {product.image ? (
                                <Image
                                  src={product.image}
                                  alt={product.name}
                                  width={40}
                                  height={40}
                                  loading="lazy"
                                  className="max-h-full max-w-full w-auto h-auto object-contain"
                                />
                              ) : (
                                <TubGraphic size="sm" tubColor="#2B3440" className="h-8" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <Link
                                href={`/product/${product.handle}`}
                                className="font-semibold text-sm text-[#0E1116] hover:text-accent block truncate max-w-[230px]"
                              >
                                {product.name}
                              </Link>
                              <span className="text-[11px] text-[#5B6470] block truncate max-w-[230px]">
                                {product.category} · {product.servingSize}
                              </span>
                              <div className="mt-1 flex items-center gap-1.5">
                                <label
                                  htmlFor={`size-desktop-${product.id}`}
                                  className="text-[10px] font-bold uppercase text-[#5B6470]"
                                >
                                  Size:
                                </label>
                                <select
                                  id={`size-desktop-${product.id}`}
                                  value={selectedVariant}
                                  onChange={(e) => setProductVariant(product.id, e.target.value)}
                                  className="h-6 rounded border border-[#CFCDC5] bg-white px-1.5 text-[11px] font-semibold text-[#0E1116] focus:border-accent focus:outline-none"
                                >
                                  {STOREFRONT_SIZES.map((sz) => (
                                    <option key={sz.label} value={sz.label}>
                                      {sz.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <label htmlFor={`qty-desktop-${product.id}`} className="sr-only">
                              Quantity for {product.name}
                            </label>
                            <input
                              id={`qty-desktop-${product.id}`}
                              type="number"
                              min={0}
                              step={1}
                              inputMode="numeric"
                              value={qty === 0 ? '' : qty}
                              placeholder="0"
                              onChange={(e) =>
                                setProductQty(
                                  product.id,
                                  Number.parseInt(e.target.value, 10) || 0,
                                  product.stock,
                                )
                              }
                              className="w-20 h-11 rounded border border-[#CFCDC5] bg-white px-2 text-center text-sm font-bold text-[#0E1116] focus:border-accent focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setProductQty(product.id, wholesaleConfig.moq, product.stock)
                              }
                              title={`Set to ${wholesaleConfig.moq} units`}
                              className="min-h-[44px] px-2 rounded border border-[#E3E1DA] bg-paper text-[11px] font-bold text-[#0E1116] hover:border-accent"
                            >
                              {wholesaleConfig.moq}
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-sm text-[#0E1116]">
                            {formatWholesalePrice(line.unitPriceMinor, wholesaleConfig)}
                          </div>
                          {qty > 0 && line.unitResult.isBulkApplied && (
                            <div className="text-[11px] text-[#5B6470] line-through">
                              {formatWholesalePrice(baseMinor, wholesaleConfig)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {qty > 0 && line.unitResult.isBulkApplied ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full bg-[#F5EAF8] text-[#5D0261] font-bold">
                              {line.unitResult.tier.label} (−
                              {line.unitResult.effectiveDiscountPercent}%)
                            </span>
                          ) : nextTier ? (
                            <span className="text-[#5B6470]">
                              {nextTier.nextTier.minQty}+ saves{' '}
                              {nextTier.nextTier.effectiveDiscountPercent}%
                            </span>
                          ) : (
                            <span className="text-[#5B6470]">Retail</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-sm text-[#0E1116]">
                          {qty > 0
                            ? formatWholesalePrice(line.lineTotalMinor, wholesaleConfig)
                            : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards (< md) */}
          <div className="flex flex-col gap-3 md:hidden">
            {filteredProducts.map((product) => {
              const qty = quantities[product.id] || 0
              const selectedVariant = variants[product.id] || 'Standard'
              const baseMinor = resolveVariantBasePriceMinor(product, selectedVariant)
              const pricedProd = { ...product, price: baseMinor }
              const line = getProductLineTotal(pricedProd, Math.max(1, qty), wholesaleConfig)
              return (
                <div
                  key={product.id}
                  className={`bg-white border rounded-xl p-4 flex flex-col gap-3 ${
                    qty > 0 ? 'border-accent bg-[#F5EAF8]/30' : 'border-[#E3E1DA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/product/${product.handle}`}
                        className="font-semibold text-sm text-[#0E1116]"
                      >
                        {product.name}
                      </Link>
                      <p className="text-[11px] text-[#5B6470]">
                        {product.category} · {product.servingSize}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <label
                          htmlFor={`size-mobile-${product.id}`}
                          className="text-[10px] font-bold uppercase text-[#5B6470]"
                        >
                          Size:
                        </label>
                        <select
                          id={`size-mobile-${product.id}`}
                          value={selectedVariant}
                          onChange={(e) => setProductVariant(product.id, e.target.value)}
                          className="h-7 rounded border border-[#CFCDC5] bg-white px-2 text-xs font-semibold text-[#0E1116]"
                        >
                          {STOREFRONT_SIZES.map((sz) => (
                            <option key={sz.label} value={sz.label}>
                              {sz.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <span className="font-bold text-sm text-[#0E1116] shrink-0">
                      {formatWholesalePrice(line.unitPriceMinor, wholesaleConfig)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <label htmlFor={`qty-mobile-${product.id}`} className="sr-only">
                        Quantity for {product.name}
                      </label>
                      <input
                        id={`qty-mobile-${product.id}`}
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={qty === 0 ? '' : qty}
                        placeholder="0"
                        onChange={(e) =>
                          setProductQty(
                            product.id,
                            Number.parseInt(e.target.value, 10) || 0,
                            product.stock,
                          )
                        }
                        className="w-20 h-11 rounded border border-[#CFCDC5] bg-white px-2 text-center text-sm font-bold text-[#0E1116]"
                      />
                      {[10, 50].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setProductQty(product.id, preset, product.stock)}
                          className="min-h-[44px] px-3 rounded border border-[#E3E1DA] bg-paper text-xs font-bold text-[#0E1116]"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="text-right">
                      {qty > 0 ? (
                        <>
                          <div className="text-sm font-bold text-[#0E1116]">
                            {formatWholesalePrice(line.lineTotalMinor, wholesaleConfig)}
                          </div>
                          {line.unitResult.isBulkApplied && (
                            <div className="text-[11px] font-semibold text-[#5D0261]">
                              Save {line.unitResult.effectiveDiscountPercent}%
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-[#5B6470]">Set qty</span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Running Bulk Order Summary */}
        <aside
          aria-live="polite"
          className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm lg:sticky lg:top-24 flex flex-col gap-4"
        >
          <h3 className="font-display font-bold text-xl uppercase tracking-wider text-[#0E1116]">
            Bulk Order Summary
          </h3>

          {summary.selectedLines.length > 0 && (
            <div className="rounded-xl border border-[#E3E1DA] bg-paper/50 p-3 max-h-48 overflow-y-auto space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5B6470]">
                Selected Products ({summary.skuCount})
              </div>
              {summary.selectedLines.map(({ product, variant, quantity, line }) => (
                <div
                  key={product.id}
                  className="flex items-start justify-between gap-2 text-[11px] border-t border-[#E3E1DA] pt-1.5"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0E1116] truncate">{product.name}</div>
                    <div className="text-[#5B6470]">
                      {variant} · {quantity} ×{' '}
                      {formatWholesalePrice(line.unitPriceMinor, wholesaleConfig)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-bold text-[#0E1116]">
                      {formatWholesalePrice(line.lineTotalMinor, wholesaleConfig)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setProductQty(product.id, 0)}
                      aria-label={`Remove ${product.name}`}
                      className="text-[#5B6470] hover:text-error px-1 font-bold"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 text-xs text-[#5B6470] border-b border-[#E3E1DA] pb-4">
            <div className="flex justify-between">
              <span>Selected SKUs</span>
              <span className="font-bold text-[#0E1116]">{summary.skuCount}</span>
            </div>
            <div className="flex justify-between">
              <span>Total units</span>
              <span className="font-bold text-[#0E1116]">{summary.totalUnits}</span>
            </div>
            <div className="flex justify-between">
              <span>Retail value</span>
              <span className="font-medium text-[#0E1116]">
                {formatWholesalePrice(summary.retailTotalMinor, wholesaleConfig)}
              </span>
            </div>
            <div className="flex justify-between text-[#5D0261] font-semibold">
              <span>Tier savings</span>
              <span>−{formatWholesalePrice(summary.savingsMinor, wholesaleConfig)}</span>
            </div>
            <div className="flex justify-between">
              <span>Order Subtotal (excl. VAT)</span>
              <span className="font-bold text-[#0E1116]">
                {formatWholesalePrice(summary.discountedTotalMinor, wholesaleConfig)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>UK VAT (20%)</span>
              <span className="font-semibold text-[#0E1116]">
                {formatWholesalePrice(summary.vatMinor, wholesaleConfig)}
              </span>
            </div>
          </div>

          <div className="flex justify-between items-baseline">
            <span className="font-display font-bold text-base uppercase text-[#0E1116]">
              Est. Total (incl. VAT)
            </span>
            <span className="font-display font-bold text-2xl text-[#0E1116]">
              {formatWholesalePrice(summary.totalWithVatMinor, wholesaleConfig)}
            </span>
          </div>

          {/* Pre-checkout Actions: Add to Cart, Download your invoice, Email invoice, Checkout */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleAddAllToCart}
              disabled={summary.selectedLines.length === 0}
              className="w-full min-h-[46px] px-4 rounded-md border border-[#0E1116] bg-white text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider hover:bg-paper transition-colors disabled:opacity-45 flex items-center justify-center gap-2"
            >
              <ShoppingBag size={15} aria-hidden="true" />
              Add all to cart ({summary.totalUnits} units)
            </button>

            <button
              type="button"
              onClick={handleDownloadInvoice}
              disabled={summary.selectedLines.length === 0}
              className="w-full min-h-[48px] px-4 rounded-md bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider hover:bg-black transition-colors shadow-sm disabled:opacity-45 flex items-center justify-center gap-2"
            >
              <Download size={15} aria-hidden="true" />
              Download your invoice
            </button>

            <button
              type="button"
              onClick={() => setShowEmailPanel((prev) => !prev)}
              disabled={summary.selectedLines.length === 0}
              className="w-full min-h-[44px] px-4 rounded-md border border-[#5D0261]/40 bg-[#F5EAF8] text-[#5D0261] font-display font-bold text-xs uppercase tracking-wider hover:bg-[#5D0261] hover:text-white transition-colors disabled:opacity-45 flex items-center justify-center gap-2"
            >
              <Mail size={15} aria-hidden="true" />
              {showEmailPanel ? 'Hide Email Invoice Form' : 'Send invoice via email'}
            </button>

            {showEmailPanel && summary.selectedLines.length > 0 && (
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

            <button
              type="button"
              onClick={handleProceedToCheckout}
              disabled={summary.selectedLines.length === 0 && itemCount === 0}
              className="w-full min-h-[52px] px-4 rounded-md bg-accent text-white font-display font-bold text-sm uppercase tracking-wider hover:bg-accent-hover transition-colors shadow-sm disabled:opacity-45"
            >
              {summary.selectedLines.length > 0
                ? `Checkout (${summary.totalUnits} units)`
                : `Checkout (${itemCount} in cart)`}
            </button>
          </div>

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

          {addedFeedback && (
            <p className="text-xs font-semibold text-[#5D0261] bg-[#F5EAF8] rounded-md p-3">
              ✓ {addedFeedback}
            </p>
          )}

          <p className="text-[11px] text-[#5B6470] leading-relaxed">
            Invoices include only your selected products with sizes, specifications, tier savings
            &amp; 20% UK VAT. Delivery and 5% Crypto discount apply at Checkout.
          </p>
        </aside>
      </div>
    </div>
  )
}
