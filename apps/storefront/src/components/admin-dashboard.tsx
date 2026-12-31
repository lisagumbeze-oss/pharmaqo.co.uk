'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import AdminBlogPanel from '@/components/admin-blog-panel'
import AdminSocialProofPanel from '@/components/admin-social-proof-panel'
import OrderUpdateModal from '@/components/order-update-modal'
import { useCart } from '@/context/cart-context'
import type { EmailTimelineEntry } from '@/lib/order-updates'
import type { WholesaleConfig, WholesaleTierRule } from '@pharmaqo/config'
import { categories, products } from '@/lib/data'
import { formatWholesalePrice } from '@/lib/wholesale'
import { getSeasonalPromoConfig, isSeasonalPromoActive } from '@/lib/promo'
import type {
  AdminNotificationRecord,
  ContactMessageRecord,
  NewsletterSubscriberRecord,
  OrderStatus,
  WholesaleInquiryRecord,
  WholesaleOrderRecord,
} from '@/lib/wholesale-server'

export type AdminTab =
  'orders' | 'inquiries' | 'messages' | 'wholesale' | 'catalog' | 'blog' | 'social-proof'

interface AdminDashboardProps {
  initialAuthenticated: boolean
  initialEmail?: string
  initialTab?: AdminTab
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'Pending Payment',
  paid: 'Paid',
  processing: 'Processing',
  shipped: 'Shipped',
  cancelled: 'Cancelled',
}

const INQUIRY_STATUS_LABELS: Record<WholesaleInquiryRecord['status'], string> = {
  new: 'New',
  contacted: 'Contacted',
  quoted: 'Quoted',
  closed: 'Closed',
}

const CONTACT_STATUS_LABELS: Record<ContactMessageRecord['status'], string> = {
  new: 'New',
  replied: 'Replied',
  closed: 'Closed',
}

