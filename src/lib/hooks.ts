'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from 'react';
import { toast } from '@/components/overlays';
import { errText } from './format';

const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
/** Phần sau dấu # trên thanh địa chỉ, VD "#inc/12" -> ['inc', '12'] */
export function useRoute(): [string, string | undefined] {
  const [page, id] = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => '').split('/');
  return [page, id];
}
export const go = (route: string) => { location.hash = route; };

/** Tải dữ liệu; tự tải lại khi deps đổi. Trả về [dữ liệu, hàm tải lại]. Lỗi hiện bằng thông báo nhanh. */
export function useLoad<T>(fn: () => Promise<T>, deps: DependencyList): [T | null, () => Promise<void>] {
  const [data, setData] = useState<T | null>(null);
  const run = useRef(0);
  const load = useCallback(async () => {
    const n = ++run.current;
    try { const d = await fn(); if (n === run.current) setData(d); }
    catch (e) { if (n === run.current) toast(errText(e), true); }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); return () => { run.current++; }; }, [load]);
  return [data, load];
}
