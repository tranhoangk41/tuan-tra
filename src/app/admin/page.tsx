import type { Metadata } from 'next';
import { AdminApp } from '@/components/admin/app';
import { Session } from '@/components/session';

export const metadata: Metadata = { title: 'Quản lý tuần tra' };

// Trang /admin: giao diện quản lý trên máy tính
export default function Page() {
  return <Session kind="desk"><AdminApp /></Session>;
}
