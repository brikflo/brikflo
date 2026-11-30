/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }],
    // Serve modern formats: AVIF/WebP via next/image are typically 30-50%
    // smaller than the JPEGs the Unsplash URLs request.
    formats: ['image/avif', 'image/webp'],
  },
  // NOTE: no next.config.mjs — this project already has next.config.js and
  // Next.js refuses two config files. The favicon redirect lives here.
  async redirects() {
    return [{ source: '/favicon.ico', destination: '/favicon.svg', permanent: false }];
  },
  async headers() {
    return [
      {
        // The service worker must never be served stale: a cached sw.js
        // would pin users to the old cache version (brikflo-v1) forever.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};
module.exports = nextConfig;
