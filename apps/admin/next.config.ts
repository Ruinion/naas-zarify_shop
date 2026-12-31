import path from 'path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (apps/admin/Dockerfile).
  output: 'standalone',
  // Monorepo: trace dependencies from the workspace root, not apps/admin.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  transpilePackages: [
    'antd',
    '@ant-design/icons',
    '@zarify/ui',
    'react-filerobot-image-editor',
    'react-filerobot-video-editor',
    '@scaleflex/ui',
    '@scaleflex/icons',
  ],
  compiler: {
    styledComponents: true,
  },
  webpack: (config) => {
    // Filerobot / react-konva may resolve konva's Node entry, which requires the `canvas` package.
    config.resolve.alias = {
      ...config.resolve.alias,
      canvas: false,
      'konva/lib/index-node.js': 'konva/lib/index.js',
    };
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    return config;
  },
  images: {
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost', port: '9000' },
      { protocol: 'https', hostname: '*.zarifyshop.com' },
      // Selectel S3: public objects are served on the bucket's public domain (S3_PUBLIC_URL).
      { protocol: 'https', hostname: '*.selstorage.ru' },
    ],
  },
};

export default nextConfig;
