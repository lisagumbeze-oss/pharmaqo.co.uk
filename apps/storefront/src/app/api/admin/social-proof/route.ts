import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'
import type { SocialProofConfig } from '@/lib/social-proof'
import {
  getPublicSocialProofFeedServer,
  getSocialProofConfigServer,
  saveSocialProofConfigServer,
} from '@/lib/wholesale-server'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }

export async function GET() {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
  }

  try {
    const [config, previewFeed] = await Promise.all([
      getSocialProofConfigServer(),
      getPublicSocialProofFeedServer(true),
    ])
    return NextResponse.json({ config, previewFeed }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json(
      { error: 'Unable to load social proof configuration.' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}

export async function PATCH(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await req.json()) as Partial<SocialProofConfig>
    if (process.env.NODE_ENV === 'production' && body.previewMode === true) {
      return NextResponse.json(
        { error: 'Preview mode cannot be enabled in production builds/runtime.' },
        { status: 400 },
      )
    }

    const updated = await saveSocialProofConfigServer(body)
    const previewFeed = await getPublicSocialProofFeedServer(true)
    return NextResponse.json({ config: updated, previewFeed }, { headers: NO_STORE_HEADERS })
  } catch {
    return NextResponse.json({ error: 'Invalid configuration payload.' }, { status: 400 })
  }
}
