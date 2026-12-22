'use client';
import { Bell, Check } from 'lucide-react';
import { NotiRows, useNotifications } from '../mobile/notifications';
import { PushCard } from '../push';
import { Blank, PageHead } from '../ui';

export function NotificationsPage() {
  const { rows, readAll } = useNotifications();
  return <><PageHead title="Thông báo"><button className="btn" onClick={readAll}><Check className="ic" />Đánh dấu đã đọc hết</button></PageHead>
    <PushCard desk always />
    <div className="panel">{!rows ? <p className="muted pad">Đang tải...</p> : rows.length ? <NotiRows rows={rows} to="inc" /> : <Blank icon={Bell}>Chưa có thông báo.</Blank>}</div></>;
}
