'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const SMARTSUPP_KEY = '0bdb3fb9e0920fff6f5fa54237b5821e00ff112f'
const ADMIN_ROUTE_RE = /^(\/[a-z]{2})?\/admin(\/|$)/i

declare global {
  interface Window {
    _smartsupp?: Record<string, unknown>
    smartsupp?: ((...args: unknown[]) => void) & { _?: unknown[] }
  }
}

export default function SmartsuppWidget() {
  const pathname = usePathname()
  const isAdmin = ADMIN_ROUTE_RE.test(pathname ?? '')

  useEffect(() => {
    if (isAdmin) {
      try {
        window.smartsupp?.('chat:close')
        window.smartsupp?.('chat:hide')
      } catch {
        // Ignore if Smartsupp has not finished initializing
      }
      return
    }

    window._smartsupp = window._smartsupp || {}
    window._smartsupp.key = SMARTSUPP_KEY
    window._smartsupp.orientation = 'right'
    window._smartsupp.offsetY = window.innerWidth < 768 ? 78 : 20

    const alreadyInjected = Boolean(
      document.querySelector('script[src*="smartsuppchat.com/loader.js"]'),
    )

    if (!window.smartsupp && !alreadyInjected) {
      const api = function (...args: unknown[]) {
        api._.push(args)
      } as ((...args: unknown[]) => void) & { _: unknown[] }
      api._ = []
      window.smartsupp = api

      const script = document.createElement('script')
      script.type = 'text/javascript'
      script.charset = 'utf-8'
      script.async = true
      script.src = 'https://www.smartsuppchat.com/loader.js?'
      const firstScript = document.getElementsByTagName('script')[0]
      if (firstScript?.parentNode) {
        firstScript.parentNode.insertBefore(script, firstScript)
      } else {
        document.head.appendChild(script)
      }
    } else {
      try {
        window.smartsupp?.('chat:show')
      } catch {
        // Ignore until loader initializes
      }
    }
  }, [isAdmin])

  if (!isAdmin) return null

  return (
    <style id="smartsupp-admin-hide">
      {`
        #chat-application,
        #smartsupp-widget-container,
        [id*="smartsupp"],
        iframe[title*="Smartsupp" i],
        iframe[src*="smartsupp"] {
          display: none !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
      `}
    </style>
  )
}
