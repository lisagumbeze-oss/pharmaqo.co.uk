import { NextResponse } from 'next/server'
import { getProductByHandle, products } from '@/lib/data'
import { priceStorefrontCart, resolveVariantBasePriceMinor } from '@/lib/wholesale'
import { getWholesalePricingConfigServer } from '@/lib/wholesale-server'

interface QuoteRequestLine {
  productId: string
  variant?: string
  quantity: number
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { items?: QuoteRequestLine[] }
    const items = Array.isArray(body.items) ? body.items : []
    const config = await getWholesalePricingConfigServer()

    const normalized = items
      .filter((it) => it && typeof it.productId === 'string' && Number(it.quantity) > 0)
      .map((it) => {
        const prod = getProductByHandle(it.productId) || products.find((p) => p.id === it.productId)
        if (!prod) {
          throw new Error(`Unknown product: ${it.productId}`)
        }
        return {
          productId: prod.id,
          variantKey: it.variant || 'Standard',
          quantity: Math.max(1, Math.floor(Number(it.quantity))),
          variantPriceMinor: resolveVariantBasePriceMinor(prod, it.variant),
        }
      })

    const priced = priceStorefrontCart(normalized, config)
    return NextResponse.json({ quote: priced })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid quote request'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
