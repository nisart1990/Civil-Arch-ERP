import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@erp/shared-types'],
};

export default nextConfig;
