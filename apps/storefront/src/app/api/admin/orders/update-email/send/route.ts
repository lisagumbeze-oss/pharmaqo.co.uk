import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import { sendOrderUpdateServer, type OrderUpdateDraftInput } from '@/lib/order-updates'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await req.json()) as {
      previewId?: string
      isTestSend?: boolean
      input?: OrderUpdateDraftInput
    }

    if (!body?.previewId || !body?.input?.orderId || !body?.input?.type) {
      return NextResponse.json(
        { error: 'previewId and order update payload are required.' },
        { status: 400 },
      )
    }

    const result = await sendOrderUpdateServer({
      orderId: body.input.orderId,
      adminEmail: session.email,
      previewId: body.previewId,
      input: body.input,
      isTestSend: Boolean(body.isTestSend),
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode || 400 })
    }

    return NextResponse.json({
      ok: true,
      record: result.record,
      order: result.updatedOrder,
      copyResult: result.copyResult,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to send order update email.' }, { status: 400 })
  }
}
