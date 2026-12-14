import type { Metadata } from 'next'
import { brand } from '@/lib/brand'
import { getAdminSession } from '@/lib/admin-auth'
import AdminDashboard, { type AdminTab } from '@/components/admin-dashboard'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: `Admin Dashboard | ${brand.name}`,
  robots: {
    index: false,
    follow: false,
  },
}

const VALID_TABS = new Set<AdminTab>([
  'orders',
  'inquiries',
  'messages',
  'wholesale',
  'catalog',
  'blog',
  'social-proof',
])

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await getAdminSession()
  const params = await searchParams
  const initialTab: AdminTab =
    params.tab && VALID_TABS.has(params.tab as AdminTab) ? (params.tab as AdminTab) : 'orders'

  return (
    <AdminDashboard
      initialAuthenticated={Boolean(session)}
      initialEmail={session?.email || ''}
      initialTab={initialTab}
    />
  )
}
