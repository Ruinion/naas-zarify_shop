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
      // Selectel S3 (pool ru-7), path-style URLs: s3.ru-7.storage.selcloud.ru/<bucket>/<key>
      { protocol: 'https', hostname: 's3.ru-7.storage.selcloud.ru', pathname: '/zarify-*/**' },
    ],
  },
};
export default nextConfig;
