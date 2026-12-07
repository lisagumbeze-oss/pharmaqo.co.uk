'use client'

import dynamic from 'next/dynamic'
import React from 'react'

const DynamicBulkOrderBuilder = dynamic(() => import('./wholesale-builder'), {
  ssr: false,
  loading: () => (
    <div className="bg-white border border-[#E3E1DA] rounded-2xl p-8 text-center text-sm text-[#5B6470]">
      Loading interactive bulk order builder...
    </div>
  ),
})

export default function WholesaleBuilderShell() {
  return <DynamicBulkOrderBuilder />
}
