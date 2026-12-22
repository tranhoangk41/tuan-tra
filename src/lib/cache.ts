// Bộ nhớ tạm trên máy: mở app là thấy ngay dữ liệu lần trước, sau đó tự cập nhật bản mới.
// Xóa sạch khi đăng xuất hoặc đổi tài khoản.
const PREFIX = 'tt_c_';
const mem = new Map<string, unknown>();

export function cacheGet<T>(key: string): T | null {
  if (mem.has(key)) return mem.get(key) as T;
  if (!key.startsWith('@')) return null;
  try { const v = JSON.parse(localStorage.getItem(PREFIX + key) || 'null'); if (v) mem.set(key, v); return v; } catch { return null; }
}
/** Khóa bắt đầu bằng "@" được giữ cả khi đóng app, các khóa khác chỉ giữ khi app đang mở */
export function cacheSet(key: string, value: unknown) {
  mem.set(key, value);
  if (key.startsWith('@')) try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* máy hết chỗ: bỏ qua */ }
}
export function cacheClear() {
  mem.clear();
  try { Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)); } catch { /* bỏ qua */ }
}
