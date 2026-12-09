import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import {
  listAdminNotificationsServer,
  markAdminNotificationReadServer,
  markAllAdminNotificationsReadServer,
} from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

export async function GET() {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
  }
  try {
    const notifications = await listAdminNotificationsServer()
    const unreadCount = notifications.filter((n) => !n.read).length
    return NextResponse.json({ notifications, unreadCount }, { headers: NO_STORE_HEADERS })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load notifications.'
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await req.json()) as { id?: string; markAllRead?: boolean }
    if (body.markAllRead) {
      const updatedCount = await markAllAdminNotificationsReadServer()
      return NextResponse.json({ ok: true, updatedCount })
    }
    if (!body.id) {
      return NextResponse.json(
        { error: 'Provide notification id or markAllRead: true.' },
        { status: 400 },
      )
    }
    const updated = await markAdminNotificationReadServer(body.id)
    if (!updated) {
      return NextResponse.json({ error: 'Notification not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, notification: updated })
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
}
