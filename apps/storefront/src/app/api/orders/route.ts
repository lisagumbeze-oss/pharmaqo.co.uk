import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import { signOrderContactToken } from '@/lib/contact-channels-server'
import {
  createValidatedWholesaleOrderServer,
  deleteOrderServer,
  listOrdersServer,
  notifyOrderParties,
  notifyOrderStatusCustomer,
  updateOrderServer,
  type OrderStatus,
  type UpdateOrderInput,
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
    const body = (await req.json()) as UpdateOrderInput & {
      id?: string
      notifyCustomer?: boolean
    }
    if (!body.id) {
      return NextResponse.json({ error: 'Valid order id is required.' }, { status: 400 })
    }
    if (body.status !== undefined && !VALID_ORDER_STATUSES.has(body.status)) {
      return NextResponse.json({ error: 'Invalid order status.' }, { status: 400 })
    }
    if (
      body.customerEmail !== undefined &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail.trim())
    ) {
      return NextResponse.json({ error: 'Valid customer email is required.' }, { status: 400 })
    }
    if (body.customerName !== undefined && body.customerName.trim().length < 2) {
      return NextResponse.json({ error: 'Customer name is required.' }, { status: 400 })
    }

    const result = await updateOrderServer(body.id, {
      status: body.status,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      addressLine1: body.addressLine1,
      city: body.city,
      postcode: body.postcode,
      country: body.country,
      deliveryMethod: body.deliveryMethod,
      paymentMethod: body.paymentMethod,
      items: body.items,
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.notFound ? 404 : 400 })
    }

    const shouldNotify = body.notifyCustomer !== false && result.statusChanged
    const notified = shouldNotify ? await notifyOrderStatusCustomer(result.order) : null
    return NextResponse.json({ order: result.order, notified })
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
}

export async function DELETE(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const url = new URL(req.url)
    let id = url.searchParams.get('id') || ''
    if (!id) {
      const body = (await req.json().catch(() => ({}))) as { id?: string }
      id = body.id || ''
    }
    if (!id) {
      return NextResponse.json({ error: 'Order id is required.' }, { status: 400 })
    }
    const deleted = await deleteOrderServer(id)
    if (!deleted) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    }
    return NextResponse.json({ deleted: true, id })
  } catch {
    return NextResponse.json({ error: 'Failed to delete order.' }, { status: 500 })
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
  socialProofOptOut?: boolean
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
      socialProofOptOut: Boolean(body.socialProofOptOut),
      items: Array.isArray(body.items) ? body.items : [],
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    const notified = await notifyOrderParties(result.order)
    const contactOrderToken = signOrderContactToken(result.order.reference)

    return NextResponse.json({ order: result.order, notified, contactOrderToken })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Order validation failed'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