export default function AdminDashboard({
  initialAuthenticated,
  initialEmail = '',
  initialTab = 'orders',
}: AdminDashboardProps) {
  const { refreshWholesaleConfig, wholesaleConfig } = useCart()

  const [authenticated, setAuthenticated] = useState(initialAuthenticated)
  const [adminEmail, setAdminEmail] = useState(initialEmail)

  // Login form state
  const [loginEmail, setLoginEmail] = useState(initialEmail || 'info@pharmaqo.co.uk')
  const [loginPassword, setLoginPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [loggingIn, setLoggingIn] = useState(false)

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab)
  const [loadingData, setLoadingData] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [orders, setOrders] = useState<WholesaleOrderRecord[]>([])
  const [inquiries, setInquiries] = useState<WholesaleInquiryRecord[]>([])
  const [contactMessages, setContactMessages] = useState<ContactMessageRecord[]>([])
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberRecord[]>([])
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>([])
  const [showNotifications, setShowNotifications] = useState(true)
  const [notificationFilter, setNotificationFilter] = useState<'all' | 'unread'>('all')
  const [storageStatus, setStorageStatus] = useState<{
    mode: 'postgres' | 'file'
    configured: boolean
  } | null>(null)
  const [settings, setSettings] = useState<WholesaleConfig | null>(null)
  const syncInFlightRef = useRef(false)

  // Filters
  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogCategory, setCatalogCategory] = useState('all')

  // Order edit / delete state
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null)
  const [orderDraft, setOrderDraft] = useState<{
    status: OrderStatus
    customerName: string
    customerEmail: string
    customerPhone: string
    addressLine1: string
    city: string
    postcode: string
    country: string
    deliveryMethod: 'standard' | 'express'
    paymentMethod: 'bank_transfer' | 'crypto'
    items: { productId: string; productName: string; variant: string; quantity: number }[]
  } | null>(null)
  const [addOrderProductId, setAddOrderProductId] = useState(products[0]?.id || '')
  const [orderActionBusy, setOrderActionBusy] = useState<string | null>(null)
  const [orderActionError, setOrderActionError] = useState<string | null>(null)
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null)
  const [updateModalOrder, setUpdateModalOrder] = useState<WholesaleOrderRecord | null>(null)
  const [timelineOrderId, setTimelineOrderId] = useState<string | null>(null)
  const [timelinesByOrder, setTimelinesByOrder] = useState<Record<string, EmailTimelineEntry[]>>({})
  const [loadingTimelineId, setLoadingTimelineId] = useState<string | null>(null)
  const [viewingEmailEntry, setViewingEmailEntry] = useState<EmailTimelineEntry | null>(null)

  const orderUpdateEmailsEnabled = process.env.NEXT_PUBLIC_ENABLE_ORDER_UPDATE_EMAILS !== 'false'

  const toggleOrderTimeline = async (orderId: string) => {
    if (timelineOrderId === orderId) {
      setTimelineOrderId(null)
      return
    }
    setTimelineOrderId(orderId)
    setLoadingTimelineId(orderId)
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/updates`, {
        cache: 'no-store',
      })
      if (res.ok) {
        const data = (await res.json()) as { timeline?: EmailTimelineEntry[] }
        setTimelinesByOrder((prev) => ({ ...prev, [orderId]: data.timeline || [] }))
      }
    } finally {
      setLoadingTimelineId(null)
    }
  }

  // Wholesale settings editor helpers
  const [savingSettings, setSavingSettings] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [overrideProductId, setOverrideProductId] = useState(products[0]?.id || '')
  const [overrideCategorySlug, setOverrideCategorySlug] = useState(categories[0]?.slug || '')

  const loadDashboardData = useCallback(async (silent = false) => {
    if (syncInFlightRef.current) return
    syncInFlightRef.current = true
    if (!silent) setLoadingData(true)

    try {
      const res = await fetch('/api/admin/dashboard', { cache: 'no-store' })

      if (res.status === 401) {
        setAuthenticated(false)
        return
      }

      const payload = (await res.json()) as {
        error?: string
        orders?: WholesaleOrderRecord[]
        inquiries?: WholesaleInquiryRecord[]
        contactMessages?: ContactMessageRecord[]
        subscribers?: NewsletterSubscriberRecord[]
        notifications?: AdminNotificationRecord[]
        settings?: WholesaleConfig
        storage?: { mode: 'postgres' | 'file'; configured: boolean }
      }

      if (!res.ok) {
        // Keep existing loaded records visible instead of wiping the dashboard on transient errors
        setLoadError(payload.error || `Unable to sync dashboard (HTTP ${res.status}).`)
        return
      }

      setLoadError(null)
      setOrders(Array.isArray(payload.orders) ? payload.orders : [])
      setInquiries(Array.isArray(payload.inquiries) ? payload.inquiries : [])
      setContactMessages(Array.isArray(payload.contactMessages) ? payload.contactMessages : [])
      setSubscribers(Array.isArray(payload.subscribers) ? payload.subscribers : [])
      setNotifications(Array.isArray(payload.notifications) ? payload.notifications : [])
      if (payload.settings) {
        setSettings(payload.settings)
      }
      if (payload.storage) {
        setStorageStatus(payload.storage)
      }
      setLastSyncedAt(new Date().toLocaleTimeString('en-GB'))
    } catch {
      setLoadError('Unable to refresh dashboard data. Check your network or database connection.')
    } finally {
      syncInFlightRef.current = false
      if (!silent) setLoadingData(false)
    }
  }, [])

  useEffect(() => {
    if (!authenticated) return
    void loadDashboardData()
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadDashboardData(true)
      }
    }, 15_000)
    return () => clearInterval(interval)
  }, [authenticated, loadDashboardData])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError(null)
    setLoggingIn(true)
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      })
      const data = (await res.json()) as { ok?: boolean; email?: string; error?: string }
      if (!res.ok || !data.ok) {
        setLoginError(data.error || 'Invalid credentials.')
        return
      }
      setAdminEmail(data.email || loginEmail)
      setLoginPassword('')
      setAuthenticated(true)
    } catch {
      setLoginError('Network error while signing in.')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' })
    setAuthenticated(false)
    setOrders([])
    setInquiries([])
    setContactMessages([])
    setSubscribers([])
    setNotifications([])
  }

  const handleMarkNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    await fetch('/api/admin/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
  }

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    await fetch('/api/admin/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAllRead: true }),
    })
  }

  const handleOpenNotification = async (notif: AdminNotificationRecord) => {
    setShowNotifications(true)
    setNotificationFilter('all')
    setActiveTab(notif.targetTab)
    if (!notif.read) {
      await handleMarkNotificationRead(notif.id)
    }
  }

  const handleOrderStatusChange = async (id: string, status: OrderStatus) => {
    const res = await fetch('/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (res.ok) {
      const data = (await res.json()) as { order: WholesaleOrderRecord }
      setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)))
    }
  }

  const startEditOrder = (ord: WholesaleOrderRecord) => {
    setConfirmDeleteOrderId(null)
    setOrderActionError(null)
    setEditingOrderId(ord.id)
    setOrderDraft({
      status: ord.status || 'pending_payment',
      customerName: ord.customerName || '',
      customerEmail: ord.customerEmail || '',
      customerPhone: ord.customerPhone || '',
      addressLine1: ord.addressLine1 || '',
      city: ord.city || '',
      postcode: ord.postcode || '',
      country: ord.country || 'GB',
      deliveryMethod: ord.deliveryMethod === 'express' ? 'express' : 'standard',
      paymentMethod: ord.paymentMethod === 'crypto' ? 'crypto' : 'bank_transfer',
      items: ord.lines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        variant: l.variant || 'Standard',
        quantity: l.quantity,
      })),
    })
  }

  const cancelEditOrder = () => {
    setEditingOrderId(null)
    setOrderDraft(null)
    setOrderActionError(null)
  }

  const handleSaveOrderEdit = async () => {
    if (!editingOrderId || !orderDraft) return
    setOrderActionError(null)
    if (orderDraft.items.length === 0) {
      setOrderActionError('Order must contain at least one item.')
      return
    }
    setOrderActionBusy(editingOrderId)
    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingOrderId,
          status: orderDraft.status,
          customerName: orderDraft.customerName,
          customerEmail: orderDraft.customerEmail,
          customerPhone: orderDraft.customerPhone,
          addressLine1: orderDraft.addressLine1,
          city: orderDraft.city,
          postcode: orderDraft.postcode,
          country: orderDraft.country,
          deliveryMethod: orderDraft.deliveryMethod,
          paymentMethod: orderDraft.paymentMethod,
          items: orderDraft.items.map((item) => ({
            productId: item.productId,
            variant: item.variant,
            quantity: item.quantity,
          })),
        }),
      })
      const data = (await res.json()) as { order?: WholesaleOrderRecord; error?: string }
      if (!res.ok || !data.order) {
        setOrderActionError(data.error || 'Could not save order changes.')
        return
      }
      setOrders((prev) => prev.map((o) => (o.id === editingOrderId ? data.order! : o)))
      setEditingOrderId(null)
      setOrderDraft(null)
    } catch {
      setOrderActionError('Network error while saving order.')
    } finally {
      setOrderActionBusy(null)
    }
  }

  const handleDeleteOrder = async (id: string) => {
    setOrderActionError(null)
    setOrderActionBusy(id)
    try {
      const res = await fetch(`/api/orders?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const data = (await res.json().catch(() => ({}))) as { deleted?: boolean; error?: string }
      if (!res.ok || !data.deleted) {
        setOrderActionError(data.error || 'Could not delete order.')
        return
      }
      setOrders((prev) => prev.filter((o) => o.id !== id))
      setConfirmDeleteOrderId(null)
      if (editingOrderId === id) {
        setEditingOrderId(null)
        setOrderDraft(null)
      }
    } catch {
      setOrderActionError('Network error while deleting order.')
    } finally {
      setOrderActionBusy(null)
    }
  }

  const handleInquiryStatusChange = async (
    id: string,
    status: WholesaleInquiryRecord['status'],
  ) => {
    const res = await fetch('/api/wholesale/inquiry', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (res.ok) {
      const data = (await res.json()) as { inquiry: WholesaleInquiryRecord }
      setInquiries((prev) => prev.map((inq) => (inq.id === id ? data.inquiry : inq)))
    }
  }

  const handleContactStatusChange = async (id: string, status: ContactMessageRecord['status']) => {
    const res = await fetch('/api/contact', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    if (res.ok) {
      const data = (await res.json()) as { message: ContactMessageRecord }
      setContactMessages((prev) => prev.map((m) => (m.id === id ? data.message : m)))
    }
  }

  const updateTier = (index: number, patch: Partial<WholesaleTierRule>) => {
    if (!settings) return
    const nextTiers = settings.tiers.map((t, i) => (i === index ? { ...t, ...patch } : t))
    setSettings({ ...settings, tiers: nextTiers })
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!settings) return
    setSavingSettings(true)
    setSaveMessage(null)

    try {
      const res = await fetch('/api/wholesale/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      if (res.status === 401) {
        setAuthenticated(false)
        return
      }
      if (res.ok) {
        const data = (await res.json()) as { settings: WholesaleConfig }
        setSettings(data.settings)
        await refreshWholesaleConfig()
        setSaveMessage('Settings saved and active across shop, product pages, and checkout.')
      } else {
        setSaveMessage('Failed to save wholesale settings.')
      }
    } catch {
      setSaveMessage('Network error while saving settings.')
    } finally {
      setSavingSettings(false)
    }
  }

  const toggleProductOptOut = (productId: string) => {
    if (!settings || !productId) return
    const existing = settings.productOverrides[productId]
    const nextOptOut = !(existing?.optOut === true)
    const nextOverrides = { ...settings.productOverrides }
    if (!nextOptOut && !existing?.tiers) {
      delete nextOverrides[productId]
    } else {
      nextOverrides[productId] = { ...existing, productId, optOut: nextOptOut }
    }
    setSettings({ ...settings, productOverrides: nextOverrides })
  }

  const toggleCategoryOptOut = (categorySlug: string) => {
    if (!settings || !categorySlug) return
    const existing = settings.categoryRules[categorySlug]
    const nextOptOut = !(existing?.optOut === true)
    const nextRules = { ...settings.categoryRules }
    if (!nextOptOut && !existing?.tiers) {
      delete nextRules[categorySlug]
    } else {
      nextRules[categorySlug] = { ...existing, categorySlug, optOut: nextOptOut }
    }
    setSettings({ ...settings, categoryRules: nextRules })
  }

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return orders.filter((o) => {
      const status = o.status || 'pending_payment'
      if (orderStatusFilter !== 'all' && status !== orderStatusFilter) return false
      if (!q) return true
      return (
        o.reference.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q)
      )
    })
  }, [orders, orderSearch, orderStatusFilter])

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase()
    return products.filter((p) => {
      if (catalogCategory !== 'all' && p.categorySlug !== catalogCategory) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q)
    })
  }, [catalogSearch, catalogCategory])

  const totalRevenueMinor = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + (o.totalMinor || 0), 0),
    [orders],
  )
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => (o.status || 'pending_payment') === 'pending_payment').length,
    [orders],
  )
  const openInquiriesCount = useMemo(
    () => inquiries.filter((i) => i.status === 'new' || i.status === 'contacted').length,
    [inquiries],
  )
  const unreadNotifications = useMemo(() => notifications.filter((n) => !n.read), [notifications])
  const unreadByTab = useMemo(() => {
    const counts = { orders: 0, inquiries: 0, messages: 0 }
    for (const n of unreadNotifications) {
      counts[n.targetTab] += 1
    }
    return counts
  }, [unreadNotifications])

  if (!authenticated) {
    return (
      <div className="w-full bg-[#F6F5F1] py-16 sm:py-24 px-6">
        <div className="max-w-[440px] mx-auto bg-white border border-[#E3E1DA] rounded-2xl p-8 shadow-sm flex flex-col gap-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#5D0261]">
              Pharmaqo Control Center
            </span>
            <h1 className="font-display font-bold text-3xl uppercase text-[#0E1116] mt-1">
              Admin Sign In
            </h1>
            <p className="text-xs text-[#5B6470] mt-1">
              Sign in to manage orders, wholesale tiers, bulk inquiries, and catalog status.
            </p>
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold text-[#0E1116] mb-1.5"
              >
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full h-12 border border-[#CFCDC5] rounded-md px-3.5 text-sm bg-white focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-[#0E1116] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full h-12 border border-[#CFCDC5] rounded-md pl-3.5 pr-16 text-sm bg-white focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-semibold text-[#5B6470] hover:text-[#0E1116]"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-lg border border-error/40 bg-error/10 px-3.5 py-2.5 text-xs font-semibold text-error"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="h-12 bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-black transition-colors disabled:opacity-50"
            >
              {loggingIn ? 'Signing in...' : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full bg-[#F6F5F1] py-8 sm:py-12">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 flex flex-col gap-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#5D0261]">
              Unified Store Operations
            </span>
            <h1 className="font-display font-bold text-3xl sm:text-4xl uppercase text-[#0E1116] mt-0.5">
              Pharmaqo Admin Dashboard
            </h1>
            <p className="text-xs text-[#5B6470] mt-1 flex flex-wrap items-center gap-2">
              <span>
                Signed in as {adminEmail}
                {lastSyncedAt ? ` · Live synced ${lastSyncedAt}` : ''}
              </span>
              {storageStatus && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    storageStatus.mode === 'postgres'
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  {storageStatus.mode === 'postgres'
                    ? 'Postgres Connected'
                    : 'Local File Store (Set DATABASE_URL)'}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowNotifications((prev) => !prev)}
              className={`relative min-h-[40px] px-4 rounded-md border text-xs font-bold transition-colors flex items-center gap-2 ${
                unreadNotifications.length > 0
                  ? 'border-[#5D0261] bg-[#F5EAF8] text-[#5D0261]'
                  : 'border-[#CFCDC5] bg-white text-[#0E1116] hover:border-accent'
              }`}
            >
              <span>Notifications</span>
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                  unreadNotifications.length > 0
                    ? 'bg-[#5D0261] text-white'
                    : 'bg-[#ECEAE4] text-[#5B6470]'
                }`}
              >
                {unreadNotifications.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              disabled={loadingData}
              className="min-h-[40px] px-4 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold text-[#0E1116] hover:border-accent"
            >
              {loadingData ? 'Refreshing...' : 'Refresh'}
            </button>
            <Link
              href="/shop"
              className="inline-flex items-center min-h-[40px] px-4 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold text-[#0E1116] hover:border-accent"
            >
              View Storefront
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-4 rounded-md bg-[#0E1116] text-[#F6F5F1] text-xs font-bold hover:bg-black"
            >
              Sign Out
            </button>
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-error/40 bg-error/10 px-4 py-3 text-xs font-semibold text-error"
          >
            {loadError}
          </div>
        )}

        {/* Live Dashboard Notifications Feed — always remains visible */}
        {showNotifications && (
          <div className="bg-white border border-[#5D0261]/40 rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#5D0261]" />
                <h2 className="font-display font-bold text-lg uppercase text-[#0E1116]">
                  Dashboard Notifications ({notifications.length} total ·{' '}
                  {unreadNotifications.length} unread)
                </h2>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {notifications.length > 0 && (
                  <div className="inline-flex rounded-md border border-[#E3E1DA] overflow-hidden text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setNotificationFilter('all')}
                      className={`px-2.5 py-1 transition-colors ${
                        notificationFilter === 'all'
                          ? 'bg-[#5D0261] text-white'
                          : 'bg-white text-[#5B6470] hover:text-[#0E1116]'
                      }`}
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotificationFilter('unread')}
                      className={`px-2.5 py-1 transition-colors ${
                        notificationFilter === 'unread'
                          ? 'bg-[#5D0261] text-white'
                          : 'bg-white text-[#5B6470] hover:text-[#0E1116]'
                      }`}
                    >
                      Unread ({unreadNotifications.length})
                    </button>
                  </div>
                )}
                {unreadNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllNotificationsRead()}
                    className="px-3 py-1.5 rounded-md border border-[#5D0261] text-[11px] font-bold text-[#5D0261] hover:bg-[#F5EAF8]"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  className="px-3 py-1.5 rounded-md border border-[#CFCDC5] text-[11px] font-bold text-[#5B6470] hover:text-[#0E1116]"
                >
                  Hide panel
                </button>
              </div>
            </div>

            {(notificationFilter === 'unread' ? unreadNotifications : notifications).length ===
            0 ? (
              <p className="text-xs text-[#5B6470] py-2">
                {notificationFilter === 'unread' && notifications.length > 0
                  ? 'All notifications have been read. Switch to All above to review previous activity.'
                  : 'No notifications yet. New orders, bulk inquiries, contact messages, and newsletter signups appear here automatically and stay in the dashboard.'}
              </p>
            ) : (
              <div className="divide-y divide-[#E3E1DA] max-h-80 overflow-y-auto">
                {(notificationFilter === 'unread' ? unreadNotifications : notifications)
                  .slice(0, 50)
                  .map((n) => (
                    <div
                      key={n.id}
                      className={`py-3 flex flex-wrap items-center justify-between gap-3 ${
                        n.read ? 'opacity-90' : 'bg-[#F5EAF8]/30 px-2 rounded-lg'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#0E1116] text-[#F6F5F1] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                            {n.type}
                          </span>
                          {!n.read ? (
                            <span className="rounded-full bg-[#F5EAF8] text-[#5D0261] px-2 py-0.5 text-[10px] font-bold uppercase">
                              New
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#ECEAE4] text-[#5B6470] px-2 py-0.5 text-[10px] font-bold uppercase">
                              Read
                            </span>
                          )}
                          <span className="text-xs font-bold text-[#0E1116]">{n.title}</span>
                          <span className="text-[11px] text-[#5B6470]">
                            {new Date(n.createdAt).toLocaleString('en-GB')}
                          </span>
                        </div>
                        <p className="text-xs text-[#5B6470] mt-0.5">{n.summary}</p>
                        {n.emailDelivery && (
                          <div className="flex flex-wrap gap-2 mt-1 text-[10px]">
                            <span
                              className={`font-semibold ${
                                n.emailDelivery.customerSent ? 'text-[#5D0261]' : 'text-error'
                              }`}
                              title={n.emailDelivery.customerError}
                            >
                              {n.emailDelivery.customerSent
                                ? '✓ Customer email sent'
                                : `✕ Customer email: ${n.emailDelivery.customerError || 'not sent'}`}
                            </span>
                            <span
                              className={`font-semibold ${
                                n.emailDelivery.adminSent ? 'text-[#5D0261]' : 'text-error'
                              }`}
                              title={n.emailDelivery.adminError}
                            >
                              {n.emailDelivery.adminSent
                                ? '✓ Admin email sent'
                                : `✕ Admin email: ${n.emailDelivery.adminError || 'not sent'}`}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleOpenNotification(n)}
                          className="px-3 py-1.5 rounded-md bg-[#5D0261] text-white text-[11px] font-bold hover:bg-[#47014A]"
                        >
                          Open
                        </button>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkNotificationRead(n.id)}
                            className="px-2.5 py-1.5 rounded-md border border-[#CFCDC5] text-[11px] font-semibold text-[#5B6470] hover:text-[#0E1116]"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-5 shadow-sm">
            <span className="text-xs font-semibold text-[#5B6470]">Total Orders</span>
            <div className="font-display font-bold text-3xl text-[#0E1116] mt-1">
              {orders.length}
            </div>
            <span className="text-[11px] text-[#5D0261] font-semibold">
              {pendingOrdersCount} awaiting payment
            </span>
          </div>
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-5 shadow-sm">
            <span className="text-xs font-semibold text-[#5B6470]">Order Volume</span>
            <div className="font-display font-bold text-3xl text-[#0E1116] mt-1">
              {formatWholesalePrice(totalRevenueMinor, wholesaleConfig)}
            </div>
            <span className="text-[11px] text-[#5B6470]">Excludes cancelled orders</span>
          </div>
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-5 shadow-sm">
            <span className="text-xs font-semibold text-[#5B6470]">Bulk Inquiries</span>
            <div className="font-display font-bold text-3xl text-[#0E1116] mt-1">
              {inquiries.length}
            </div>
            <span className="text-[11px] text-[#5D0261] font-semibold">
              {openInquiriesCount} open inquiries
            </span>
          </div>
          <div className="bg-white border border-[#E3E1DA] rounded-xl p-5 shadow-sm">
            <span className="text-xs font-semibold text-[#5B6470]">Messages &amp; Subscribers</span>
            <div className="font-display font-bold text-3xl text-[#0E1116] mt-1">
              {contactMessages.length + subscribers.length}
            </div>
            <span className="text-[11px] text-[#5D0261] font-semibold">
              {contactMessages.filter((m) => m.status === 'new').length} unread messages ·{' '}
              {subscribers.length} subscribers
            </span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#E3E1DA] pb-3">
          {(
            [
              { id: 'orders', label: `Orders (${orders.length})`, unread: unreadByTab.orders },
              {
                id: 'inquiries',
                label: `Inquiries (${inquiries.length})`,
                unread: unreadByTab.inquiries,
              },
              {
                id: 'messages',
                label: `Messages & List (${contactMessages.length + subscribers.length})`,
                unread: unreadByTab.messages,
              },
              { id: 'wholesale', label: 'Wholesale Settings', unread: 0 },
              { id: 'catalog', label: `Catalog & Lab QA (${products.length})`, unread: 0 },
              { id: 'blog', label: 'Blog & Calendar', unread: 0 },
              { id: 'social-proof', label: 'Social Proof', unread: 0 },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 rounded-lg font-display text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-[#0E1116] text-[#F6F5F1]'
                  : 'bg-white border border-[#E3E1DA] text-[#3D4650] hover:border-accent'
              }`}
            >
              <span>{tab.label}</span>
              {tab.unread > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#5D0261] text-white text-[10px] font-bold">
                  {tab.unread}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── TAB 1: ORDERS ──────────────────────────────── */}
        {activeTab === 'orders' && (
          <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                Customer Orders
              </h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search ref, name, email, phone..."
                  className="h-10 min-w-[220px] rounded-md border border-[#CFCDC5] px-3 text-xs bg-white focus:outline-none focus:border-accent"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | OrderStatus)}
                  className="h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white focus:outline-none focus:border-accent"
                >
                  <option value="all">All statuses</option>
                  {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <p className="text-sm text-[#5B6470] py-6 text-center">
                No matching orders found yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E3E1DA]">
                {filteredOrders.map((ord) => {
                  const status = ord.status || 'pending_payment'
                  return (
                    <div key={ord.id} className="py-5 flex flex-col gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-sm text-[#0E1116]">
                              {ord.reference}
                            </span>
                            <span className="rounded-full bg-paper border border-[#E3E1DA] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E1116]">
                              {ord.paymentMethod === 'crypto'
                                ? 'Cryptocurrency (5% off)'
                                : 'Bank Transfer'}
                            </span>
                            <span className="rounded-full bg-paper border border-[#E3E1DA] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B6470]">
                              {ord.country} · {ord.deliveryMethod}
                            </span>
                          </div>
                          <p className="text-xs text-[#3D4650] mt-1">
                            <strong>{ord.customerName}</strong> · {ord.customerEmail}
                            {ord.customerPhone ? ` · ${ord.customerPhone}` : ''}
                          </p>
                          <p className="text-xs text-[#5B6470]">
                            {ord.addressLine1}, {ord.city}, {ord.postcode}, {ord.country}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="text-right">
                            <div className="font-bold text-base text-[#0E1116]">
                              {formatWholesalePrice(ord.totalMinor, wholesaleConfig)}
                            </div>
                            <div className="text-[11px] text-[#5B6470]">
                              {new Date(ord.createdAt).toLocaleString('en-GB')}
                            </div>
                          </div>
                          <select
                            aria-label={`Order status for ${ord.reference}`}
                            value={status}
                            onChange={(e) =>
                              void handleOrderStatusChange(ord.id, e.target.value as OrderStatus)
                            }
                            className="h-9 rounded-md border border-[#0E1116] px-2.5 text-xs font-bold bg-white"
                          >
                            {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                          {orderUpdateEmailsEnabled && (
                            <button
                              type="button"
                              onClick={() => setUpdateModalOrder(ord)}
                              className="h-9 px-3 rounded-md bg-accent text-white text-xs font-bold hover:bg-accent-hover transition-colors"
                            >
                              Send update
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void toggleOrderTimeline(ord.id)}
                            className={`h-9 px-3 rounded-md border text-xs font-bold transition-colors ${
                              timelineOrderId === ord.id
                                ? 'border-[#0E1116] bg-[#0E1116] text-white'
                                : 'border-[#CFCDC5] bg-white text-[#0E1116] hover:bg-paper'
                            }`}
                          >
                            Comms
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              editingOrderId === ord.id ? cancelEditOrder() : startEditOrder(ord)
                            }
                            disabled={orderActionBusy === ord.id}
                            className={`h-9 px-3 rounded-md border text-xs font-bold transition-colors ${
                              editingOrderId === ord.id
                                ? 'border-[#5D0261] bg-[#F5EAF8] text-[#5D0261]'
                                : 'border-[#CFCDC5] bg-white text-[#0E1116] hover:border-accent hover:text-accent'
                            }`}
                          >
                            {editingOrderId === ord.id ? 'Close' : 'Edit'}
                          </button>
                          {confirmDeleteOrderId === ord.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDeleteOrder(ord.id)}
                                disabled={orderActionBusy === ord.id}
                                className="h-9 px-3 rounded-md bg-error text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
                              >
                                {orderActionBusy === ord.id ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(null)}
                                disabled={orderActionBusy === ord.id}
                                className="h-9 px-2.5 rounded-md border border-[#CFCDC5] bg-white text-xs font-semibold text-[#5B6470] hover:text-[#0E1116]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteOrderId(ord.id)
                                setOrderActionError(null)
                              }}
                              disabled={orderActionBusy === ord.id}
                              className="h-9 px-3 rounded-md border border-error/40 bg-white text-xs font-bold text-error hover:bg-error hover:text-white transition-colors"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>

                      {orderActionError &&
                        (editingOrderId === ord.id || confirmDeleteOrderId === ord.id) && (
                          <div
                            role="alert"
                            className="rounded-lg border border-error/40 bg-error/10 px-3.5 py-2 text-xs font-semibold text-error"
                          >
                            {orderActionError}
                          </div>
                        )}

                      {editingOrderId === ord.id && orderDraft ? (
                        <div className="rounded-xl border border-[#5D0261]/40 bg-[#F5EAF8]/30 p-4 flex flex-col gap-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#5D0261]">
                              Edit Order {ord.reference}
                            </h3>
                            <span className="text-[11px] text-[#5B6470]">
                              Totals &amp; bulk tiers recalculate automatically on save
                            </span>
                          </div>

                          <div className="grid sm:grid-cols-3 gap-3 text-xs">
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Customer Name</span>
                              <input
                                type="text"
                                value={orderDraft.customerName}
                                onChange={(e) =>
                                  setOrderDraft({ ...orderDraft, customerName: e.target.value })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Email</span>
                              <input
                                type="email"
                                value={orderDraft.customerEmail}
                                onChange={(e) =>
                                  setOrderDraft({ ...orderDraft, customerEmail: e.target.value })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Phone</span>
                              <input
                                type="text"
                                value={orderDraft.customerPhone}
                                onChange={(e) =>
                                  setOrderDraft({ ...orderDraft, customerPhone: e.target.value })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1 sm:col-span-2">
                              <span className="font-semibold text-[#3D4650]">Address Line 1</span>
                              <input
                                type="text"
                                value={orderDraft.addressLine1}
                                onChange={(e) =>
                                  setOrderDraft({ ...orderDraft, addressLine1: e.target.value })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">City</span>
                              <input
                                type="text"
                                value={orderDraft.city}
                                onChange={(e) =>
                                  setOrderDraft({ ...orderDraft, city: e.target.value })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Postcode</span>
                              <input
                                type="text"
                                value={orderDraft.postcode}
                                onChange={(e) =>
                                  setOrderDraft({ ...orderDraft, postcode: e.target.value })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Country (ISO)</span>
                              <input
                                type="text"
                                maxLength={4}
                                value={orderDraft.country}
                                onChange={(e) =>
                                  setOrderDraft({
                                    ...orderDraft,
                                    country: e.target.value.toUpperCase(),
                                  })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs uppercase"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Delivery Method</span>
                              <select
                                value={orderDraft.deliveryMethod}
                                onChange={(e) =>
                                  setOrderDraft({
                                    ...orderDraft,
                                    deliveryMethod:
                                      e.target.value === 'express' ? 'express' : 'standard',
                                  })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              >
                                <option value="standard">Standard</option>
                                <option value="express">Express</option>
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Payment Method</span>
                              <select
                                value={orderDraft.paymentMethod}
                                onChange={(e) =>
                                  setOrderDraft({
                                    ...orderDraft,
                                    paymentMethod:
                                      e.target.value === 'crypto' ? 'crypto' : 'bank_transfer',
                                  })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              >
                                <option value="bank_transfer">Bank Transfer</option>
                                <option value="crypto">Cryptocurrency (5% off)</option>
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-semibold text-[#3D4650]">Order Status</span>
                              <select
                                value={orderDraft.status}
                                onChange={(e) =>
                                  setOrderDraft({
                                    ...orderDraft,
                                    status: e.target.value as OrderStatus,
                                  })
                                }
                                className="h-9 rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              >
                                {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          {/* Editable Order Line Items */}
                          <div className="flex flex-col gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#0E1116]">
                              Line Items
                            </span>
                            <div className="rounded-lg border border-[#E3E1DA] bg-white divide-y divide-[#E3E1DA]">
                              {orderDraft.items.map((item, itemIdx) => (
                                <div
                                  key={`${item.productId}-${itemIdx}`}
                                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <span className="font-semibold text-[#0E1116]">
                                    {item.productName}{' '}
                                    <span className="text-[#5B6470] font-normal">
                                      ({item.variant})
                                    </span>
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <label className="flex items-center gap-1.5">
                                      <span className="text-[#5B6470]">Qty</span>
                                      <input
                                        type="number"
                                        min={1}
                                        value={item.quantity}
                                        onChange={(e) => {
                                          const nextQty = Math.max(
                                            1,
                                            Number.parseInt(e.target.value, 10) || 1,
                                          )
                                          setOrderDraft({
                                            ...orderDraft,
                                            items: orderDraft.items.map((it, i) =>
                                              i === itemIdx ? { ...it, quantity: nextQty } : it,
                                            ),
                                          })
                                        }}
                                        className="w-16 h-8 rounded border border-[#CFCDC5] px-2 text-center font-bold text-xs"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      disabled={orderDraft.items.length <= 1}
                                      onClick={() =>
                                        setOrderDraft({
                                          ...orderDraft,
                                          items: orderDraft.items.filter((_, i) => i !== itemIdx),
                                        })
                                      }
                                      className="h-8 px-2.5 rounded border border-error/40 text-[11px] font-bold text-error hover:bg-error hover:text-white disabled:opacity-40"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <select
                                aria-label="Select product to add to order"
                                value={addOrderProductId}
                                onChange={(e) => setAddOrderProductId(e.target.value)}
                                className="h-9 flex-1 min-w-[200px] rounded-md border border-[#CFCDC5] bg-white px-2.5 text-xs"
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({formatWholesalePrice(p.price, wholesaleConfig)})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  const prod = products.find((p) => p.id === addOrderProductId)
                                  if (!prod) return
                                  const existingIdx = orderDraft.items.findIndex(
                                    (it) => it.productId === prod.id && it.variant === 'Standard',
                                  )
                                  if (existingIdx >= 0) {
                                    setOrderDraft({
                                      ...orderDraft,
                                      items: orderDraft.items.map((it, i) =>
                                        i === existingIdx
                                          ? { ...it, quantity: it.quantity + 1 }
                                          : it,
                                      ),
                                    })
                                  } else {
                                    setOrderDraft({
                                      ...orderDraft,
                                      items: [
                                        ...orderDraft.items,
                                        {
                                          productId: prod.id,
                                          productName: prod.name,
                                          variant: 'Standard',
                                          quantity: 1,
                                        },
                                      ],
                                    })
                                  }
                                }}
                                className="h-9 px-3 rounded-md border border-[#0E1116] bg-white text-xs font-bold text-[#0E1116] hover:bg-paper"
                              >
                                + Add Item
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E3E1DA]">
                            <button
                              type="button"
                              onClick={cancelEditOrder}
                              disabled={orderActionBusy === ord.id}
                              className="h-9 px-4 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold text-[#3D4650] hover:text-[#0E1116]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveOrderEdit()}
                              disabled={orderActionBusy === ord.id}
                              className="h-9 px-4 rounded-md bg-accent text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-hover disabled:opacity-50"
                            >
                              {orderActionBusy === ord.id ? 'Saving...' : 'Save Order Changes'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg bg-paper/70 border border-[#E3E1DA] p-3 text-xs space-y-1">
                          {ord.lines.map((line, idx) => (
                            <div key={idx} className="flex justify-between gap-4">
                              <span>
                                {line.quantity}× {line.productName} ({line.variant})
                              </span>
                              <span className="font-semibold">
                                {formatWholesalePrice(line.lineTotalMinor, wholesaleConfig)}
                              </span>
                            </div>
                          ))}
                          {ord.cryptoDiscountMinor > 0 && (
                            <div className="flex justify-between text-[#5D0261] font-semibold pt-1 border-t border-[#E3E1DA]">
                              <span>Crypto 5% Discount</span>
                              <span>
                                −{formatWholesalePrice(ord.cryptoDiscountMinor, wholesaleConfig)}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between text-[#5B6470] pt-1 border-t border-[#E3E1DA]">
                            <span>Shipping</span>
                            <span>
                              {formatWholesalePrice(ord.deliveryCostMinor, wholesaleConfig)}
                            </span>
                          </div>
                          {ord.shipment?.trackingNumber && (
                            <div className="flex justify-between text-[#0B5D4E] font-semibold pt-1 border-t border-[#E3E1DA]">
                              <span>Tracking ({ord.shipment.carrier})</span>
                              <span>{ord.shipment.trackingNumber}</span>
                            </div>
                          )}
                          {ord.emailBounced && (
                            <div className="text-error font-semibold pt-1 border-t border-[#E3E1DA]">
                              ⚠ Customer email bounced
                              {ord.emailBounceReason ? `: ${ord.emailBounceReason}` : ''}. Contact
                              via WhatsApp or phone.
                            </div>
                          )}
                        </div>
                      )}

                      {timelineOrderId === ord.id && (
                        <div className="rounded-xl border border-[#E3E1DA] bg-paper/50 p-4 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <h3 className="font-display font-bold text-sm uppercase text-[#0E1116]">
                              Customer Communications ({(timelinesByOrder[ord.id] || []).length})
                            </h3>
                            {orderUpdateEmailsEnabled && (
                              <button
                                type="button"
                                onClick={() => setUpdateModalOrder(ord)}
                                className="text-xs font-bold text-accent underline"
                              >
                                + Send Update Email
                              </button>
                            )}
                          </div>
                          {loadingTimelineId === ord.id ? (
                            <p className="text-xs text-[#5B6470]">Loading communications...</p>
                          ) : (timelinesByOrder[ord.id] || []).length === 0 ? (
                            <p className="text-xs text-[#5B6470]">
                              No manual or logged status emails recorded for this order yet.
                            </p>
                          ) : (
                            <div className="divide-y divide-[#E3E1DA] rounded-lg border border-[#E3E1DA] bg-white">
                              {(timelinesByOrder[ord.id] || []).map((entry) => (
                                <div
                                  key={entry.id}
                                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-[#0E1116] truncate">
                                        {entry.subject}
                                      </span>
                                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-paper border border-[#E3E1DA]">
                                        {entry.source} · {entry.status}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-[#5B6470] mt-0.5">
                                      To {entry.recipient} ·{' '}
                                      {new Date(entry.createdAt).toLocaleString('en-GB')}
                                      {entry.adminUserEmail ? ` · by ${entry.adminUserEmail}` : ''}
                                      {entry.lastError ? ` · Error: ${entry.lastError}` : ''}
                                    </p>
                                  </div>
                                  {entry.renderedHtml && (
                                    <button
                                      type="button"
                                      onClick={() => setViewingEmailEntry(entry)}
                                      className="h-8 px-3 rounded-md border border-[#CFCDC5] text-xs font-bold text-[#0E1116] hover:bg-paper"
                                    >
                                      View Email
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: INQUIRIES ───────────────────────────── */}
        {activeTab === 'inquiries' && (
          <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-display font-bold text-xl uppercase text-[#0E1116]">
              Submitted Bulk Inquiries ({inquiries.length})
            </h2>

            {inquiries.length === 0 ? (
              <p className="text-sm text-[#5B6470] py-6 text-center">
                No large-order inquiries submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E3E1DA]">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="py-4 flex flex-col gap-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-bold text-[#0E1116]">
                          {inq.name} · {inq.email} {inq.phone ? `· ${inq.phone}` : ''}
                        </span>
                        <div className="text-xs text-[#5D0261] font-semibold mt-0.5">
                          {inq.estimatedQuantity} units
                          {inq.productInterest ? ` · ${inq.productInterest}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={`mailto:${inq.email}?subject=${encodeURIComponent(`Re: Pharmaqo Wholesale Quote (${inq.estimatedQuantity} units)`)}`}
                          className="px-3 py-1.5 rounded border border-[#CFCDC5] text-xs font-semibold hover:border-accent"
                        >
                          Email
                        </a>
                        <select
                          aria-label={`Inquiry status for ${inq.name}`}
                          value={inq.status}
                          onChange={(e) =>
                            void handleInquiryStatusChange(
                              inq.id,
                              e.target.value as WholesaleInquiryRecord['status'],
                            )
                          }
                          className="h-8 rounded-md border border-[#0E1116] px-2 text-xs font-bold bg-white"
                        >
                          {Object.entries(INQUIRY_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className="text-xs text-[#3D4650] bg-paper/60 rounded-lg p-3 border border-[#E3E1DA]">
                      {inq.message}
                    </p>
                    <span className="text-[11px] text-[#5B6470]">
                      {new Date(inq.createdAt).toLocaleString('en-GB')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2B: CONTACT MESSAGES & SUBSCRIBERS ────── */}
        {activeTab === 'messages' && (
          <div className="flex flex-col gap-6">
            <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <h2 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                Customer Support Messages ({contactMessages.length})
              </h2>

              {contactMessages.length === 0 ? (
                <p className="text-sm text-[#5B6470] py-6 text-center">
                  No support messages received yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E3E1DA]">
                  {contactMessages.map((msg) => (
                    <div key={msg.id} className="py-4 flex flex-col gap-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="font-mono text-xs font-bold text-[#5D0261] mr-2">
                            {msg.reference}
                          </span>
                          <span className="font-bold text-[#0E1116]">
                            {msg.name} · {msg.email}
                          </span>
                          {msg.subject && (
                            <div className="text-xs text-[#5B6470] mt-0.5">
                              Subject: <strong className="text-[#0E1116]">{msg.subject}</strong>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <a
                            href={`mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject || 'Pharmaqo Support'} (${msg.reference})`)}`}
                            className="px-3 py-1.5 rounded border border-[#CFCDC5] text-xs font-semibold hover:border-accent"
                          >
                            Reply
                          </a>
                          <select
                            aria-label={`Message status for ${msg.reference}`}
                            value={msg.status}
                            onChange={(e) =>
                              void handleContactStatusChange(
                                msg.id,
                                e.target.value as ContactMessageRecord['status'],
                              )
                            }
                            className="h-8 rounded-md border border-[#0E1116] px-2 text-xs font-bold bg-white"
                          >
                            {Object.entries(CONTACT_STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <p className="text-xs text-[#3D4650] bg-paper/60 rounded-lg p-3 border border-[#E3E1DA] whitespace-pre-wrap">
                        {msg.message}
                      </p>
                      <span className="text-[11px] text-[#5B6470]">
                        {new Date(msg.createdAt).toLocaleString('en-GB')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-4">
              <h2 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                Newsletter Subscribers ({subscribers.length})
              </h2>
              {subscribers.length === 0 ? (
                <p className="text-sm text-[#5B6470] py-4 text-center">
                  No newsletter subscribers yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E3E1DA] text-xs">
                  {subscribers.map((sub) => (
                    <div
                      key={sub.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-[#0E1116]">{sub.email}</span>
                      <span className="text-[#5B6470]">
                        {sub.source} · {new Date(sub.createdAt).toLocaleString('en-GB')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TAB 3: WHOLESALE SETTINGS ──────────────────── */}
        {activeTab === 'wholesale' &&
          settings &&
          (() => {
            const seasonalPromo = getSeasonalPromoConfig()
            const seasonalActive = isSeasonalPromoActive(seasonalPromo)
            return (
              <div className="flex flex-col gap-6">
                <div className="bg-white border border-[#E3E1DA] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                          seasonalActive
                            ? 'bg-[#EEFBF7] text-[#0B5D4E] border border-[#19C3A6]/40'
                            : 'bg-[#F3F4F6] text-[#4B5563] border border-[#D1D5DB]'
                        }`}
                      >
                        {seasonalActive ? 'Promo Live' : 'Promo Inactive'}
                      </span>
                      <span className="text-xs font-mono text-[#5B6470]">{seasonalPromo.id}</span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#0E1116]">
                      {seasonalPromo.name}
                    </h3>
                    <p className="text-xs text-[#5B6470] mt-1">
                      {seasonalPromo.startAt} → {seasonalPromo.endAt} · Spend &amp; Save (£12 off
                      £120+, £25 off £200+) + Free UK Delivery at £180+. Kill switch:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-paper text-[#0E1116]">
                        SEASONAL_PROMO_ENABLED=false
                      </code>
                    </p>
                  </div>
                  <Link
                    href="/deals"
                    target="_blank"
                    className="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-lg border border-[#E3E1DA] text-xs font-bold uppercase tracking-wider text-[#0E1116] hover:border-accent hover:text-accent transition-colors"
                  >
                    View /deals ↗
                  </Link>
                </div>
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white border border-[#E3E1DA] rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-8"
                >
                  {/* Global Controls */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    <label className="flex items-center justify-between p-4 rounded-xl border border-[#E3E1DA] bg-paper/50 cursor-pointer">
                      <div>
                        <span className="font-bold text-sm text-[#0E1116] block">
                          Wholesale Pricing Enabled
                        </span>
                        <span className="text-xs text-[#5B6470]">
                          Master switch across storefront
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.enabled}
                        onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                        className="h-5 w-5 accent-accent"
                      />
                    </label>

                    <label className="flex items-center justify-between p-4 rounded-xl border border-[#E3E1DA] bg-paper/50 cursor-pointer">
                      <div>
                        <span className="font-bold text-sm text-[#0E1116] block">
                          Count Across Variants
                        </span>
                        <span className="text-xs text-[#5B6470]">
                          Sum quantities across SKU packs
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.countAcrossVariants}
                        onChange={(e) =>
                          setSettings({ ...settings, countAcrossVariants: e.target.checked })
                        }
                        className="h-5 w-5 accent-accent"
                      />
                    </label>

                    <label className="flex items-center justify-between p-4 rounded-xl border border-[#E3E1DA] bg-paper/50 cursor-pointer">
                      <div>
                        <span className="font-bold text-sm text-[#0E1116] block">
                          Stack With Sale Prices
                        </span>
                        <span className="text-xs text-[#5B6470]">
                          Off = whichever price is lower (recommended)
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.stackWithSale}
                        onChange={(e) =>
                          setSettings({ ...settings, stackWithSale: e.target.checked })
                        }
                        className="h-5 w-5 accent-accent"
                      />
                    </label>

                    <div>
                      <label
                        htmlFor="admin-moq"
                        className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                      >
                        Minimum Order Quantity (MOQ)
                      </label>
                      <input
                        id="admin-moq"
                        type="number"
                        min={1}
                        value={settings.moq}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            moq: Math.max(1, Number.parseInt(e.target.value, 10) || 6),
                          })
                        }
                        className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-counting-mode"
                        className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                      >
                        Tier Counting Mode (Mix &amp; Match)
                      </label>
                      <select
                        id="admin-counting-mode"
                        value={settings.tierCountingMode || 'wholeCart'}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            tierCountingMode: e.target.value as
                              'wholeCart' | 'perCategory' | 'perProduct',
                          })
                        }
                        className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm bg-white"
                      >
                        <option value="wholeCart">Whole Cart (Mix &amp; Match across SKUs)</option>
                        <option value="perCategory">Per Category</option>
                        <option value="perProduct">Per Product</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-email-notify"
                        className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                      >
                        Inquiry Notification Email
                      </label>
                      <input
                        id="admin-email-notify"
                        type="email"
                        value={settings.notificationEmail}
                        onChange={(e) =>
                          setSettings({ ...settings, notificationEmail: e.target.value })
                        }
                        className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="admin-wa"
                        className="block text-xs font-semibold text-[#0E1116] mb-1.5"
                      >
                        WhatsApp Number (digits only)
                      </label>
                      <input
                        id="admin-wa"
                        type="text"
                        placeholder="Configured via server env"
                        value={settings.whatsappNumber}
                        onChange={(e) =>
                          setSettings({ ...settings, whatsappNumber: e.target.value })
                        }
                        className="w-full h-11 rounded-md border border-[#CFCDC5] px-3 text-sm"
                      />
                    </div>
                  </div>

                  {/* Tiers Table */}
                  <div>
                    <h2 className="font-display font-bold text-xl uppercase text-[#0E1116] mb-3">
                      Quantity Tier Rules
                    </h2>
                    <div className="overflow-x-auto border border-[#E3E1DA] rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-paper text-[#0E1116] font-display uppercase tracking-wider border-b border-[#E3E1DA]">
                          <tr>
                            <th scope="col" className="px-4 py-3">
                              Label
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Min Qty
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Max Qty (blank = ∞)
                            </th>
                            <th scope="col" className="px-4 py-3">
                              Discount %
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E3E1DA]">
                          {settings.tiers.map((tier, idx) => (
                            <tr key={tier.id}>
                              <td className="px-4 py-2.5">
                                <input
                                  type="text"
                                  value={tier.label}
                                  onChange={(e) => updateTier(idx, { label: e.target.value })}
                                  className="h-9 w-full rounded border border-[#CFCDC5] px-2.5 text-xs"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={tier.minQty}
                                  onChange={(e) =>
                                    updateTier(idx, {
                                      minQty: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                                    })
                                  }
                                  className="h-9 w-24 rounded border border-[#CFCDC5] px-2.5 text-xs"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="number"
                                  min={1}
                                  placeholder="Unlimited"
                                  value={tier.maxQty ?? ''}
                                  onChange={(e) =>
                                    updateTier(idx, {
                                      maxQty:
                                        e.target.value === ''
                                          ? null
                                          : Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                                    })
                                  }
                                  className="h-9 w-28 rounded border border-[#CFCDC5] px-2.5 text-xs"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={90}
                                  value={tier.discountPercent}
                                  onChange={(e) =>
                                    updateTier(idx, {
                                      discountPercent: Math.max(
                                        0,
                                        Math.min(90, Number.parseInt(e.target.value, 10) || 0),
                                      ),
                                    })
                                  }
                                  className="h-9 w-24 rounded border border-[#CFCDC5] px-2.5 text-xs font-bold"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Category & Product Opt-Outs */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="border border-[#E3E1DA] rounded-xl p-4 flex flex-col gap-3">
                      <h3 className="font-display font-bold text-base uppercase text-[#0E1116]">
                        Category Wholesale Opt-Out
                      </h3>
                      <div className="flex gap-2">
                        <select
                          value={overrideCategorySlug}
                          onChange={(e) => setOverrideCategorySlug(e.target.value)}
                          className="flex-1 h-11 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                        >
                          {categories.map((c) => (
                            <option key={c.slug} value={c.slug}>
                              {c.name}{' '}
                              {settings.categoryRules[c.slug]?.optOut
                                ? '(Opted Out)'
                                : '(Eligible)'}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => toggleCategoryOptOut(overrideCategorySlug)}
                          className="h-11 px-4 rounded-md border border-[#0E1116] text-xs font-bold"
                        >
                          {settings.categoryRules[overrideCategorySlug]?.optOut
                            ? 'Enable Wholesale'
                            : 'Opt Out'}
                        </button>
                      </div>
                    </div>

                    <div className="border border-[#E3E1DA] rounded-xl p-4 flex flex-col gap-3">
                      <h3 className="font-display font-bold text-base uppercase text-[#0E1116]">
                        Product Wholesale Opt-Out
                      </h3>
                      <div className="flex gap-2">
                        <select
                          value={overrideProductId}
                          onChange={(e) => setOverrideProductId(e.target.value)}
                          className="flex-1 h-11 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}{' '}
                              {settings.productOverrides[p.id]?.optOut
                                ? '(Opted Out)'
                                : '(Eligible)'}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => toggleProductOptOut(overrideProductId)}
                          className="h-11 px-4 rounded-md border border-[#0E1116] text-xs font-bold"
                        >
                          {settings.productOverrides[overrideProductId]?.optOut
                            ? 'Enable Wholesale'
                            : 'Opt Out'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    {saveMessage && (
                      <span className="text-xs font-semibold text-[#5D0261]">✓ {saveMessage}</span>
                    )}
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="ml-auto min-h-[48px] px-7 rounded-md bg-accent text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-accent-hover"
                    >
                      {savingSettings ? 'Saving...' : 'Save Wholesale Settings'}
                    </button>
                  </div>
                </form>
              </div>
            )
          })()}

        {/* ── TAB 4: CATALOG & LAB QA ────────────────────── */}
        {activeTab === 'catalog' && (
          <div className="bg-white border border-[#E3E1DA] rounded-2xl p-6 shadow-sm flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-xl uppercase text-[#0E1116]">
                  Catalog &amp; Lab Verification
                </h2>
                <p className="text-xs text-[#5B6470]">
                  All retail, wholesale, catalog, and batch QA links managed from one portal.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/batch-results"
                  className="px-3.5 py-2 rounded-md border border-[#E3E1DA] text-xs font-bold hover:border-accent"
                >
                  Batch QA Reports →
                </Link>
                <Link
                  href="/lab-test"
                  className="px-3.5 py-2 rounded-md border border-[#E3E1DA] text-xs font-bold hover:border-accent"
                >
                  Lab Tests →
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Filter SKUs by name or handle..."
                className="h-10 min-w-[220px] rounded-md border border-[#CFCDC5] px-3 text-xs bg-white focus:outline-none focus:border-accent"
              />
              <select
                value={catalogCategory}
                onChange={(e) => setCatalogCategory(e.target.value)}
                className="h-10 rounded-md border border-[#CFCDC5] px-3 text-xs bg-white"
              >
                <option value="all">All categories ({categories.length})</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name} ({c.productCount})
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto border border-[#E3E1DA] rounded-xl max-h-[520px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-paper text-[#0E1116] font-display uppercase tracking-wider border-b border-[#E3E1DA] sticky top-0">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Product
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Category
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Retail Price
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Crypto (5% Off)
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Link
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E1DA]">
                  {filteredCatalog.map((prod) => (
                    <tr key={prod.id} className="hover:bg-paper/40">
                      <td className="px-4 py-2.5 font-semibold text-[#0E1116]">{prod.name}</td>
                      <td className="px-4 py-2.5 text-[#5B6470]">{prod.category}</td>
                      <td className="px-4 py-2.5 font-bold">
                        {formatWholesalePrice(prod.price, wholesaleConfig)}
                      </td>
                      <td className="px-4 py-2.5 text-[#5D0261] font-semibold">
                        {formatWholesalePrice(
                          prod.price - Math.round(prod.price * 0.05),
                          wholesaleConfig,
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          href={`/product/${prod.handle}`}
                          className="text-[#5D0261] underline font-semibold hover:text-[#0E1116]"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 5: AUTO BLOG & CONTENT CALENDAR ────────── */}
        {activeTab === 'blog' && <AdminBlogPanel />}

        {/* ── TAB 6: LIVE SOCIAL PROOF CONTROLS ──────────── */}
        {activeTab === 'social-proof' && <AdminSocialProofPanel />}
      </div>

      {updateModalOrder && (
        <OrderUpdateModal
          order={updateModalOrder}
          wholesaleConfig={wholesaleConfig}
          onClose={() => setUpdateModalOrder(null)}
          onSent={(updatedOrder, newEntry) => {
            setOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)))
            setTimelinesByOrder((prev) => ({
              ...prev,
              [updatedOrder.id]: [newEntry, ...(prev[updatedOrder.id] || [])],
            }))
            setTimelineOrderId(updatedOrder.id)
            setUpdateModalOrder(null)
          }}
        />
      )}

      {viewingEmailEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sent email viewer"
        >
          <div className="bg-white border border-[#E3E1DA] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E3E1DA] bg-paper flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-[#0E1116] truncate">
                  {viewingEmailEntry.subject}
                </h3>
                <p className="text-[11px] text-[#5B6470]">
                  To {viewingEmailEntry.recipient} ·{' '}
                  {new Date(viewingEmailEntry.createdAt).toLocaleString('en-GB')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingEmailEntry(null)}
                className="h-8 px-3 rounded-md border border-[#CFCDC5] bg-white text-xs font-bold"
              >
                Close
              </button>
            </div>
            <div className="p-4 bg-paper flex-1 overflow-auto">
              <iframe
                title="Sent email content"
                sandbox=""
                srcDoc={viewingEmailEntry.renderedHtml || ''}
                className="w-full h-[460px] bg-white rounded-lg border border-[#E3E1DA]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
