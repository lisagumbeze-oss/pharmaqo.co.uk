import { NextResponse, type NextRequest } from 'next/server'
import {
  contactChannelsConfig,
  isChannelEnabled,
  type ContactChannel,
} from '@/lib/contact-channels'
import {
  buildContactMessageServer,
  checkContactRateLimit,
  getServerTelegramUsername,
  getServerWhatsAppNumber,
  recordAggregateContactClick,
} from '@/lib/contact-channels-server'

export const dynamic = 'force-dynamic'

const NOINDEX_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Referrer-Policy': 'no-referrer',
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    return (forwarded.split(',')[0] ?? '').trim().slice(0, 64) || 'unknown'
  }
  return (req.headers.get('x-real-ip') || 'unknown').trim().slice(0, 64)
}

export async function GET(req: NextRequest, context: { params: Promise<{ channel: string }> }) {
  const { channel: rawChannel } = await context.params
  const channel = rawChannel.toLowerCase()

  if (channel !== 'whatsapp' && channel !== 'telegram') {
    return new NextResponse('Not Found', { status: 404, headers: NOINDEX_HEADERS })
  }

  const typedChannel: ContactChannel = channel

  if (!contactChannelsConfig.enabled || !isChannelEnabled(typedChannel)) {
    return new NextResponse('Channel disabled', { status: 404, headers: NOINDEX_HEADERS })
  }

  const ip = getClientIp(req)
  if (!checkContactRateLimit(ip)) {
    return new NextResponse('Too Many Requests', {
      status: 429,
      headers: {
        ...NOINDEX_HEADERS,
        'Retry-After': '60',
      },
    })
  }

  const { searchParams } = req.nextUrl
  const { message } = buildContactMessageServer(typedChannel, searchParams)
  const encodedText = encodeURIComponent(message)

  let destinationUrl: string | null = null

  if (typedChannel === 'whatsapp') {
    const number = getServerWhatsAppNumber()
    if (!number) {
      return new NextResponse('WhatsApp channel is not configured', {
        status: 503,
        headers: NOINDEX_HEADERS,
      })
    }
    destinationUrl = `https://wa.me/${number}?text=${encodedText}`
  } else {
    const username = getServerTelegramUsername()
    if (!username) {
      return new NextResponse('Telegram channel is not configured', {
        status: 503,
        headers: NOINDEX_HEADERS,
      })
    }
    destinationUrl = `https://t.me/${username}?text=${encodedText}`
  }

  recordAggregateContactClick(typedChannel, searchParams.get('loc') || 'direct')

  return NextResponse.redirect(destinationUrl, {
    status: 302,
    headers: NOINDEX_HEADERS,
  })
}
