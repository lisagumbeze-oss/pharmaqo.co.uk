import type { ReactNode } from 'react'
import { buildPageMetadata } from '@/lib/seo'

export const metadata = buildPageMetadata({
  title: 'Design System Styleguide',
  description: 'Internal Pharmaqo UI design tokens and component reference.',
  path: '/styleguide',
  noIndex: true,
})

export default function StyleguideLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
