import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ============================================================================
  // 🚀 BUILD PERFORMANCE OPTIMIZATIONS
  // ============================================================================
  
  // SWC is enabled by default in Next.js 16 (when --webpack flag is NOT used)
  // Turbopack is automatically used in dev mode for faster hot reload

  // ============================================================================
  // CRITICAL DEPENDENCIES
  // ============================================================================

  // External packages that shouldn't be bundled
  serverExternalPackages: ['puppeteer'],

  // Optimize which packages need transpilation
  transpilePackages: [
    '@imgly/background-removal',
    'framer-motion',
  ],

  // ============================================================================
  // IMAGE OPTIMIZATION
  // ============================================================================

  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 365, // 1 year
    unoptimized: false, // Enable optimization
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      }
    ]
  },

  // ============================================================================
  // PERMANENT REDIRECTS (SEO & CANONICAL CONSISTENCY)
  // ============================================================================

  redirects: async () => [
    {
      source: '/:path*',
      has: [{ type: 'host', value: 'www.klozet.es' }],
      destination: 'https://klozet.es/:path*',
      permanent: true,
    },
    {
      source: '/contacto',
      destination: '/contact',
      permanent: true,
    },
  ],

  // ============================================================================
  // HEADERS & SECURITY
  // ============================================================================

  headers: async () => [
    {
      source: '/(llms\\.txt|llms-full\\.txt)',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        },
      ],
    },
    {
      source: '/:path*.(png|jpg|jpeg|gif|webp|svg|ico)',
      headers: [
        {
          key: 'Access-Control-Allow-Origin',
          value: '*',
        },
        {
          key: 'Cross-Origin-Resource-Policy',
          value: 'cross-origin',
        },
      ],
    },
    {
      source: '/(.*)',
      headers: [
        {
          key: 'Cross-Origin-Opener-Policy',
          value: 'same-origin',
        },
        {
          key: 'Cross-Origin-Embedder-Policy',
          value: 'credentialless',
        },
        {
          key: 'X-Content-Type-Options',
          value: 'nosniff',
        },
        {
          key: 'X-Frame-Options',
          value: 'SAMEORIGIN',
        },
        {
          key: 'X-XSS-Protection',
          value: '1; mode=block',
        },
        {
          key: 'Referrer-Policy',
          value: 'strict-origin-when-cross-origin',
        },
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
        {
          key: 'Permissions-Policy',
          value: 'camera=(), microphone=(), geolocation=()',
        },
      ],
    },
  ],

  // ============================================================================
  // COMPILER & CONSOLE STRIPPING IN PRODUCTION
  // ============================================================================
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error'] } : false,
  },

  // ============================================================================
  // EXPERIMENTAL FEATURES (Next.js 16+)
  // ============================================================================

  experimental: {
    // Enable optimized package imports
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
    ],
  },
};

export default nextConfig;
