/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  images: { remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }] },
  // NOTE: no next.config.mjs — this project already has next.config.js and
  // Next.js refuses two config files. The favicon redirect lives here.
  async redirects() {
    return [{ source: '/favicon.ico', destination: '/favicon.svg', permanent: false }];
  },
};
module.exports = nextConfig;
