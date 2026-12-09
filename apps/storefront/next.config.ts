import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pg'],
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
