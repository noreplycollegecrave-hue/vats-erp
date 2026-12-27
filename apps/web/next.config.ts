import type { NextConfig } from 'next';

const apiInternalUrl = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  transpilePackages: ['@vats/api-client', '@vats/contracts', '@vats/ui', '@vats/validation'],
  rewrites() {
    return Promise.resolve([
      {
        source: '/api/v1/:path*',
        destination: `${apiInternalUrl.replace(/\/+$/, '')}/api/v1/:path*`,
      },
    ]);
  },
};

export default nextConfig;
