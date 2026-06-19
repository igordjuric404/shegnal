import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ik.imagekit.io',
      },
      {
        protocol: 'https',
        hostname: 'github.com',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'avatar.vercel.sh',
      },
    ],
  },
  reactStrictMode: true,
  async rewrites() {
    const c15tUrl = process.env.NEXT_PUBLIC_C15T_URL;
    if (!c15tUrl) return [];

    return [
      {
        source: '/api/c15t/:path*',
        destination: `${c15tUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
