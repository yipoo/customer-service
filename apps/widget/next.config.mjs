/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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
  ],
  async headers() {
    return [
      {
        source: '/embed.js',
        headers: [
          { key: 'cache-control', value: 'public, max-age=300, s-maxage=300' },
          { key: 'access-control-allow-origin', value: '*' },
          { key: 'content-type', value: 'application/javascript; charset=utf-8' },
        ],
      },
      {
        source: '/widget/(.*)',
        headers: [
          { key: 'x-frame-options', value: 'ALLOWALL' },
          { key: 'content-security-policy', value: "frame-ancestors *;" },
        ],
      },
      {
        source: '/api/(.*)',
        headers: [
          { key: 'access-control-allow-origin', value: '*' },
          { key: 'access-control-allow-methods', value: 'GET, POST, OPTIONS' },
          { key: 'access-control-allow-headers', value: 'content-type, authorization' },
        ],
      },
    ];
  },
};
export default nextConfig;
