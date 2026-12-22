'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from 'react';
import { toast } from '@/components/overlays';
import { cacheGet, cacheSet } from './cache';
import { errText } from './format';

const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
/** Phần sau dấu # trên thanh địa chỉ, VD "#inc/12" -> ['inc', '12'] */
export function useRoute(): [string, string | undefined] {
  const [page, id] = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => '').split('/');
  return [page, id];
}
export const go = (route: string) => { location.hash = route; };

/** Tải dữ liệu; tự tải lại khi deps đổi. Trả về [dữ liệu, hàm tải lại]. Lỗi hiện bằng thông báo nhanh.
 *  key: có thì hiện ngay dữ liệu lần trước của đúng key đó trong lúc chờ bản mới (xem lib/cache.ts). */
export function useLoad<T>(fn: () => Promise<T>, deps: DependencyList, key = ''): [T | null, () => Promise<void>] {
  const [got, setGot] = useState<{ key: string; data: T } | null>(null);
  const run = useRef(0);
  const load = useCallback(async () => {
    const n = ++run.current;
    try { const d = await fn(); if (key) cacheSet(key, d); if (n === run.current) setGot({ key, data: d }); }
    catch (e) { if (n === run.current) toast(errText(e), true); }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); return () => { run.current++; }; }, [load]);
  return [got?.key === key ? got.data : key ? cacheGet<T>(key) : null, load];
}
