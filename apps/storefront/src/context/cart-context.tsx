'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type {
  PricedCartLine,
  PricedCartResult,
  WholesalePricingConfig,
} from '@pharmaqo/calculators'
import { getProductByHandle, products } from '@/lib/data'
import {
  getStorefrontWholesaleConfig,
  priceStorefrontCart,
  resolveVariantBasePriceMinor,
} from '@/lib/wholesale'
import { trackWholesaleEvent } from '@/lib/analytics'
import {
  evaluateSeasonalPromo,
  getSeasonalPromoConfig,
  type SeasonalPromoEvaluation,
} from '@/lib/promo'

const STORAGE_KEY = 'pharmaqo_cart_v1'

export interface CartItem {
  id: string
  name: string
  variant?: string
  price: number // effective unit price in pence (automatically synced with wholesale tier)
  baseUnitPrice?: number // retail unit price before tier discount
  quantity: number
  tubColor?: string
  image?: string
  tierLabel?: string
  discountPercent?: number
  savingsMinor?: number
}

interface CartContextValue {
  items: CartItem[]
  pricedLines: PricedCartLine[]
  pricedCart: PricedCartResult
  wholesaleConfig: WholesalePricingConfig
  refreshWholesaleConfig: () => Promise<void>
  isOpen: boolean
  openCart: () => void
  closeCart: () => void
  addItem: (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => void
  addManyItems: (newItems: (Omit<CartItem, 'quantity'> & { quantity?: number })[]) => void
  removeItem: (id: string, variant?: string) => void
  updateQuantity: (id: string, qty: number, variant?: string) => void
  clearCart: () => void
  itemCount: number
  subtotal: number // post-discount subtotal in pence
  retailSubtotal: number // pre-discount retail subtotal in pence
  totalSavings: number // pence saved via bulk pricing
  promoEvaluation: SeasonalPromoEvaluation
  promoDiscountMinor: number
  hasBulkDiscount: boolean
  freeDeliveryThreshold: number // pence (£180 = 18000 during Winter campaign)
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [hydrated, setHydrated] = useState(false)
  const [rawItems, setRawItems] = useState<CartItem[]>([])
  const [wholesaleConfig, setWholesaleConfig] = useState<WholesalePricingConfig>(() =>
    getStorefrontWholesaleConfig(),
  )

  const refreshWholesaleConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/wholesale/settings', { cache: 'no-store' })
      if (res.ok) {
        const data = (await res.json()) as { settings?: Partial<WholesalePricingConfig> }
        if (data.settings) {
          setWholesaleConfig(getStorefrontWholesaleConfig(data.settings))
        }
      }
    } catch {
      // Fallback to default config silently
    }
  }, [])

  // Hydrate cart from localStorage & fetch configurable wholesale rules
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          setRawItems(
            parsed.filter(
              (item) =>
                item &&
                typeof item.id === 'string' &&
                typeof item.quantity === 'number' &&
                item.quantity > 0,
            ),
          )
        }
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    setHydrated(true)
    void refreshWholesaleConfig()
  }, [refreshWholesaleConfig])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rawItems))
    } catch {
      // Ignore storage quota errors
    }
  }, [rawItems, hydrated])

  const pricedCart = useMemo(() => {
    const inputs = rawItems.map((it) => {
      const product = getProductByHandle(it.id) || products.find((p) => p.id === it.id)
      const variantPriceMinor = product
        ? resolveVariantBasePriceMinor(product, it.variant)
        : (it.baseUnitPrice ?? it.price)
      return {
        productId: it.id,
        variantKey: it.variant || 'Standard',
        quantity: it.quantity,
        variantPriceMinor,
      }
    })
    return priceStorefrontCart(inputs, wholesaleConfig)
  }, [rawItems, wholesaleConfig])

  // Merge computed tier pricing back onto CartItem[] for full backwards compatibility
  const items = useMemo<CartItem[]>(() => {
    return rawItems.map((raw) => {
      const keyVariant = raw.variant || 'Standard'
      const pricedLine = pricedCart.lines.find(
        (l) => l.productId === raw.id && l.variantKey === keyVariant,
      )
      const catalogProd = getProductByHandle(raw.id) || products.find((p) => p.id === raw.id)
      if (!pricedLine) return raw
      return {
        ...raw,
        image: raw.image || catalogProd?.image,
        baseUnitPrice: pricedLine.unitResult.effectiveRetailUnitPriceMinor,
        price: pricedLine.unitPriceMinor,
        tierLabel: pricedLine.unitResult.tier.label,
        discountPercent: pricedLine.unitResult.effectiveDiscountPercent,
        savingsMinor: pricedLine.savingsMinor,
      }
    })
  }, [rawItems, pricedCart])

  const subtotal = pricedCart.subtotalMinor
  const retailSubtotal = pricedCart.retailSubtotalMinor
  const totalSavings = pricedCart.totalSavingsMinor
  const itemCount = pricedCart.totalUnits

  const promoEvaluation = useMemo(() => {
    const cfg = getSeasonalPromoConfig()
    return evaluateSeasonalPromo({
      lines: pricedCart.lines.map((line) => {
        const prod =
          getProductByHandle(line.productId) || products.find((p) => p.id === line.productId)
        return {
          productId: line.productId,
          categorySlug: prod?.categorySlug || '',
          lineTotalMinor: line.lineTotalMinor,
          isBulkApplied: line.snapshot.effectiveDiscountPercent > 0,
        }
      }),
      cartSubtotalMinor: subtotal,
      config: cfg,
    })
  }, [pricedCart.lines, subtotal])

  const freeDeliveryThreshold = promoEvaluation.freeUkShippingThresholdMinor

  const openCart = () => setIsOpen(true)
  const closeCart = () => setIsOpen(false)

  const checkAndEmitTierEvent = useCallback(
    (productId: string, newQty: number, previousQty: number) => {
      const priced = priceStorefrontCart([{ productId, quantity: newQty }], wholesaleConfig)
      const line = priced.lines[0]
      if (!line) return
      if (line.unitResult.isBulkApplied) {
        const prevPriced =
          previousQty > 0
            ? priceStorefrontCart([{ productId, quantity: previousQty }], wholesaleConfig)
            : null
        const prevTierId = prevPriced?.lines[0]?.unitResult.tier.id
        if (prevTierId !== line.unitResult.tier.id) {
          trackWholesaleEvent('bulk_tier_reached', {
            productId,
            tier: line.unitResult.tier.label,
            discountPercent: line.unitResult.effectiveDiscountPercent,
            quantity: newQty,
          })
        }
      }
    },
    [wholesaleConfig],
  )

  const addItem = useCallback(
    (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => {
      const qtyToAdd = Math.max(1, Math.floor(item.quantity || 1))
      const targetVariant = item.variant || 'Standard'
      setRawItems((prev) => {
        const existing = prev.find(
          (i) => i.id === item.id && (i.variant || 'Standard') === targetVariant,
        )
        const nextQty = (existing?.quantity || 0) + qtyToAdd
        checkAndEmitTierEvent(item.id, nextQty, existing?.quantity || 0)
        if (qtyToAdd >= wholesaleConfig.moq) {
          trackWholesaleEvent('bulk_add_to_cart', {
            productId: item.id,
            quantity: qtyToAdd,
            source: 'single',
          })
        }
        if (existing) {
          return prev.map((i) =>
            i.id === item.id && (i.variant || 'Standard') === targetVariant
              ? { ...i, quantity: nextQty }
              : i,
          )
        }
        return [
          ...prev,
          {
            ...item,
            variant: targetVariant,
            baseUnitPrice: item.baseUnitPrice ?? item.price,
            quantity: qtyToAdd,
          },
        ]
      })
      setIsOpen(true)
    },
    [checkAndEmitTierEvent, wholesaleConfig.moq],
  )

  const addManyItems = useCallback(
    (newItems: (Omit<CartItem, 'quantity'> & { quantity?: number })[]) => {
      const valid = newItems.filter((it) => (it.quantity || 0) > 0)
      if (valid.length === 0) return

      setRawItems((prev) => {
        const next = [...prev]
        for (const item of valid) {
          const qtyToAdd = Math.max(1, Math.floor(item.quantity || 1))
          const targetVariant = item.variant || 'Standard'
          const idx = next.findIndex(
            (i) => i.id === item.id && (i.variant || 'Standard') === targetVariant,
          )
          if (idx >= 0) {
            const existing = next[idx]!
            next[idx] = { ...existing, quantity: existing.quantity + qtyToAdd }
          } else {
            next.push({
              ...item,
              variant: targetVariant,
              baseUnitPrice: item.baseUnitPrice ?? item.price,
              quantity: qtyToAdd,
            })
          }
        }
        return next
      })

      trackWholesaleEvent('bulk_add_to_cart', {
        lineCount: valid.length,
        totalUnits: valid.reduce((acc, it) => acc + Math.max(1, it.quantity || 1), 0),
        source: 'bulk_builder',
      })
      setIsOpen(true)
    },
    [],
  )

  const removeItem = useCallback((id: string, variant?: string) => {
    setRawItems((prev) =>
      prev.filter((i) => {
        if (i.id !== id) return true
        if (variant !== undefined) {
          return (i.variant || 'Standard') !== (variant || 'Standard')
        }
        return false
      }),
    )
  }, [])

  const updateQuantity = useCallback(
    (id: string, qty: number, variant?: string) => {
      if (qty <= 0) {
        removeItem(id, variant)
        return
      }
      const cleanQty = Math.floor(qty)
      setRawItems((prev) =>
        prev.map((i) => {
          const matchesId = i.id === id
          const matchesVariant =
            variant === undefined || (i.variant || 'Standard') === (variant || 'Standard')
          if (matchesId && matchesVariant) {
            checkAndEmitTierEvent(id, cleanQty, i.quantity)
            return { ...i, quantity: cleanQty }
          }
          return i
        }),
      )
    },
    [checkAndEmitTierEvent, removeItem],
  )

  const clearCart = useCallback(() => {
    setRawItems([])
  }, [])

  return (
    <CartContext.Provider
      value={{
        items,
        pricedLines: pricedCart.lines,
        pricedCart,
        wholesaleConfig,
        refreshWholesaleConfig,
        isOpen,
        openCart,
        closeCart,
        addItem,
        addManyItems,
        removeItem,
        updateQuantity,
        clearCart,
        itemCount,
        subtotal,
        retailSubtotal,
        totalSavings,
        promoEvaluation,
        promoDiscountMinor: promoEvaluation.promoDiscountMinor,
        hasBulkDiscount: pricedCart.hasBulkDiscount,
        freeDeliveryThreshold,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider')
  }
  return ctx
}
