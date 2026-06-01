import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'http',  hostname: 'localhost', port: '9000' },
      { protocol: 'http',  hostname: 'localhost', port: '3000' },
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: '*.storage.yandexcloud.net' },
    ],
  },
};
export default nextConfig;
