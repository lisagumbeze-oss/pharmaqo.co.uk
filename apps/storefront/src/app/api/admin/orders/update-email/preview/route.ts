import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import {
  createPreviewToken,
  renderOrderUpdateEmail,
  type OrderUpdateDraftInput,
} from '@/lib/order-updates'
import { getOrderByIdServer } from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await req.json()) as OrderUpdateDraftInput
    if (!body?.orderId || !body?.type) {
      return NextResponse.json({ error: 'orderId and type are required.' }, { status: 400 })
    }

    const order = await getOrderByIdServer(body.orderId)
    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
    }

    const rendered = await renderOrderUpdateEmail({ order, input: body })
    const previewId = createPreviewToken({
      orderId: order.id,
      adminEmail: session.email,
      renderedHtmlHash: rendered.renderedHtmlHash,
    })

    return NextResponse.json({
      previewId,
      subject: rendered.template.subject,
      html: rendered.template.html,
      text: rendered.template.text,
      renderedHtmlHash: rendered.renderedHtmlHash,
      warnings: rendered.warnings,
      blocks: rendered.blocks,
      recipient: order.customerEmail,
      customerName: order.customerName,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to generate preview.' }, { status: 400 })
  }
}
