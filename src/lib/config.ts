// ====== CẤU HÌNH – anh chỉ cần sửa file này ======
export const CONFIG = {
  // Supabase > Project Settings > Data API > Project URL
  supabaseUrl: 'https://ujeqfgceijkxypgzkbdc.supabase.co',
  // Supabase > Project Settings > API Keys > Publishable key (khóa công khai, được phép nằm ở đây)
  supabaseKey: 'sb_publishable_1_fVpO0jadv7bSKHKSULaQ_gsqnVNs5',
  // Tên đơn vị hiện ở trang đăng nhập và trên báo cáo
  orgName: 'Hệ thống tuần tra',
  // Nơi lưu ẢNH MỚI: 'cloudinary' hoặc 'supabase'. Ảnh cũ ở đâu vẫn xem được ở đó.
  // Chỉ đổi sang 'cloudinary' sau khi đã làm xong mục "Cloudinary" trong README.md.
  photoStore: 'cloudinary' as 'cloudinary' | 'supabase',
  // AI trên máy công ty xem ảnh rồi điền sẵn tên và loại bất thường. Đặt false để tắt.
  aiAnalyze: true,
};

/** Tiền tố đường dẫn của web (khai báo trong next.config.ts). */
export const BASE = process.env.NEXT_PUBLIC_BASE ?? '';
export const DEMO = process.env.NEXT_PUBLIC_DEMO === '1';
