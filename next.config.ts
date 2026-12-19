import type { NextConfig } from "next";
import { existsSync, readFileSync } from 'node:fs';
import type { RemotePattern } from "next/dist/shared/lib/image-config";
import withBundleAnalyzer from '@next/bundle-analyzer';
import { ARTICLE_REDIRECTS } from './src/lib/articleRedirects';
import { meaningDiscoverySeeds } from './src/data/meaningDiscovery';

// Derive Supabase host at build time so Next/Image allows the correct domain in each env
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : undefined;

const remotePatterns: RemotePattern[] = [
  // Supabase storage public URLs
  ...(supabaseHost ? [{ protocol: 'https' as const, hostname: supabaseHost }] : []),
  // Legacy CDN bucket
  {
    protocol: 'https',
    hostname: 'img5.pic.in.th',
  },
];

const nextConfig: NextConfig = {
  env: {
    ARTICLE_CARD_IMAGES: process.env.NODE_ENV === 'production' && existsSync('.local/article-cards.json')
      ? readFileSync('.local/article-cards.json', 'utf8') : '{}',
  },
  async headers() {
    return [{
      source: '/article-cards/:hash([a-f0-9]{20}).webp',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }];
  },
  poweredByHeader: false,
  compress: true,
  images: {
    // Let Next/Vercel serve responsive image variants for mobile LCP and below-the-fold media.
    // Components can still opt out per image when an external source should be served directly.
    unoptimized: false,
    formats: ['image/avif', 'image/webp'],  // avif first for ~30% smaller payloads on mobile
    minimumCacheTTL: 2592000,          // Cache 30 days — prevents re-transformation on every request
    qualities: [50, 75],                   // Keep variants tight to reduce image transformation/cache usage
    deviceSizes: [640, 750, 1080, 1920],  // Reduced set — covers mobile to desktop efficiently
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    remotePatterns,
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', 'canvas-confetti', 'date-fns', 'sweetalert2'],
  },
  async rewrites() {
    return {
      beforeFiles: meaningDiscoverySeeds.map(name => ({
        source: `/meaning/${encodeURIComponent(name)}`,
        destination: `/meaning/featured/${encodeURIComponent(name)}`,
      })),
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayRedirects = days.map((day) => ({
      source: '/wallpapers',
      has: [{ type: 'query' as const, key: 'day', value: day }],
      destination: `/wallpapers/day/${day}`,
      permanent: true,
    }));
    const zodiacSigns = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
    const zodiacRedirects = zodiacSigns.map((sign) => ({
      source: '/wallpapers',
      has: [{ type: 'query' as const, key: 'zodiac', value: sign }],
      destination: `/wallpapers/zodiac/${sign}`,
      permanent: true,
    }));
    const articleRedirects = ARTICLE_REDIRECTS.map(({ sourceSlug, destinationSlug }) => ({
      source: `/articles/${encodeURIComponent(sourceSlug)}`,
      destination: `/articles/${destinationSlug}`,
      permanent: true,
    }));
    return [
      {
        source: '/meaning/featured/:name',
        destination: '/meaning/:name',
        permanent: true,
      },
      {
        source: '/names/girls/by-birthday/monday',
        destination: '/articles/monday-girl-names-2569-no-sara',
        permanent: true,
      },
      ...articleRedirects,
      ...dayRedirects,
      ...zodiacRedirects,
      {
        source: '/wallpapers',
        has: [{ type: 'query' as const, key: 'tab', value: 'custom' }],
        destination: '/wallpapers/custom',
        permanent: true,
      },
    ];
  },
};

const bundleAnalyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

export default bundleAnalyzer(nextConfig);
