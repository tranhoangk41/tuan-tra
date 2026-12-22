'use client';
import { Archive, Bell, Building2, ChartColumn, LayoutDashboard, LogOut, QrCode, Smartphone, TriangleAlert, Users as UsersIcon, type LucideIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { BASE, CONFIG } from '@/lib/config';
import { useRoute } from '@/lib/hooks';
import { openPage, useSession } from '../session';
import { Avatar, Skeleton } from '../ui';
import { Tooltip } from './charts';
import { Dashboard } from './dashboard';

// Trang Tổng quan mở ngay; các trang khác tải sẵn lúc máy rảnh, nên lần mở đầu tiên nhẹ hơn
const later: (() => Promise<unknown>)[] = [];
function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>) { later.push(load); return lazy(() => load().then(c => ({ default: c }))); }
const Incidents = lazyPage(() => import('./incidents').then(m => m.Incidents));
const Summary = lazyPage(() => import('./summary').then(m => m.Summary));
const NotificationsPage = lazyPage(() => import('./notifications').then(m => m.NotificationsPage));
const ArchivePage = lazyPage(() => import('./archive').then(m => m.ArchivePage));
const UsersPage = lazyPage(() => import('./users').then(m => m.UsersPage));
const LocationsPage = lazyPage(() => import('./locations').then(m => m.LocationsPage));
const Access = lazyPage(() => import('./access').then(m => m.Access));

const MENU: [string, [string, string, LucideIcon][]][] = [
  ['Giám sát', [['dash', 'Tổng quan', LayoutDashboard], ['inc', 'Bất thường', TriangleAlert], ['noti', 'Thông báo', Bell]]],
  ['Báo cáo', [['report', 'Tổng kết và so sánh', ChartColumn], ['archive', 'Báo cáo tháng, dọn ảnh', Archive]]],
  ['Thiết lập', [['users', 'Nhân viên và quyền', UsersIcon], ['loc', 'Vị trí, bộ phận, loại', Building2], ['access', 'Link cho điện thoại', QrCode]]],
];
const KEYS = MENU.flatMap(([, items]) => items.map(x => x[0]));

export function AdminApp() {
  const { me, unread, logout } = useSession();
  const [route, id] = useRoute();
  const page = KEYS.includes(route) ? route : 'dash';
  const [status, setStatus] = useState(''); // trạng thái đang lọc ở trang Bất thường
  useEffect(() => { const t = setTimeout(() => later.forEach(f => f().catch(() => {})), 1500); return () => clearTimeout(t); }, []);
  return <>
    <aside>
      <div className="brand"><img src={`${BASE}/icon.svg`} alt="" /><span>{CONFIG.orgName}</span></div>
      {MENU.map(([group, items]) => <div key={group}><h6>{group}</h6>{items.map(([key, text, Icon]) =>
        <a key={key} href={'#' + key} title={text} className={page === key ? 'on' : ''}><Icon className="ic" /><span>{text}</span>{key === 'noti' && unread > 0 && <i>{unread}</i>}</a>)}</div>)}
      <div className="grow" />
      <a title="Giao diện điện thoại" role="button" tabIndex={0} onClick={() => openPage('mobile')} onKeyDown={e => e.key === 'Enter' && openPage('mobile')}><Smartphone className="ic" /><span>Giao diện điện thoại</span></a>
      <div className="who"><Avatar name={me.user.full_name} /><div>{me.user.full_name}<small>Quản lý</small></div><button onClick={logout} title="Đăng xuất" aria-label="Đăng xuất"><LogOut className="ic" /></button></div>
    </aside>
    <section id="page"><Suspense fallback={<Skeleton rows={8} />}>
      {page === 'dash' && <Dashboard openId={id} onStatus={setStatus} />}
      {page === 'inc' && <Incidents openId={id} status={status} setStatus={setStatus} />}
      {page === 'noti' && <NotificationsPage />}
      {page === 'report' && <Summary />}
      {page === 'archive' && <ArchivePage />}
      {page === 'users' && <UsersPage />}
      {page === 'loc' && <LocationsPage />}
      {page === 'access' && <Access />}</Suspense>
    </section>
    <Tooltip />
  </>;
}
