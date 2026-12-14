import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Hide the Next.js floating "N" dev badge and its surrounding indicator card
  devIndicators: false,
  // Keep production builds memory-safe inside 4GB containers while running dev server
  experimental: {
    webpackMemoryOptimizations: true,
    cpus: 1,
  },
  // Use standalone output for Docker/Cloud Run while letting Vercel use its native Next.js build pipeline
  ...(process.env.VERCEL ? {} : { output: 'standalone' as const }),
  serverExternalPackages: ['firebase-admin'],
  outputFileTracingIncludes: {
    '/api/pitch/pdf': ['./docs/**/*'],
    '/api/docs': ['./docs/**/*'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
