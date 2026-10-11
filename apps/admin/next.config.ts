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
      // Selectel S3 (pool ru-7), path-style URLs: s3.ru-7.storage.selcloud.ru/<bucket>/<key>
      { protocol: 'https', hostname: 's3.ru-7.storage.selcloud.ru', pathname: '/zarify-*/**' },
    ],
  },
};

export default nextConfig;
