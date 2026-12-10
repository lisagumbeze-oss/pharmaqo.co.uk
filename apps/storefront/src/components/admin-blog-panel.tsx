'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

interface CalendarEntry {
  week: number
  publishAt: string
  topicId: string
  keyword: string
  contentType: string
  workingTitle: string
  targetPage: string
  status: string
  url: string | null
  wordCount: number | null
  quarantineReasons?: string[]
}

interface BlogAdminPayload {
  config: {
    enabled?: boolean
    requireApproval?: boolean
    postsPerWeek?: number
    publishDays?: string[]
    publishTime?: string
    timezone?: string
    llmProvider?: string
    imageProvider?: string
  }
  calendar: {
    updatedAt?: string
    summary?: {
      total: number
      published: number
      scheduled: number
      quarantined: number
      needsRefresh?: number
    }
    entries?: CalendarEntry[]
  }
  queueSize: number
  keywordsHash: string
}

export default function AdminBlogPanel() {
  const [data, setData] = useState<BlogAdminPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchBlogData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/blog', { cache: 'no-store' })
      if (!res.ok) throw new Error('Unable to load blog calendar.')
      const json = (await res.json()) as BlogAdminPayload
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error loading blog automation state.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchBlogData()
  }, [fetchBlogData])

  const updateToggle = async (patch: { enabled?: boolean; requireApproval?: boolean }) => {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/blog', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (res.ok) {
        await fetchBlogData()
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-8 text-center text-sm text-[#5B6470]">
        Loading 12-week content calendar...
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-error/40 rounded-2xl p-6 text-xs font-semibold text-error">
        {error || 'Blog calendar unavailable.'}
      </div>
    )
  }

  const enabled = data.config.enabled !== false
  const requireApproval = Boolean(data.config.requireApproval)
  const summary = data.calendar.summary || { total: 0, published: 0, scheduled: 0, quarantined: 0 }
  const entries = data.calendar.entries || []

  return (
    <div className="flex flex-col gap-6">
      {/* Controls & Kill Switch */}
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
              Auto Blog Engine · 3x Weekly ({(data.config.publishDays || []).join(', ')})
            </span>
            <h2 className="font-display font-bold text-2xl uppercase text-[#0E1116] mt-0.5">
              Content Calendar &amp; Kill Switch
            </h2>
            <p className="text-xs text-[#5B6470] mt-0.5">
              Timezone: {data.config.timezone || 'Europe/London'} · Publish slot:{' '}
              {data.config.publishTime || '09:00'} · Queue size: {data.queueSize} topics
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/blog"
              className="inline-flex items-center min-h-[40px] px-4 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold text-[#0E1116] hover:border-accent"
            >
              View Live Blog →
            </Link>
            <button
              type="button"
              disabled={saving}
              onClick={() => void updateToggle({ enabled: !enabled })}
              className={`min-h-[40px] px-4 rounded-md text-xs font-bold uppercase tracking-wider transition-colors ${
                enabled
                  ? 'bg-[#D64545] text-white hover:opacity-90'
                  : 'bg-[#0B6B5B] text-white hover:opacity-90'
              }`}
            >
              {enabled ? 'Kill Switch: Pause Automation' : 'Resume Automation'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-[#E3E1DA] bg-paper/60 p-4">
            <span className="text-[#5B6470] font-semibold">Automation Status</span>
            <div
              className={`font-display font-bold text-2xl mt-1 ${enabled ? 'text-[#0B6B5B]' : 'text-[#D64545]'}`}
            >
              {enabled ? 'ACTIVE' : 'PAUSED'}
            </div>
          </div>
          <div className="rounded-xl border border-[#E3E1DA] bg-paper/60 p-4">
            <span className="text-[#5B6470] font-semibold">Published Posts</span>
            <div className="font-display font-bold text-2xl text-[#0E1116] mt-1">
              {summary.published}
            </div>
          </div>
          <div className="rounded-xl border border-[#E3E1DA] bg-paper/60 p-4">
            <span className="text-[#5B6470] font-semibold">Scheduled (12 Weeks)</span>
            <div className="font-display font-bold text-2xl text-[#0E1116] mt-1">
              {summary.scheduled}
            </div>
          </div>
          <div className="rounded-xl border border-[#E3E1DA] bg-paper/60 p-4">
            <span className="text-[#5B6470] font-semibold">Quarantined</span>
            <div className="font-display font-bold text-2xl text-[#0E1116] mt-1">
              {summary.quarantined}
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between p-4 rounded-xl border border-[#E3E1DA] bg-paper/40 cursor-pointer">
          <div>
            <span className="font-bold text-xs sm:text-sm text-[#0E1116] block">
              Require Human Approval Before Publishing
            </span>
            <span className="text-xs text-[#5B6470]">
              Default OFF (fully automatic with 10 quality gates + quarantine)
            </span>
          </div>
          <input
            type="checkbox"
            disabled={saving}
            checked={requireApproval}
            onChange={(e) => void updateToggle({ requireApproval: e.target.checked })}
            className="h-5 w-5 accent-accent"
          />
        </label>
      </div>

      {/* 12-Week Calendar Table */}
      <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
        <h3 className="font-display font-bold text-xl uppercase text-[#0E1116]">
          12-Week Content Calendar ({entries.length} Slots)
        </h3>
        <div className="overflow-x-auto border border-[#E3E1DA] rounded-xl max-h-[540px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-paper text-[#0E1116] font-display uppercase tracking-wider border-b border-[#E3E1DA] sticky top-0">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Week
                </th>
                <th scope="col" className="px-4 py-3">
                  Date
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3">
                  Keyword
                </th>
                <th scope="col" className="px-4 py-3">
                  Working Title
                </th>
                <th scope="col" className="px-4 py-3">
                  Target Page
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E1DA]">
              {entries.map((entry) => (
                <tr key={entry.topicId} className="hover:bg-paper/40">
                  <td className="px-4 py-2.5 font-mono font-bold">W{entry.week}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-[#5B6470]">
                    {entry.publishAt}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        entry.status === 'published'
                          ? 'bg-[#E6F8F4] text-[#0B6B5B]'
                          : entry.status === 'quarantined'
                            ? 'bg-error/10 text-error'
                            : 'bg-paper border border-[#E3E1DA] text-[#3D4650]'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[#0E1116]">{entry.keyword}</td>
                  <td className="px-4 py-2.5 text-[#3D4650]">
                    {entry.url ? (
                      <Link href={entry.url} className="text-[#5D0261] underline font-semibold">
                        {entry.workingTitle}
                      </Link>
                    ) : (
                      entry.workingTitle
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#5B6470]">
                    {entry.targetPage}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
