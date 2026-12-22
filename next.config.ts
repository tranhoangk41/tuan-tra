import type { NextConfig } from 'next';

// Web chạy tại https://<tên-github>.github.io/tuan-tra/ nên mọi đường dẫn có tiền tố /tuan-tra.
// Đổi tên kho hoặc dùng tên miền riêng thì chỉ cần sửa BASE_PATH ở đây ('' nếu là tên miền riêng).
const BASE_PATH = '/tuan-tra';
const demo = process.env.NEXT_PUBLIC_DEMO === '1';

const config: NextConfig = {
  output: 'export',            // xuất ra file tĩnh trong thư mục out/, không cần máy chủ
  basePath: demo ? '' : BASE_PATH,
  assetPrefix: demo && process.env.NODE_ENV === 'production' ? './' : undefined,
  env: { NEXT_PUBLIC_BASE: demo ? '.' : BASE_PATH },
  agentRules: false,           // không tự sinh file AGENTS.md
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
  turbopack: { resolveAlias: { '@supabase/realtime-js': './src/stubs/realtime.ts' } }, // bỏ phần không dùng cho nhẹ
};
export default config;
