import type { NextConfig } from 'next'
import fs from 'node:fs'
import path from 'node:path'

// Build-time guard: never allow non-production previewMode in production builds
if (process.env.NODE_ENV === 'production') {
  try {
    const spCfgPath = path.resolve(process.cwd(), 'seo', 'social-proof.config.json')
    if (fs.existsSync(spCfgPath)) {
      const spCfg = JSON.parse(fs.readFileSync(spCfgPath, 'utf-8')) as { previewMode?: boolean }
      if (spCfg.previewMode === true) {
        throw new Error(
          '[build-guard] seo/social-proof.config.json has previewMode=true, which is blocked in production builds.',
        )
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('[build-guard]')) throw err
  }
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pg'],
  outputFileTracingIncludes: {
    '/blog': ['./content/blog/**/*'],
    '/blog/[slug]': ['./content/blog/**/*'],
    '/blog/rss.xml': ['./content/blog/**/*'],
    '/sitemap.xml': ['./content/blog/**/*'],
    '/api/admin/blog': ['./content/blog/**/*', './seo/**/*'],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'https',
        hostname: '*.pharmaqo.co.uk',
      },
      {
        protocol: 'https',
        hostname: 'supremestd.b-cdn.net',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
  async redirects() {
    return [
      {
        source: '/product/prod_creatine_01',
        destination: '/shop',
        permanent: true,
      },
      {
        source: '/pharmagrade',
        destination: '/category/pharmagrade',
        permanent: true,
      },
      {
        source: '/winter-sale',
        destination: '/deals',
        permanent: false,
      },
    ]
  },
  async rewrites() {
    return [
      {
        source: '/api/store/:path*',
        destination: `${process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || 'http://localhost:9000'}/store/:path*`,
      },
    ]
  },
}

export default nextConfig
