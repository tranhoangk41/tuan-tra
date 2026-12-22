'use client';
import { Bell, Check } from 'lucide-react';
import { db } from '@/lib/db';
import { errText, timeAgo } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import type { Notification } from '@/lib/types';
import { toast } from '../overlays';
import { useSession } from '../session';
import { Blank } from '../ui';

/** Danh sách thông báo, dùng chung cho cả trang quản lý */
export function useNotifications() {
  const { reloadUnread } = useSession();
  const [rows, reload] = useLoad(db.notifications, []);
  const readAll = async () => { try { await db.readAll(); await Promise.all([reload(), reloadUnread()]); } catch (e) { toast(errText(e), true); } };
  return { rows, readAll };
}
export const NotiRows = ({ rows, to }: { rows: Notification[]; to: 'i' | 'inc' }) => <>{rows.map(n =>
  <a key={n.id} className={`noti ${n.read ? '' : 'unread'}`} href={`#${to}/${n.incident_id}`}><span className="bx"><Bell className="ic" /></span><span>{n.message}<small>{timeAgo(n.created_at)}</small></span></a>)}</>;

export function Notifications() {
  const { rows, readAll } = useNotifications();
  if (!rows) return <p className="muted pad">Đang tải...</p>;
  if (!rows.length) return <Blank icon={Bell}>Chưa có thông báo.</Blank>;
  return <><div className="row" style={{ padding: '8px 8px 0', justifyContent: 'flex-end' }}><button className="btn small ghost" onClick={readAll}><Check className="ic s" />Đánh dấu đã đọc hết</button></div>
    <div className="list"><NotiRows rows={rows} to="i" /></div></>;
}
