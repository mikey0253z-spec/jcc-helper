import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // 类型检查由 `npm run typecheck` 单独执行；此环境禁止构建器再派生 tsc 子进程。
  typescript: { ignoreBuildErrors: true },
  experimental: {
    // 构建器使用线程池，避免在受限环境中派生 Node 子进程。
    workerThreads: true,
    cpus: 1,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'game.gtimg.cn' },
      { protocol: 'https', hostname: 'static.gametalk.qq.com' },
    ],
  },
};

export default nextConfig;
