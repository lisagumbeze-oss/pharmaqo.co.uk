'use client'

import React from 'react'
import {
  buildContactHref,
  contactChannelsConfig,
  getEnabledChannels,
  type ContactChannel,
  type ContactContextType,
  type ContactLocation,
} from '@/lib/contact-channels'
import { trackWholesaleEvent } from '@/lib/analytics'

export interface ContactChannelIconsProps {
  /** Visual layout variant */
  variant: 'product' | 'card' | 'buttons' | 'inline'
  /** Analytics location identifier */
  location: ContactLocation
  /** Context type for server-side message builder */
  ctx?: ContactContextType
  /** Product ID / handle */
  productId?: string
  /** Product display name (for accessible aria-label/title only) */
  productName?: string
  /** Product category slug (for analytics & wholesale category fallback) */
  category?: string
  /** Selected variant label */
  variantLabel?: string
  /** Selected quantity */
  qty?: number
  /** Cart or wholesale items */
  items?: { id: string; qty: number; variant?: string }[]
  /** Optional invoice reference */
  invoiceRef?: string
  /** Signed expiring order token */
  orderToken?: string
  /** Relative page path */
  page?: string
  /** Page title */
  title?: string
  /** Optional caption shown next to icons (never contains number/username) */
  caption?: string
  /** Dark surface styling (e.g. footer) */
  dark?: boolean
  /** Extra wrapper classes */
  className?: string
}

function getChannelAccessibleLabel(channel: ContactChannel, productName?: string): string {
  if (productName) {
    return channel === 'whatsapp'
      ? `Chat on WhatsApp about ${productName}`
      : `Message us on Telegram about ${productName}`
  }
  return channel === 'whatsapp' ? 'Chat on WhatsApp' : 'Message us on Telegram'
}

function getChannelStyleClasses(channel: ContactChannel, dark = false): string {
  const style = contactChannelsConfig.iconStyle

  if (style === 'mono') {
    return dark
      ? 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
      : 'bg-[#0E1116] text-white hover:bg-black border border-[#0E1116]'
  }

  if (style === 'themed') {
    return 'bg-accent text-white hover:bg-accent-hover border border-accent'
  }

  // Default: 'brand'
  if (channel === 'whatsapp') {
    return 'bg-[#25D366] text-white hover:bg-[#1FB858] shadow-sm'
  }
  return 'bg-[#229ED9] text-white hover:bg-[#1B8BC2] shadow-sm'
}

export default function ContactChannelIcons({
  variant,
  location,
  ctx,
  productId,
  productName,
  category,
  variantLabel,
  qty,
  items,
  invoiceRef,
  orderToken,
  page,
  title,
  caption,
  dark = false,
  className = '',
}: ContactChannelIconsProps) {
  const channels = getEnabledChannels()
  if (channels.length === 0) return null

  const pageType = ctx || (productId ? 'product' : 'general')

  const handleClick = (channel: ContactChannel) => {
    trackWholesaleEvent('contact_click', {
      channel,
      location,
      product_id: productId,
      category,
      page_type: pageType,
    })
  }

  const getHref = (channel: ContactChannel) =>
    buildContactHref(channel, {
      ctx,
      productId,
      variant: variantLabel,
      qty,
      items,
      category,
      invoiceRef,
      orderToken,
      page,
      title,
      location,
    })

  // 1. Product card compact icon row (reserved 44px height slot, 44px touch target, 36px visual circle)
  if (variant === 'card') {
    return (
      <div
        className={`flex items-center justify-between gap-2 pt-1.5 border-t border-[#F6F5F1] min-h-[44px] ${className}`}
      >
        <span className="text-[11px] font-medium text-[#5B6470]">Ask about this</span>
        <div className="flex items-center gap-1">
          {channels.map((channel) => {
            const label = getChannelAccessibleLabel(channel, productName)
            return (
              <a
                key={channel}
                href={getHref(channel)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                aria-label={label}
                title={label}
                onClick={() => handleClick(channel)}
                className="group inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-150 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 ${getChannelStyleClasses(channel, dark)}`}
                >
                  <svg width="18" height="18" aria-hidden="true" focusable="false">
                    <use href={channel === 'whatsapp' ? '#icon-whatsapp' : '#icon-telegram'} />
                  </svg>
                </span>
              </a>
            )
          })}
        </div>
      </div>
    )
  }

  // 2. Product page buy-box icon row (under Add to Cart, keeps primary CTA dominant)
  if (variant === 'product') {
    return (
      <div
        className={`flex items-center justify-between gap-3 rounded-lg border border-[#E3E1DA] bg-white px-4 py-2 min-h-[56px] ${className}`}
      >
        <span className="text-xs font-semibold text-[#3D4650]">
          {caption || 'Ask about this product'}
        </span>
        <div className="flex items-center gap-2">
          {channels.map((channel) => {
            const label = getChannelAccessibleLabel(channel, productName)
            return (
              <a
                key={channel}
                href={getHref(channel)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                aria-label={label}
                title={label}
                onClick={() => handleClick(channel)}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${getChannelStyleClasses(channel, dark)}`}
              >
                <svg width="21" height="21" aria-hidden="true" focusable="false">
                  <use href={channel === 'whatsapp' ? '#icon-whatsapp' : '#icon-telegram'} />
                </svg>
              </a>
            )
          })}
        </div>
      </div>
    )
  }

  // 3. Labelled brand buttons (Contact page, Wholesale inquiry, Order confirmation, 404, Empty search)
  if (variant === 'buttons') {
    return (
      <div className={`flex flex-wrap items-center gap-2.5 ${className}`}>
        {channels.map((channel) => {
          const label = getChannelAccessibleLabel(channel, productName)
          const buttonText = channel === 'whatsapp' ? 'Chat on WhatsApp' : 'Message on Telegram'
          return (
            <a
              key={channel}
              href={getHref(channel)}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={label}
              title={label}
              onClick={() => handleClick(channel)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md px-4 font-display text-xs font-bold uppercase tracking-wider transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${getChannelStyleClasses(channel, dark)}`}
            >
              <svg width="18" height="18" aria-hidden="true" focusable="false">
                <use href={channel === 'whatsapp' ? '#icon-whatsapp' : '#icon-telegram'} />
              </svg>
              <span>{buttonText}</span>
            </a>
          )
        })}
      </div>
    )
  }

  // 4. Inline icon cluster (Cart, Wholesale summary, Footer)
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {caption && (
        <span className={`text-xs font-semibold ${dark ? 'text-[#C9CDD2]' : 'text-[#3D4650]'}`}>
          {caption}
        </span>
      )}
      <div className="flex items-center gap-2">
        {channels.map((channel) => {
          const label = getChannelAccessibleLabel(channel, productName)
          return (
            <a
              key={channel}
              href={getHref(channel)}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={label}
              title={label}
              onClick={() => handleClick(channel)}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${getChannelStyleClasses(channel, dark)}`}
            >
              <svg width="20" height="20" aria-hidden="true" focusable="false">
                <use href={channel === 'whatsapp' ? '#icon-whatsapp' : '#icon-telegram'} />
              </svg>
            </a>
          )
        })}
      </div>
    </div>
  )
}
