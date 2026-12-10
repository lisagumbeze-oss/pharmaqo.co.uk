import type { ReactNode } from 'react'
import { buildPageMetadata } from '@/lib/seo'

export const metadata = buildPageMetadata({
  title: 'Checkout',
  description: 'Complete your Pharmaqo order with Bank Transfer or Cryptocurrency.',
  path: '/checkout',
  noIndex: true,
})

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
