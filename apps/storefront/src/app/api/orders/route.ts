import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import {
  createValidatedWholesaleOrderServer,
  listOrdersServer,
  notifyOrderParties,
  notifyOrderStatusCustomer,
  updateOrderStatusServer,
  type OrderStatus,
} from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'pending_payment',
  'paid',
  'processing',
  'shipped',
  'cancelled',
])

export async function GET() {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
  }
  try {
    const orders = await listOrdersServer()
    return NextResponse.json({ orders }, { headers: NO_STORE_HEADERS })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load orders.'
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await req.json()) as { id?: string; status?: OrderStatus }
    if (!body.id || !body.status || !VALID_ORDER_STATUSES.has(body.status)) {
      return NextResponse.json(
        { error: 'Valid order id and status are required.' },
        { status: 400 },
      )
    }
    const updated = await updateOrderStatusServer(body.id, body.status)
    if (!updated) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    }
    const notified = await notifyOrderStatusCustomer(updated)
    return NextResponse.json({ order: updated, notified })
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
}

interface OrderPayload {
  customerEmail?: string
  customerName?: string
  customerPhone?: string
  addressLine1?: string
  city?: string
  postcode?: string
  country?: string
  deliveryMethod?: 'standard' | 'express'
  paymentMethod?: 'bank_transfer' | 'crypto'
  items?: { productId: string; variant?: string; quantity: number }[]
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as OrderPayload

    if (!body.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail)) {
      return NextResponse.json({ error: 'Valid customer email is required.' }, { status: 400 })
    }
    if (!body.customerName || body.customerName.trim().length < 2) {
      return NextResponse.json({ error: 'Full name is required.' }, { status: 400 })
    }
    if (!body.customerPhone || body.customerPhone.trim().length < 6) {
      return NextResponse.json({ error: 'Valid phone number is required.' }, { status: 400 })
    }
    if (!body.addressLine1 || body.addressLine1.trim().length < 3) {
      return NextResponse.json({ error: 'Delivery street address is required.' }, { status: 400 })
    }
    if (!body.city || body.city.trim().length < 2) {
      return NextResponse.json({ error: 'Town or city is required.' }, { status: 400 })
    }
    if (!body.postcode || body.postcode.trim().length < 2) {
      return NextResponse.json({ error: 'Postcode / postal code is required.' }, { status: 400 })
    }

    const result = await createValidatedWholesaleOrderServer({
      customerEmail: body.customerEmail,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      addressLine1: body.addressLine1,
      city: body.city,
      postcode: body.postcode,
      country: body.country || 'GB',
      deliveryMethod: body.deliveryMethod === 'express' ? 'express' : 'standard',
      paymentMethod: body.paymentMethod === 'crypto' ? 'crypto' : 'bank_transfer',
      items: Array.isArray(body.items) ? body.items : [],
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    const notified = await notifyOrderParties(result.order)

    return NextResponse.json({ order: result.order, notified })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Order validation failed'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
