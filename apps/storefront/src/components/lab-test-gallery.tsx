'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, Search, X, ZoomIn } from 'lucide-react'
import labTestsData from '@/lib/lab-tests.json'

export interface LabTestReport {
  id: string
  title: string
  image: string
  sourceUrl: string
}

const reports: LabTestReport[] = labTestsData

export default function LabTestGallery() {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState<number | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return reports
    return reports.filter((r) => r.title.toLowerCase().includes(q))
  }, [query])

  useEffect(() => {
    if (activeIdx === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIdx(null)
      if (e.key === 'ArrowRight') {
        setActiveIdx((prev) => (prev === null ? null : (prev + 1) % filtered.length))
      }
      if (e.key === 'ArrowLeft') {
        setActiveIdx((prev) =>
          prev === null ? null : (prev - 1 + filtered.length) % filtered.length,
        )
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeIdx, filtered.length])

  const activeReport = activeIdx !== null ? filtered[activeIdx] : null

  return (
    <div className="flex flex-col gap-6">
      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-[#5B6470]">
          Showing <strong className="text-[#0E1116]">{filtered.length}</strong> of {reports.length}{' '}
          published laboratory certificates · Click any report to inspect full resolution
        </p>

        <div className="relative w-full sm:w-80">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6470]"
            aria-hidden="true"
          />
          <label htmlFor="lab-test-search" className="sr-only">
            Filter lab test certificates
          </label>
          <input
            id="lab-test-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIdx(null)
            }}
            placeholder="Filter reports (e.g. Anavar, Testosterone)..."
            className="w-full h-11 rounded-lg border border-[#CFCDC5] bg-white pl-10 pr-3.5 text-sm text-[#0E1116] focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Certificates Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E3E1DA] rounded-xl p-10 text-center">
          <p className="font-display text-xl font-bold uppercase text-[#0E1116]">
            No matching lab reports
          </p>
          <p className="mt-1 text-xs text-[#5B6470]">
            Try searching another compound name (e.g. Winstrol, Clomid, Sustanon).
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((report, idx) => (
            <button
              key={report.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className="group bg-white border border-[#E3E1DA] rounded-xl p-4 flex flex-col gap-3 text-left shadow-sm hover:border-accent hover:shadow-md transition-all"
            >
              <div className="relative w-full h-[360px] rounded-lg bg-[#ECEAE4] overflow-hidden flex items-center justify-center p-2">
                <Image
                  src={report.image}
                  alt={report.title}
                  width={542}
                  height={800}
                  loading="lazy"
                  className="max-h-full max-w-full w-auto h-auto object-contain group-hover:scale-[1.02] transition-transform duration-200"
                />
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#0E1116]/90 px-3 py-1 text-[11px] font-semibold text-white opacity-90 group-hover:bg-accent group-hover:text-[#0E1116] transition-colors">
                  <ZoomIn size={13} />
                  Inspect
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-semibold text-sm text-[#0E1116] line-clamp-2">
                  {report.title}
                </span>
                <span className="rounded-full bg-[#E6F8F4] px-2.5 py-0.5 text-[11px] font-bold text-[#0B6B5B] shrink-0">
                  Verified
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Zoom Lightbox Modal */}
      {activeReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeReport.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setActiveIdx(null)}
        >
          <div
            className="relative max-w-3xl w-full max-h-[92vh] bg-white rounded-2xl p-4 sm:p-6 flex flex-col gap-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#E3E1DA] pb-3">
              <h3 className="font-display font-bold text-lg sm:text-xl uppercase text-[#0E1116] truncate">
                {activeReport.title}
              </h3>
              <button
                type="button"
                onClick={() => setActiveIdx(null)}
                aria-label="Close report preview"
                className="w-10 h-10 rounded-md border border-[#E3E1DA] flex items-center justify-center text-[#0E1116] hover:bg-paper"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative flex-1 overflow-auto bg-[#F6F5F1] rounded-xl flex items-center justify-center p-3 min-h-[300px] max-h-[70vh]">
              <Image
                src={activeReport.image}
                alt={activeReport.title}
                width={694}
                height={1024}
                className="max-h-[66vh] w-auto h-auto object-contain"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveIdx((prev) =>
                    prev === null ? null : (prev - 1 + filtered.length) % filtered.length,
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-md border border-[#CFCDC5] text-xs font-bold uppercase tracking-wider text-[#0E1116] hover:border-accent"
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <span className="text-xs text-[#5B6470]">
                {(activeIdx ?? 0) + 1} / {filtered.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setActiveIdx((prev) => (prev === null ? null : (prev + 1) % filtered.length))
                }
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-md border border-[#CFCDC5] text-xs font-bold uppercase tracking-wider text-[#0E1116] hover:border-accent"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
