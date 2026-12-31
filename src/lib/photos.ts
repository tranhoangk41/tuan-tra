// ====================================================================
//  ẢNH: nén, tải lên, xem, xóa.
//  Bảng photos chỉ lưu "path":
//    cld:tuan-tra/...   ảnh nằm ở Cloudinary
//    <user>/<tháng>/..  ảnh nằm ở kho Supabase (ảnh cũ)
//  Khóa bí mật Cloudinary KHÔNG có ở đây: hàm "cloudinary" trên Supabase ký giúp từng lần.
// ====================================================================
import { useSyncExternalStore } from 'react';
import { cacheGet, cacheSet } from './cache';
import { CONFIG, DEMO } from './config';
import { callFn, q, sb } from './supabase';

const BUCKET = 'photos';
const CLD = 'cld:';
const isCld = (p: string) => p.startsWith(CLD);
const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));

/** Nén còn khoảng 150-250 KB mỗi ảnh để tiết kiệm dung lượng miễn phí */
export async function compress(file: File, max = 1280, quality = 0.72): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', quality));
    return blob ? new File([blob], 'anh.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

export const toBase64 = (f: File) => new Promise<string>((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result).split(',')[1]);
  r.onerror = () => fail(new Error('Không đọc được ảnh'));
  r.readAsDataURL(f);
});

async function uploadCloudinary(f: File): Promise<string> {
  const s = await callFn<{ url: string; public_id: string; fields: Record<string, string> }>('cloudinary', { action: 'sign' });
  const form = new FormData();
  Object.entries(s.fields).forEach(([k, v]) => form.append(k, v));
  form.append('file', f);
  let res: Response;
  try { res = await fetch(s.url, { method: 'POST', body: form }); } catch { throw new Error('Mất kết nối mạng'); }
  if (!res.ok) throw new Error('Không tải được ảnh lên: ' + ((await res.json().catch(() => null))?.error?.message || res.status));
  return CLD + s.public_id;
}
async function uploadSupabase(f: File, userId: string): Promise<string> {
  const path = `${userId}/${new Date().toISOString().slice(0, 7)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  await q(sb.storage.from(BUCKET).upload(path, f, { contentType: 'image/jpeg' }));
  return path;
}
/** Cloudinary lỗi (khóa sai, hết hạn mức) thì lưu tạm ở Supabase, để nhân viên vẫn báo được bất thường. */
async function upload(f: File, userId: string): Promise<string> {
  if (CONFIG.photoStore === 'cloudinary' && !DEMO) {
    try { return await uploadCloudinary(f); } catch (e) { console.warn('Cloudinary không nhận ảnh, lưu ở Supabase:', e); }
  }
  return uploadSupabase(f, userId);
}
export async function uploadPhotos(files: File[], userId: string): Promise<string[]> {
  const out: string[] = [];
  for (const part of chunks(files, 3)) out.push(...await Promise.all(part.map(f => upload(f, userId)))); // 3 ảnh cùng lúc
  return out;
}

// Link xem ảnh. Ảnh Supabase hết hạn sau 1 giờ nên lấy lại sau 50 phút; link Cloudinary giữ 12 giờ, cả khi đóng app.
interface Url { full: string; thumb: string; at: number }
const KEEP = '@urls', TTL = (p: string) => isCld(p) ? 12 * 3600e3 : 50 * 60e3;
const URLS = new Map<string, Url>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => { version++; listeners.forEach(f => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Component gọi hàm này sẽ tự vẽ lại khi có link ảnh mới */
export const useUrls = () => useSyncExternalStore(subscribe, () => version, () => 0);
/** Ảnh không mở được (link cũ): bỏ link và lấy lại */
export function refreshUrl(p: string) { URLS.delete(p); return loadUrls([p]); }
export async function loadUrls(paths: (string | undefined)[]) {
  if (!URLS.size) cacheGet<[string, Url][]>(KEEP)?.forEach(([p, u]) => URLS.set(p, u));
  const need = [...new Set(paths.filter((p): p is string => !!p && Date.now() - (URLS.get(p)?.at ?? 0) > TTL(p)))];
  if (!need.length) return;
  const at = Date.now();
  await Promise.all([
    ...chunks(need.filter(p => !isCld(p)), 100).map(async part => {
      const res = await q<{ path: string; signedUrl: string }[]>(sb.storage.from(BUCKET).createSignedUrls(part, 3600));
      res.forEach(r => r.signedUrl && URLS.set(r.path, { full: r.signedUrl, thumb: r.signedUrl, at }));
    }),
    ...chunks(need.filter(isCld), 200).map(async part => {
      const { urls } = await callFn<{ urls: Record<string, { full: string; thumb: string }> }>('cloudinary', { action: 'urls', ids: part.map(p => p.slice(CLD.length)) })
        .catch(e => { console.warn('Không lấy được link ảnh Cloudinary:', e); return { urls: {} as Record<string, { full: string; thumb: string }> }; }); // thiếu ảnh vẫn xem được nội dung
      Object.entries(urls).forEach(([id, u]) => URLS.set(CLD + id, { ...u, at }));
      cacheSet(KEEP, [...URLS].filter(([p]) => isCld(p)).slice(-300));
    }),
  ]);
  changed();
}
export const fullUrl = (p: string) => URLS.get(p)?.full ?? '';
export const thumbUrl = (p?: string) => (p && URLS.get(p)?.thumb) || '';

/** Xóa hẳn ảnh khỏi kho (chỉ quản lý) */
export async function removePhotos(paths: string[], onProgress?: (done: number) => void) {
  let done = 0;
  const step = (n: number) => onProgress?.(done += n);
  for (const part of chunks(paths.filter(p => !isCld(p)), 100)) { await q(sb.storage.from(BUCKET).remove(part)); step(part.length); }
  for (const part of chunks(paths.filter(isCld), 100)) { await callFn('cloudinary', { action: 'delete', ids: part.map(p => p.slice(CLD.length)) }); step(part.length); }
}

export interface Usage { name: string; mb: number; limitMb: number; files: number; note?: string }
export async function photoUsage(): Promise<Usage[]> {
  const s = await q<{ mb: number; files: number }>(sb.rpc('storage_usage'));
  const out: Usage[] = [{ name: 'Kho ảnh Supabase', mb: +s.mb, limitMb: 1024, files: +s.files }];
  if (CONFIG.photoStore === 'cloudinary') {
    const c = DEMO ? { mb: 1240, files: 1183, credits: 2.4, limit: 25 } : await callFn<{ mb: number; files: number; credits: number; limit: number }>('cloudinary', { action: 'usage' }).catch((e: Error) => e);
    if (c instanceof Error) out[0].note = `Cloudinary chưa dùng được, ảnh mới đang tạm lưu ở đây. Lý do: ${c.message}`;
    else out.unshift({ name: 'Kho ảnh Cloudinary', mb: c.mb, limitMb: c.limit * 1024, files: c.files, note: `Đã dùng ${c.credits} trên ${c.limit} credit của tháng (tính cả lưu trữ, lượt xem và xử lý ảnh)` });
  }
  return out;
}
