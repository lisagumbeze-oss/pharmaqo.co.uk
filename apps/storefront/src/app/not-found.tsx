import Link from 'next/link'
import { brand } from '@/lib/brand'
import ContactChannelIcons from '@/components/contact-channel-icons'

export default function NotFound() {
  return (
    <div className="w-full bg-[#F6F5F1] py-20 sm:py-28">
      <div className="max-w-[680px] mx-auto px-6 sm:px-8 text-center flex flex-col items-center gap-6">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
          404 · Page Not Found
        </span>
        <h1 className="font-display font-bold text-4xl sm:text-6xl uppercase tracking-[0.02em] text-[#0E1116]">
          We couldn&apos;t find that page
        </h1>
        <p className="text-sm sm:text-base text-[#5B6470] max-w-md leading-relaxed">
          The product, batch report, or page you requested may have moved or no longer exists on{' '}
          {brand.domain}. Use the links below to browse our verified catalog.
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/shop"
            className="inline-flex items-center justify-center min-h-[48px] px-7 bg-[#0E1116] text-[#F6F5F1] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-black transition-colors"
          >
            Browse All Products
          </Link>
          <Link
            href="/wholesale"
            className="inline-flex items-center justify-center min-h-[48px] px-7 border border-[#0E1116] text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:bg-white transition-colors"
          >
            Wholesale &amp; Bulk
          </Link>
          <Link
            href="/lab-test"
            className="inline-flex items-center justify-center min-h-[48px] px-7 border border-[#CFCDC5] bg-white text-[#0E1116] font-display font-bold text-xs uppercase tracking-wider rounded-md hover:border-accent transition-colors"
          >
            Lab Test Results
          </Link>
        </div>

        <div className="pt-4 flex flex-col items-center gap-2.5">
          <p className="text-xs font-semibold text-[#5B6470]">
            Need help finding a product? Reach our team directly:
          </p>
          <ContactChannelIcons
            variant="buttons"
            location="not_found"
            ctx="general"
            page="/404"
            title="Page Not Found"
          />
        </div>
      </div>
    </div>
  )
}
