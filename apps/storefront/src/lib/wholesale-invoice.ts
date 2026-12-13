import { formatMinorCurrency } from '@pharmaqo/calculators'
import { brand } from './brand'
import type { Product } from './data'
import {
  getProductLineTotal,
  resolveVariantBasePriceMinor,
  type WholesalePricingConfig,
} from './wholesale'

export interface WholesaleInvoiceLine {
  productId: string
  handle: string
  productName: string
  category: string
  variant: string
  servingSize: string
  ingredients: string[]
  description: string
  specs: { key: string; value: string }[]
  quantity: number
  retailUnitPriceMinor: number
  unitPriceMinor: number
  discountPercent: number
  tierLabel: string
  lineTotalMinor: number
  lineSavingsMinor: number
}

export interface WholesaleInvoiceData {
  reference: string
  issuedAtIso: string
  currency: string
  locale: string
  customerName?: string
  companyName?: string
  customerEmail?: string
  notes?: string
  lines: WholesaleInvoiceLine[]
  skuCount: number
  totalUnits: number
  retailTotalMinor: number
  savingsMinor: number
  subtotalMinor: number
  vatMinor: number
  totalWithVatMinor: number
  cryptoDiscountMinor: number
  cryptoSubtotalMinor: number
  cryptoVatMinor: number
  cryptoTotalWithVatMinor: number
}

export interface InvoiceLineInput {
  product: Product
  variant?: string
  quantity: number
}

export function generateWholesaleInvoiceReference(): string {
  const now = new Date()
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const d = String(now.getUTCDate()).padStart(2, '0')
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `PQ-INV-${y}${m}${d}-${rand}`
}

export function buildWholesaleInvoiceData(params: {
  items: InvoiceLineInput[]
  config: WholesalePricingConfig
  reference?: string
  customerName?: string
  companyName?: string
  customerEmail?: string
  notes?: string
}): WholesaleInvoiceData {
  const { config } = params
  const lines: WholesaleInvoiceLine[] = []
  let totalUnits = 0
  let retailTotalMinor = 0
  let subtotalMinor = 0

  for (const entry of params.items) {
    const qty = Math.max(0, Math.floor(entry.quantity || 0))
    if (qty <= 0) continue

    const variant = (entry.variant || 'Standard').trim() || 'Standard'
    const baseMinor = resolveVariantBasePriceMinor(entry.product, variant)
    const pricedProduct: Product = { ...entry.product, price: baseMinor }
    const lineResult = getProductLineTotal(pricedProduct, qty, config)

    totalUnits += qty
    retailTotalMinor += lineResult.retailTotalMinor
    subtotalMinor += lineResult.lineTotalMinor

    lines.push({
      productId: entry.product.id,
      handle: entry.product.handle,
      productName: entry.product.name,
      category: entry.product.category,
      variant,
      servingSize: entry.product.servingSize || 'Standard',
      ingredients: entry.product.ingredients || [],
      description: (entry.product.description || '').replace(/\s+/g, ' ').trim(),
      specs: (entry.product.specs || [])
        .filter((s) => s && s.key && s.value && !/product name|manufacturer/i.test(s.key))
        .slice(0, 6)
        .map((s) => ({
          key: s.key.trim(),
          value: s.value.replace(/\s+/g, ' ').trim(),
        })),
      quantity: qty,
      retailUnitPriceMinor: lineResult.unitResult.effectiveRetailUnitPriceMinor,
      unitPriceMinor: lineResult.unitPriceMinor,
      discountPercent: lineResult.unitResult.effectiveDiscountPercent,
      tierLabel: lineResult.unitResult.isBulkApplied ? lineResult.unitResult.tier.label : 'Retail',
      lineTotalMinor: lineResult.lineTotalMinor,
      lineSavingsMinor: lineResult.savingsMinor,
    })
  }

  const savingsMinor = Math.max(0, retailTotalMinor - subtotalMinor)
  const vatMinor = Math.round(subtotalMinor * 0.2)
  const totalWithVatMinor = subtotalMinor + vatMinor
  const cryptoDiscountMinor = Math.round(subtotalMinor * 0.05)
  const cryptoSubtotalMinor = subtotalMinor - cryptoDiscountMinor
  const cryptoVatMinor = Math.round(cryptoSubtotalMinor * 0.2)
  const cryptoTotalWithVatMinor = cryptoSubtotalMinor + cryptoVatMinor

  return {
    reference: params.reference || generateWholesaleInvoiceReference(),
    issuedAtIso: new Date().toISOString(),
    currency: config.currency || brand.currency,
    locale: config.locale || brand.locale,
    ...(params.customerName ? { customerName: params.customerName.trim() } : {}),
    ...(params.companyName ? { companyName: params.companyName.trim() } : {}),
    ...(params.customerEmail ? { customerEmail: params.customerEmail.trim() } : {}),
    ...(params.notes ? { notes: params.notes.trim() } : {}),
    lines,
    skuCount: lines.length,
    totalUnits,
    retailTotalMinor,
    savingsMinor,
    subtotalMinor,
    vatMinor,
    totalWithVatMinor,
    cryptoDiscountMinor,
    cryptoSubtotalMinor,
    cryptoVatMinor,
    cryptoTotalWithVatMinor,
  }
}

