import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import { getWholesaleSettingsServer, updateWholesaleSettingsServer } from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
}

export async function GET() {
  try {
    const settings = await getWholesaleSettingsServer()
    const session = await getAdminSession()
    const safeSettings = session ? settings : { ...settings, whatsappNumber: '' }
    return NextResponse.json(
      { settings: safeSettings },
      { headers: session ? NO_STORE_HEADERS : PUBLIC_CACHE_HEADERS },
    )
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load wholesale settings'
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function PUT(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = (await req.json()) as Record<string, unknown>
    const updated = await updateWholesaleSettingsServer(body)
    return NextResponse.json({ settings: updated })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update wholesale settings'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
