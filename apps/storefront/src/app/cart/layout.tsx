import type { ReactNode } from 'react'
import { buildPageMetadata } from '@/lib/seo'

export const metadata = buildPageMetadata({
  title: 'Shopping Basket',
  description: 'Review your Pharmaqo retail or wholesale order basket.',
  path: '/cart',
  noIndex: true,
})

export default function CartLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
