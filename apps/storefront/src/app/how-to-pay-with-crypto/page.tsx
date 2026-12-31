import Link from 'next/link'
import { buildBreadcrumbSchema, buildPageMetadata, buildWebPageSchema } from '@/lib/seo'
import JsonLd from '@/components/json-ld'
import HowToPayCryptoGuide from '@/components/how-to-pay-crypto-guide'

const CRYPTO_TITLE = 'How to Buy & Pay with Crypto (Save 5%)'
const CRYPTO_DESC =
  'Step-by-step guide to paying with Bitcoin (BTC), USDT, or USDC in GBP on Pharmaqo Labs UK using MoonPay, buy.bitcoin.com, or Coinbase for an automatic 5% discount at checkout.'

export const metadata = buildPageMetadata({
  title: CRYPTO_TITLE,
  description: CRYPTO_DESC,
  path: '/how-to-pay-with-crypto',
})

export default function HowToPayWithCryptoPage() {
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'How to Pay with Crypto', path: '/how-to-pay-with-crypto' },
  ])
  const pageSchema = buildWebPageSchema({
    type: 'WebPage',
    name: CRYPTO_TITLE,
    description: CRYPTO_DESC,
    path: '/how-to-pay-with-crypto',
  })

  return (
    <div className="w-full bg-[#F6F5F1] py-10 sm:py-14">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={pageSchema} />

      <div className="mx-auto max-w-5xl px-6 sm:px-8">
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex items-center gap-2 text-xs text-[#5B6470]"
        >
          <Link href="/" className="hover:text-accent transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="font-medium text-[#0E1116]">How to Pay with Crypto</span>
        </nav>

        <HowToPayCryptoGuide />
      </div>
    </div>
  )
}
