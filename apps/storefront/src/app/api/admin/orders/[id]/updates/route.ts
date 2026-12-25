import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import { listOrderUpdatesTimelineServer } from '@/lib/order-updates'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'Order id is required.' }, { status: 400 })
  }

  try {
    const timeline = await listOrderUpdatesTimelineServer(id)
    return NextResponse.json(
      { timeline },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    )
  } catch {
    return NextResponse.json({ error: 'Failed to load communications timeline.' }, { status: 500 })
  }
}
