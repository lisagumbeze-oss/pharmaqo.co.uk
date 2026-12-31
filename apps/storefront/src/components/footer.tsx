import Link from 'next/link'
import Image from 'next/image'
import { brand } from '@/lib/brand'
import ContactChannelIcons from '@/components/contact-channel-icons'

export default function Footer() {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="bg-[#0E1116] text-[#C9CDD2] border-t border-[#2B3440]">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-8 py-16 sm:py-20 flex flex-col gap-12">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 sm:gap-12">
          {/* Brand info */}
          <div className="col-span-2 flex flex-col gap-3">
            <Link
              href="/"
              aria-label={brand.name}
              className="inline-flex items-center bg-white rounded-xl px-3.5 py-2 w-fit shadow-sm"
            >
              <Image
                src="/images/logo.png"
                alt={brand.name}
                width={150}
                height={50}
                className="h-9 w-auto object-contain"
              />
            </Link>
            <p className="text-sm leading-relaxed max-w-sm text-[#A0A8B4]">
              {brand.tagline}. Sports nutrition, made in the UK, shipped across the UK and European
              Union. Every batch independently tested.
            </p>
            <a
              href={`mailto:${brand.support.email}`}
              className="text-sm font-medium text-accent-on-dark hover:underline w-fit"
            >
              {brand.support.email}
            </a>
            <ContactChannelIcons
              variant="inline"
              location="footer"
              ctx="general"
              page="/"
              title={brand.name}
              dark
              className="pt-1"
            />
          </div>

          {/* Shop */}
          <div className="flex flex-col gap-2.5 text-sm">
            <span className="text-[#F6F5F1] font-semibold uppercase font-display tracking-wider text-xs">
              Shop
            </span>
            <Link href="/shop" className="hover:text-accent-on-dark transition-colors">
              All Products
            </Link>
            <Link
              href="/deals"
              className="text-accent-on-dark font-semibold hover:underline transition-colors"
            >
              Seasonal Deals
            </Link>
            <Link
              href="/wholesale"
              className="text-accent-on-dark font-semibold hover:underline transition-colors"
            >
              Wholesale &amp; Bulk Orders
            </Link>
            <Link
              href="/category/pharmagrade"
              className="text-[#19C3A6] font-semibold hover:underline transition-colors"
            >
              PHARMAGRADE
            </Link>
            <Link
              href="/category/injectable-steroids"
              className="hover:text-accent-on-dark transition-colors"
            >
              Injectable Steroids
            </Link>
            <Link
              href="/category/oral-steroids"
              className="hover:text-accent-on-dark transition-colors"
            >
              Oral Steroids
            </Link>
            <Link
              href="/category/bundle-deals"
              className="hover:text-accent-on-dark transition-colors"
            >
              Bundle Deals
            </Link>
          </div>

          {/* Support */}
          <div className="flex flex-col gap-2.5 text-sm">
            <span className="text-[#F6F5F1] font-semibold uppercase font-display tracking-wider text-xs">
              Support
            </span>
            <Link href="/shipping" className="hover:text-accent-on-dark transition-colors">
              Shipping Info
            </Link>
            <Link
              href="/how-to-pay-with-crypto"
              className="text-accent-on-dark font-semibold hover:underline transition-colors"
            >
              How to Pay with Crypto
            </Link>
            <Link href="/shipping" className="hover:text-accent-on-dark transition-colors">
              30-Day Returns
            </Link>
            <Link href="/contact" className="hover:text-accent-on-dark transition-colors">
              Contact Team
            </Link>
            <Link href="/faq" className="hover:text-accent-on-dark transition-colors">
              FAQ
            </Link>
          </div>

          {/* Learn */}
          <div className="flex flex-col gap-2.5 text-sm">
            <span className="text-[#F6F5F1] font-semibold uppercase font-display tracking-wider text-xs">
              Learn
            </span>
            <Link href="/blog" className="hover:text-accent-on-dark transition-colors">
              Guides &amp; Blog
            </Link>
            <Link href="/calculators" className="hover:text-accent-on-dark transition-colors">
              Calculators
            </Link>
            <Link href="/lab-test" className="hover:text-accent-on-dark transition-colors">
              Lab Test Results
            </Link>
            <Link href="/batch-results" className="hover:text-accent-on-dark transition-colors">
              Batch Lookup
            </Link>
            <Link href="/about" className="hover:text-accent-on-dark transition-colors">
              About Our Lab
            </Link>
            <Link href="/privacy" className="hover:text-accent-on-dark transition-colors">
              Privacy & Terms
            </Link>
          </div>
        </div>

        {/* Legal Disclaimer & Company Registration */}
        <div className="border-t border-[#2B3440] pt-6 flex flex-col gap-4 text-xs leading-relaxed text-[#8E97A4]">
          <p>
            Food supplements should not replace a varied, balanced diet and a healthy lifestyle.
            Keep out of reach of children. Not for use under 18. Stimulant products require 21+ age
            confirmation.
          </p>
          <div className="flex flex-wrap gap-4 justify-between items-center text-[11px]">
            <span>
              © {currentYear} {brand.legalName}, registered in England and Wales no. 14892019. VAT
              GB389201842.
            </span>
            <div className="flex gap-5">
              <Link href="/terms" className="hover:text-white transition-colors">
                Terms of Service
              </Link>
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
              <Link href="/privacy" className="hover:text-white transition-colors">
                Cookie Policy
              </Link>
              <Link href="/shipping" className="hover:text-white transition-colors">
                Returns &amp; Refunds
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
