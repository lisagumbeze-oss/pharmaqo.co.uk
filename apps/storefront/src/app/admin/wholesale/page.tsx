import { redirect } from 'next/navigation'

export default function AdminWholesaleRedirectPage() {
  redirect('/admin?tab=wholesale')
}
