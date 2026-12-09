import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import { loadAdminDashboardSnapshotServer } from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

export async function GET() {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
  }

  try {
    const snapshot = await loadAdminDashboardSnapshotServer()
    return NextResponse.json(snapshot, { headers: NO_STORE_HEADERS })
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to load dashboard data from database.'
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS })
  }
}