export function formatInvoiceCurrency(minor: number, invoice: WholesaleInvoiceData): string {
  return formatMinorCurrency(minor, invoice.currency, invoice.locale)
}

export function formatInvoiceUkDate(isoString: string): string {
  try {
    return new Date(isoString).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/London',
    })
  } catch {
    return isoString.slice(0, 10)
  }
}

// ── Zero-Dependency Valid Binary PDF 1.4 Generator ────────────────────────────

const WIN_ANSI_MAP: Record<string, number> = {
  '£': 0xa3,
  '€': 0x80,
  '–': 0x96,
  '—': 0x97,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '·': 0xb7,
  '×': 0xd7,
  '©': 0xa9,
  '®': 0xae,
  '−': 0x2d, // standard ASCII hyphen-minus
}

function encodePdfTextLiteral(raw: string): string {
  const input = String(raw || '').replace(/[\r\n\t]+/g, ' ')
  let out = '('
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!
    const code = ch.charCodeAt(0)
    if (ch === '(' || ch === ')' || ch === '\\') {
      out += '\\' + ch
    } else if (code >= 0x20 && code <= 0x7e) {
      out += ch
    } else if (ch in WIN_ANSI_MAP) {
      const byteVal = WIN_ANSI_MAP[ch]!
      out += '\\' + byteVal.toString(8).padStart(3, '0')
    } else if (code >= 0xa0 && code <= 0xff) {
      out += '\\' + code.toString(8).padStart(3, '0')
    } else {
      out += '-'
    }
  }
  out += ')'
  return out
}

function estimateCharWidthPt(fontSize: number, bold: boolean): number {
  return fontSize * (bold ? 0.54 : 0.49)
}

function wrapTextLines(text: string, maxWidthPt: number, fontSize: number, bold = false): string[] {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return []
  const charW = estimateCharWidthPt(fontSize, bold)
  const maxChars = Math.max(12, Math.floor(maxWidthPt / charW))
  const words = clean.split(' ')
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    if (!current) {
      if (word.length <= maxChars) {
        current = word
      } else {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars))
        }
      }
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word
    } else {
      lines.push(current)
      if (word.length <= maxChars) {
        current = word
      } else {
        current = ''
        for (let i = 0; i < word.length; i += maxChars) {
          const chunk = word.slice(i, i + maxChars)
          if (i + maxChars >= word.length) {
            current = chunk
          } else {
            lines.push(chunk)
          }
        }
      }
    }
  }
  if (current) lines.push(current)
  return lines
}

