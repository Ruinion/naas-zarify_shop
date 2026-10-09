import path from 'path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (apps/admin/Dockerfile).
  output: 'standalone',
  // Monorepo: trace dependencies from the workspace root, not apps/admin.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  transpilePackages: ['antd', '@ant-design/icons', '@zarify/ui'],
  images: {
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost', port: '9000' },
      { protocol: 'https', hostname: '*.zarifyshop.com' },
      // Yandex Object Storage, path-style URLs: storage.yandexcloud.net/<bucket>/<key>
      { protocol: 'https', hostname: 'storage.yandexcloud.net', pathname: '/zarify-*/**' },
    ],
  },
};

export default nextConfig;
