import { NextResponse } from 'next/server'
import { getWholesaleSettingsServer, updateWholesaleSettingsServer } from '@/lib/wholesale-server'

export async function GET() {
  try {
    const settings = getWholesaleSettingsServer()
    return NextResponse.json({ settings })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load wholesale settings'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>
    const updated = updateWholesaleSettingsServer(body)
    return NextResponse.json({ settings: updated })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update wholesale settings'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