function pdfSetFillRgb(r: number, g: number, b: number): string {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} rg`
}

function pdfSetStrokeRgb(r: number, g: number, b: number): string {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} RG`
}

function pdfText(
  text: string,
  x: number,
  y: number,
  size: number,
  font: 'F1' | 'F2',
  rgb: [number, number, number],
  alignRightWidth?: number,
): string {
  let drawX = x
  if (alignRightWidth !== undefined) {
    const cleanLen = String(text || '').length
    const estW = cleanLen * estimateCharWidthPt(size, font === 'F2')
    drawX = x + Math.max(0, alignRightWidth - estW)
  }
  return [
    'BT',
    `/${font} ${size.toFixed(1)} Tf`,
    pdfSetFillRgb(rgb[0], rgb[1], rgb[2]),
    `1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm`,
    `${encodePdfTextLiteral(text)} Tj`,
    'ET',
  ].join('\n')
}

export function buildWholesaleInvoicePdfBytes(invoice: WholesaleInvoiceData): Uint8Array {
  const PAGE_W = 595.28
  const PAGE_H = 841.89
  const MARGIN_X = 36
  const CONTENT_W = PAGE_W - MARGIN_X * 2
  const BOTTOM_SAFE_Y = 64

  const C_INK: [number, number, number] = [14, 17, 22]
  const C_ACCENT: [number, number, number] = [93, 2, 97]
  const C_TEAL: [number, number, number] = [25, 195, 166]
  const C_MUTED: [number, number, number] = [91, 100, 112]
  const C_BORDER: [number, number, number] = [227, 225, 218]
  const C_PAPER: [number, number, number] = [246, 245, 241]
  const C_WHITE: [number, number, number] = [255, 255, 255]
  const C_GRAY_LIGHT: [number, number, number] = [201, 205, 210]

  const pages: string[][] = []
  let cmds: string[] = []
  let y = PAGE_H

  const drawHeader = (isContinuation: boolean) => {
    // Top dark banner
    const headerH = isContinuation ? 56 : 86
    const headerBottomY = PAGE_H - headerH
    cmds.push(pdfSetFillRgb(...C_INK))
    cmds.push(`0 ${headerBottomY.toFixed(2)} ${PAGE_W.toFixed(2)} ${headerH.toFixed(2)} re f`)

    // Accent bottom strip on header
    cmds.push(pdfSetFillRgb(...C_ACCENT))
    cmds.push(`0 ${headerBottomY.toFixed(2)} ${PAGE_W.toFixed(2)} 4 re f`)

    if (!isContinuation) {
      cmds.push(pdfText('PHARMAQO LABS UK', MARGIN_X, PAGE_H - 30, 18, 'F2', C_WHITE))
      cmds.push(
        pdfText(
          `${brand.legalName} · Reg No. 14892019 · VAT GB389201842`,
          MARGIN_X,
          PAGE_H - 47,
          8.5,
          'F1',
          C_GRAY_LIGHT,
        ),
      )
      cmds.push(
        pdfText(`${brand.url} · ${brand.support.email}`, MARGIN_X, PAGE_H - 61, 8.5, 'F1', C_TEAL),
      )

      cmds.push(
        pdfText(
          'WHOLESALE PRO-FORMA INVOICE',
          MARGIN_X + 260,
          PAGE_H - 30,
          13,
          'F2',
          C_WHITE,
          CONTENT_W - 260,
        ),
      )
      cmds.push(
        pdfText(
          `Ref: ${invoice.reference}`,
          MARGIN_X + 260,
          PAGE_H - 47,
          9,
          'F2',
          C_TEAL,
          CONTENT_W - 260,
        ),
      )
      cmds.push(
        pdfText(
          `Issued: ${formatInvoiceUkDate(invoice.issuedAtIso)} UK`,
          MARGIN_X + 260,
          PAGE_H - 61,
          8.5,
          'F1',
          C_GRAY_LIGHT,
          CONTENT_W - 260,
        ),
      )
      y = headerBottomY - 18
    } else {
      cmds.push(
        pdfText(
          `PHARMAQO WHOLESALE INVOICE · ${invoice.reference} (continued)`,
          MARGIN_X,
          PAGE_H - 34,
          11,
          'F2',
          C_WHITE,
        ),
      )
      y = headerBottomY - 16
    }
  }

  const drawTableHeader = () => {
    const rowH = 22
    cmds.push(pdfSetFillRgb(...C_INK))
    cmds.push(`${MARGIN_X} ${(y - rowH).toFixed(2)} ${CONTENT_W.toFixed(2)} ${rowH} re f`)
    const textY = y - 14.5
    cmds.push(pdfText('#', MARGIN_X + 6, textY, 8, 'F2', C_WHITE))
    cmds.push(pdfText('PRODUCT, SKU & SPECIFICATIONS', MARGIN_X + 24, textY, 8, 'F2', C_WHITE))
    cmds.push(pdfText('SIZE / PACK', MARGIN_X + 265, textY, 8, 'F2', C_WHITE))
    cmds.push(pdfText('QTY', MARGIN_X + 332, textY, 8, 'F2', C_WHITE, 26))
    cmds.push(pdfText('RETAIL', MARGIN_X + 364, textY, 8, 'F2', C_WHITE, 46))
    cmds.push(pdfText('NET UNIT', MARGIN_X + 416, textY, 8, 'F2', C_WHITE, 50))
    cmds.push(pdfText('LINE TOTAL', MARGIN_X + 470, textY, 8, 'F2', C_TEAL, 49))
    y -= rowH
  }

  const startNewPage = (withTableHeader: boolean) => {
    if (cmds.length > 0) {
      pages.push(cmds)
      cmds = []
    }
    drawHeader(pages.length > 0)
    if (withTableHeader) {
      drawTableHeader()
    }
  }

  // Page 1 start
  drawHeader(false)

  // Buyer / Summary metadata band
  const hasBuyerInfo = Boolean(invoice.customerName || invoice.companyName || invoice.customerEmail)
  const metaBoxH = hasBuyerInfo ? 62 : 44
  cmds.push(pdfSetFillRgb(...C_PAPER))
  cmds.push(`${MARGIN_X} ${(y - metaBoxH).toFixed(2)} ${CONTENT_W.toFixed(2)} ${metaBoxH} re f`)
  cmds.push(pdfSetStrokeRgb(...C_BORDER))
  cmds.push(
    `0.8 w ${MARGIN_X} ${(y - metaBoxH).toFixed(2)} ${CONTENT_W.toFixed(2)} ${metaBoxH} re S`,
  )

  if (hasBuyerInfo) {
    const buyerLine =
      [invoice.companyName, invoice.customerName].filter(Boolean).join(' — ') || 'Wholesale Buyer'
    cmds.push(pdfText('PREPARED FOR:', MARGIN_X + 10, y - 16, 7.5, 'F2', C_MUTED))
    cmds.push(pdfText(buyerLine, MARGIN_X + 10, y - 29, 9.5, 'F2', C_INK))
    if (invoice.customerEmail) {
      cmds.push(pdfText(invoice.customerEmail, MARGIN_X + 10, y - 43, 8.5, 'F1', C_MUTED))
    }
  } else {
    cmds.push(pdfText('BULK QUOTE EXPORT:', MARGIN_X + 10, y - 16, 7.5, 'F2', C_MUTED))
    cmds.push(
      pdfText(
        'Wholesale Order Builder Selection (Pro-Forma)',
        MARGIN_X + 10,
        y - 30,
        9.5,
        'F2',
        C_INK,
      ),
    )
  }

  cmds.push(
    pdfText(
      `SKUs: ${invoice.skuCount} | Units: ${invoice.totalUnits} | Currency: ${invoice.currency}`,
      MARGIN_X + 260,
      y - 16,
      8.5,
      'F2',
      C_ACCENT,
      CONTENT_W - 270,
    ),
  )
  cmds.push(
    pdfText(
      `Subtotal (excl. VAT): ${formatInvoiceCurrency(invoice.subtotalMinor, invoice)} | Total incl. 20% VAT: ${formatInvoiceCurrency(invoice.totalWithVatMinor, invoice)}`,
      MARGIN_X + 260,
      y - 31,
      8.5,
      'F2',
      C_INK,
      CONTENT_W - 270,
    ),
  )
  if (invoice.notes) {
    cmds.push(
      pdfText(
        `Note: ${invoice.notes.slice(0, 75)}`,
        MARGIN_X + 260,
        y - 46,
        7.5,
        'F1',
        C_MUTED,
        CONTENT_W - 270,
      ),
    )
  }

  y -= metaBoxH + 14
  drawTableHeader()

  // Line items (selected products only)
  invoice.lines.forEach((line, idx) => {
    const nameLines = wrapTextLines(line.productName, 232, 9, true)
    const skuCatLine = `SKU: ${line.handle} | Category: ${line.category}`
    const specSummaryParts = [
      line.servingSize ? `Format/Strength: ${line.servingSize}` : '',
      ...line.specs.slice(0, 3).map((s) => `${s.key}: ${s.value}`),
    ].filter(Boolean)
    const specLines = wrapTextLines(specSummaryParts.join(' · '), 232, 7.2, false).slice(0, 3)
    const descLines = line.description
      ? wrapTextLines(line.description.slice(0, 220), 232, 7, false).slice(0, 2)
      : []

    const textBlockLines = nameLines.length + 1 + specLines.length + descLines.length
    const rowH = Math.max(38, 14 + textBlockLines * 10.5)

    if (y - rowH < BOTTOM_SAFE_Y) {
      startNewPage(true)
    }

    if (idx % 2 === 1) {
      cmds.push(pdfSetFillRgb(250, 249, 247))
      cmds.push(
        `${MARGIN_X} ${(y - rowH).toFixed(2)} ${CONTENT_W.toFixed(2)} ${rowH.toFixed(2)} re f`,
      )
    }

    let cy = y - 13
    cmds.push(pdfText(String(idx + 1), MARGIN_X + 6, cy, 8.5, 'F2', C_MUTED))

    for (const nl of nameLines) {
      cmds.push(pdfText(nl, MARGIN_X + 24, cy, 9, 'F2', C_INK))
      cy -= 10.5
    }
    cmds.push(pdfText(skuCatLine, MARGIN_X + 24, cy, 7.2, 'F1', C_ACCENT))
    cy -= 10

    for (const sl of specLines) {
      cmds.push(pdfText(sl, MARGIN_X + 24, cy, 7.2, 'F1', C_MUTED))
      cy -= 9.8
    }
    for (const dl of descLines) {
      cmds.push(pdfText(dl, MARGIN_X + 24, cy, 7, 'F1', [115, 122, 132]))
      cy -= 9.2
    }

    const rowTopY = y - 13
    const sizeText = wrapTextLines(`${line.variant}`, 62, 8, true)[0] || line.variant
    cmds.push(pdfText(sizeText, MARGIN_X + 265, rowTopY, 8, 'F2', C_INK))
    if (line.servingSize && line.servingSize !== line.variant) {
      const subSize = wrapTextLines(line.servingSize, 62, 6.8, false)[0] || ''
      if (subSize) cmds.push(pdfText(subSize, MARGIN_X + 265, rowTopY - 10, 6.8, 'F1', C_MUTED))
    }

    cmds.push(pdfText(String(line.quantity), MARGIN_X + 332, rowTopY, 8.5, 'F2', C_INK, 26))
    cmds.push(
      pdfText(
        formatInvoiceCurrency(line.retailUnitPriceMinor, invoice),
        MARGIN_X + 364,
        rowTopY,
        8,
        'F1',
        C_MUTED,
        46,
      ),
    )
    cmds.push(
      pdfText(
        formatInvoiceCurrency(line.unitPriceMinor, invoice),
        MARGIN_X + 416,
        rowTopY,
        8.5,
        'F2',
        C_INK,
        50,
      ),
    )
    if (line.discountPercent > 0) {
      cmds.push(
        pdfText(
          `${line.tierLabel} -${line.discountPercent}%`,
          MARGIN_X + 416,
          rowTopY - 10,
          7,
          'F2',
          C_ACCENT,
          50,
        ),
      )
    }

    cmds.push(
      pdfText(
        formatInvoiceCurrency(line.lineTotalMinor, invoice),
        MARGIN_X + 470,
        rowTopY,
        8.5,
        'F2',
        C_INK,
        49,
      ),
    )

    // Bottom divider
    cmds.push(pdfSetStrokeRgb(...C_BORDER))
    cmds.push(
      `0.5 w ${MARGIN_X} ${(y - rowH).toFixed(2)} m ${(MARGIN_X + CONTENT_W).toFixed(2)} ${(y - rowH).toFixed(2)} l S`,
    )
    y -= rowH
  })

  // Totals & Payment Summary Block
  const summaryBlockH = 195
  if (y - summaryBlockH < BOTTOM_SAFE_Y) {
    startNewPage(false)
  } else {
    y -= 16
  }

  // Left card: Delivery & Payment Instructions
  const leftW = 278
  const rightW = CONTENT_W - leftW - 14
  const cardH = 152

  cmds.push(pdfSetFillRgb(...C_PAPER))
  cmds.push(`${MARGIN_X} ${(y - cardH).toFixed(2)} ${leftW} ${cardH} re f`)
  cmds.push(pdfSetStrokeRgb(...C_BORDER))
  cmds.push(`0.8 w ${MARGIN_X} ${(y - cardH).toFixed(2)} ${leftW} ${cardH} re S`)

  cmds.push(pdfText('DELIVERY & SETTLEMENT OPTIONS', MARGIN_X + 12, y - 18, 8.5, 'F2', C_ACCENT))
  const infoLines = [
    '• UK Royal Mail Tracked 48: £15.00 (2-3 business days)',
    '• UK DPD Next Day Priority: £30.00 (dispatch before 2 pm)',
    '• DPD Europe Tracked / Air: £25.00 - £45.00',
    '• International Tracked / DHL Express: £35.00 - £60.00',
    '• Bank Transfer: Proceed to Checkout & message WhatsApp link',
    '• Crypto (BTC/USDT/USDC): Extra 5% off subtotal at checkout',
    `  Est. Total w/ 5% Crypto Discount: ${formatInvoiceCurrency(invoice.cryptoTotalWithVatMinor, invoice)} (incl. VAT)`,
    `• Support: ${brand.support.email} | https://pharmaqo.co.uk`,
  ]
  let infoY = y - 34
  for (const il of infoLines) {
    cmds.push(pdfText(il, MARGIN_X + 12, infoY, 7.6, 'F1', C_INK))
    infoY -= 13.5
  }

  // Right card: Totals breakdown
  const rightX = MARGIN_X + leftW + 14
  cmds.push(pdfSetFillRgb(...C_WHITE))
  cmds.push(`${rightX} ${(y - cardH).toFixed(2)} ${rightW} ${cardH} re f`)
  cmds.push(pdfSetStrokeRgb(...C_INK))
  cmds.push(`1 w ${rightX} ${(y - cardH).toFixed(2)} ${rightW} ${cardH} re S`)

  cmds.push(pdfText('INVOICE TOTALS (GBP)', rightX + 12, y - 18, 9, 'F2', C_INK))
  const drawTotalRow = (
    label: string,
    val: string,
    rowY: number,
    bold = false,
    color: [number, number, number] = C_INK,
    size = 8.5,
  ) => {
    cmds.push(pdfText(label, rightX + 12, rowY, size, bold ? 'F2' : 'F1', color))
    cmds.push(pdfText(val, rightX + 12, rowY, size, bold ? 'F2' : 'F1', color, rightW - 24))
  }

  drawTotalRow(
    'Retail Value (excl. VAT)',
    formatInvoiceCurrency(invoice.retailTotalMinor, invoice),
    y - 36,
    false,
    C_MUTED,
  )
  drawTotalRow(
    'Wholesale Tier Savings',
    invoice.savingsMinor > 0 ? `-${formatInvoiceCurrency(invoice.savingsMinor, invoice)}` : '£0.00',
    y - 52,
    true,
    C_ACCENT,
  )
  drawTotalRow(
    'Order Subtotal (excl. VAT)',
    formatInvoiceCurrency(invoice.subtotalMinor, invoice),
    y - 70,
    true,
    C_INK,
    9,
  )
  drawTotalRow(
    'UK VAT (20%)',
    formatInvoiceCurrency(invoice.vatMinor, invoice),
    y - 86,
    false,
    C_MUTED,
  )
  drawTotalRow('Delivery', 'Calculated at checkout', y - 102, false, C_MUTED, 7.8)

  cmds.push(pdfSetFillRgb(...C_INK))
  cmds.push(`${rightX} ${(y - cardH).toFixed(2)} ${rightW} 32 re f`)
  cmds.push(pdfText('TOTAL (INCL. 20% VAT)', rightX + 12, y - 140, 8.5, 'F2', C_TEAL))
  cmds.push(
    pdfText(
      formatInvoiceCurrency(invoice.totalWithVatMinor, invoice),
      rightX + 12,
      y - 141,
      12.5,
      'F2',
      C_WHITE,
      rightW - 24,
    ),
  )

  pages.push(cmds)

  // Add consistent page footer onto every page
  const totalPages = pages.length
  const pageContents = pages.map((pageCmds, i) => {
    const footerCmds = [
      pdfSetStrokeRgb(...C_BORDER),
      `0.6 w ${MARGIN_X} 38 m ${(PAGE_W - MARGIN_X).toFixed(2)} 38 l S`,
      pdfText(
        `${brand.legalName} · Wholesale Pro-Forma ${invoice.reference} · Valid for 7 days subject to UK stock availability`,
        MARGIN_X,
        24,
        7.5,
        'F1',
        C_MUTED,
      ),
      pdfText(
        `Page ${i + 1} of ${totalPages}`,
        MARGIN_X + CONTENT_W - 80,
        24,
        7.5,
        'F2',
        C_INK,
        80,
      ),
    ]
    return [...pageCmds, ...footerCmds].join('\n')
  })

  // Assemble PDF objects:
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5..N: Page + Content pairs
  const objects: string[] = []
  const pageObjIds: number[] = []

  // Reserve indices 1..4
  objects.push('') // 1 Catalog
  objects.push('') // 2 Pages
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`) // 3 F1
  objects.push(
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`,
  ) // 4 F2

  for (const streamBody of pageContents) {
    const pageObjId = objects.length + 1
    const contentObjId = objects.length + 2
    pageObjIds.push(pageObjId)

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    )
    objects.push(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`)
  }

  objects[0] = `<< /Type /Catalog /Pages 2 0 R >>`
  objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`

  let pdfStr = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdfStr.length)
    pdfStr += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }

  const xrefOffset = pdfStr.length
  pdfStr += `xref\n0 ${objects.length + 1}\n`
  pdfStr += `0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

  const bytes = new Uint8Array(pdfStr.length)
  for (let i = 0; i < pdfStr.length; i++) {
    bytes[i] = pdfStr.charCodeAt(i) & 0xff
  }
  return bytes
}
