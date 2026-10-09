import path from 'path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (apps/web/Dockerfile).
  output: 'standalone',
  // Monorepo: trace dependencies from the workspace root, not apps/web.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  transpilePackages: ['@zarify/ui'],
  images: {
    remotePatterns: [
      { protocol: 'http',  hostname: 'localhost', port: '9000' },
      { protocol: 'http',  hostname: 'localhost', port: '3000' },
      { protocol: 'https', hostname: 'picsum.photos' },
      // Yandex Object Storage, path-style URLs: storage.yandexcloud.net/<bucket>/<key>
      { protocol: 'https', hostname: 'storage.yandexcloud.net', pathname: '/zarify-*/**' },
      { protocol: 'https', hostname: '*.storage.yandexcloud.net' },
    ],
  },
};
export default nextConfig;
