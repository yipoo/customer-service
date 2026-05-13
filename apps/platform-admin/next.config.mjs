/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: [
    '@cs/shared-auth',
    '@cs/shared-billing',
    '@cs/shared-db',
    '@cs/shared-types',
    '@cs/shared-ui',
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
