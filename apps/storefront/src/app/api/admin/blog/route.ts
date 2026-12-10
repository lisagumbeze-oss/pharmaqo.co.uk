import * as fs from 'node:fs'
import * as path from 'node:path'
import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/admin-auth'

function getStorefrontDir(): string {
  const sub = path.join(process.cwd(), 'apps', 'storefront')
  return fs.existsSync(sub) ? sub : process.cwd()
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T
  } catch {
    return fallback
  }
}

export async function GET() {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const base = getStorefrontDir()
  const config = readJsonSafe<Record<string, unknown>>(
    path.join(base, 'seo', 'blog.config.json'),
    {},
  )
  const calendar = readJsonSafe<Record<string, unknown>>(
    path.join(base, 'seo', 'content-calendar.json'),
    { summary: { total: 0, published: 0, scheduled: 0, quarantined: 0 }, entries: [] },
  )
  const queue = readJsonSafe<{ topics?: unknown[]; keywordsHash?: string }>(
    path.join(base, 'seo', 'topic-queue.json'),
    { topics: [] },
  )

  return NextResponse.json({
    config,
    calendar,
    queueSize: Array.isArray(queue.topics) ? queue.topics.length : 0,
    keywordsHash: queue.keywordsHash || '',
  })
}

export async function PATCH(req: Request) {
  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = (await req.json()) as { enabled?: boolean; requireApproval?: boolean }
    const base = getStorefrontDir()
    const configPath = path.join(base, 'seo', 'blog.config.json')
    const calendarPath = path.join(base, 'seo', 'content-calendar.json')
    const config = readJsonSafe<Record<string, unknown>>(configPath, {})

    if (typeof body.enabled === 'boolean') config.enabled = body.enabled
    if (typeof body.requireApproval === 'boolean') config.requireApproval = body.requireApproval

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8')

    if (fs.existsSync(calendarPath)) {
      const cal = readJsonSafe<Record<string, unknown>>(calendarPath, {})
      cal.enabled = config.enabled
      cal.requireApproval = config.requireApproval
      cal.updatedAt = new Date().toISOString()
      fs.writeFileSync(calendarPath, JSON.stringify(cal, null, 2) + '\n', 'utf-8')
    }

    return NextResponse.json({ ok: true, config })
  } catch {
    return NextResponse.json(
      { error: 'Failed to update blog automation settings.' },
      { status: 400 },
    )
  }
}
