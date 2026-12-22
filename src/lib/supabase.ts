import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CONFIG, DEMO } from './config';

// Bản xem thử (npm run demo) dùng dữ liệu mẫu trong trình duyệt, không đụng tới Supabase thật.
export const sb: SupabaseClient = DEMO
  ? require('./demo').createDemo()
  : createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);

/** Dịch lỗi thường gặp sang tiếng Việt */
export function viErr(m?: string) {
  const s = String(m || 'Lỗi');
  if (/Invalid login credentials/i.test(s)) return 'Sai tên đăng nhập hoặc mật khẩu';
  if (/rate limit|too many/i.test(s)) return 'Thử quá nhiều lần, vui lòng đợi ít phút';
  if (/JWT|not authenticated|session/i.test(s)) return 'Phiên đăng nhập hết hạn, hãy đăng nhập lại';
  if (/Failed to fetch|NetworkError/i.test(s)) return 'Mất kết nối mạng';
  if (/duplicate key.*employee_code/i.test(s)) return 'Mã nhân viên đã tồn tại';
  return s;
}

/** Chờ kết quả Supabase; có lỗi thì ném ra bằng tiếng Việt */
export async function q<T = any>(p: PromiseLike<{ data: any; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(viErr(error.message));
  return data as T;
}

/** Lấy hết dữ liệu (Supabase trả tối đa 1000 dòng mỗi lần) */
export async function fetchAll<T = any>(build: () => any): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const rows = await q<T[]>(build().range(i, i + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

/** Gọi hàm chạy trên máy chủ Supabase (nơi giữ các khóa bí mật) */
export async function callFn<T = any>(name: string, body: unknown): Promise<T> {
  const { data, error } = await sb.functions.invoke(name, { body: body as Record<string, unknown> });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch { /* không có nội dung lỗi */ }
    throw new Error(viErr(msg));
  }
  return data as T;
}
