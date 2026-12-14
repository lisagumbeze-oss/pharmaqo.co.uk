'use client'

import React, { useEffect, useState } from 'react'

interface PromoCountdownProps {
  endAtIso: string
  className?: string
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Offer ended'
  const totalSec = Math.floor(ms / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`
}

export default function PromoCountdown({ endAtIso, className = '' }: PromoCountdownProps) {
  const [label, setLabel] = useState<string>('Ends 5 Jan 2027 · 23:59 GMT')

  useEffect(() => {
    const endMs = new Date(endAtIso).getTime()
    if (!Number.isFinite(endMs)) return

    const update = () => {
      const rem = endMs - Date.now()
      setLabel(rem > 0 ? `Ends in ${formatRemaining(rem)}` : 'Offer ended')
    }
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [endAtIso])

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-[#19C3A6]/40 bg-[#0B6B5B]/25 px-3 py-1 font-display text-xs font-bold uppercase tracking-wider text-[#19C3A6] ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#19C3A6]" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
