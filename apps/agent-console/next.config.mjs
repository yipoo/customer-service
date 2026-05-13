/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // tsc is run separately as a verification step. Skip duplicate type checking
  // inside next build (it occasionally trips over duplicate Prisma client types
  // resolved from different paths in the pnpm hoist tree).
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: [
    '@cs/shared-ai',
    '@cs/shared-auth',
    '@cs/shared-channels',
    '@cs/shared-db',
    '@cs/shared-messaging',
    '@cs/shared-types',
    '@cs/shared-ui',
    '@cs/shared-billing',
  ],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'x-content-type-options', value: 'nosniff' },
          { key: 'x-frame-options', value: 'SAMEORIGIN' },
          { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
          { key: 'strict-transport-security', value: 'max-age=31536000; includeSubDomains' },
        ],
      },
    ];
  },
};
export default nextConfig;
