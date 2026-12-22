'use client';
import { Bell, Camera, ChevronLeft, ClipboardList, User as UserIcon, Wrench, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BASE } from '@/lib/config';
import { code } from '@/lib/format';
import { go, useRoute } from '@/lib/hooks';
import { readPhotos } from '../incident';
import { PushCard } from '../push';
import { useSession } from '../session';
import { Avatar } from '../ui';
import { Account } from './account';
import { Detail } from './detail';
import { IncidentList } from './list';
import { Notifications } from './notifications';
import { Report } from './report';

const TABS: [string, string, LucideIcon][] = [['home', 'Bất thường', ClipboardList], ['mine', 'Việc của tôi', Wrench], ['noti', 'Thông báo', Bell], ['me', 'Tài khoản', UserIcon]];
const TITLES: Record<string, string> = { home: 'Bất thường', mine: 'Việc của tôi', noti: 'Thông báo', me: 'Tài khoản', new: 'Báo bất thường' };

export function MobileApp() {
  const { me, unread, logout } = useSession();
  const [route, id] = useRoute();
  const page = route in TITLES || route === 'i' ? route : 'home';
  const [status, setStatus] = useState('');
  // Ảnh chụp ngay khi bấm nút Báo; "n" đổi thì mở phiếu báo mới
  const [quick, setQuick] = useState<{ n: number; files: File[] }>({ n: 0, files: [] });
  useEffect(() => { window.scrollTo(0, 0); }, [route, id]);

  const deep = page === 'i' || page === 'new';
  const tab = ([key, text, Icon]: (typeof TABS)[number]) => <a key={key} href={'#' + key} className={page === key ? 'on' : ''}><Icon className="ic" />{text}{key === 'noti' && unread > 0 && <i>{unread}</i>}</a>;
  return <>
    {me.impersonating && <div className="imp"><span>Đang dùng tài khoản <b>{me.user.full_name}</b></span><button className="btn small" onClick={logout}>Quay lại quản lý</button></div>}
    <header className="top">
      {deep ? <button className="back" aria-label="Quay lại" onClick={() => history.length > 1 ? history.back() : go('home')}><ChevronLeft className="ic" /></button> : <img src={`${BASE}/icon.svg`} alt="" />}
      <b>{page === 'i' ? `Bất thường ${code(id ?? '')}` : TITLES[page]}</b><a href="#me" aria-label="Tài khoản"><Avatar name={me.user.full_name} /></a></header>
    <main id="view">
      {['mine', 'noti'].includes(page) && <PushCard />}
      {page === 'home' && <IncidentList key="home" status={status} setStatus={setStatus}><PushCard /></IncidentList>}
      {page === 'mine' && <IncidentList key="mine" mine status={status} setStatus={setStatus} />}
      {page === 'new' && <Report key={quick.n} initial={quick.files} onSent={() => setQuick(q => ({ n: q.n, files: [] }))} />}
      {page === 'noti' && <Notifications />}
      {page === 'me' && <Account />}
      {page === 'i' && id && <Detail key={id} id={id} />}
    </main>
    <nav className="tabs">{TABS.slice(0, 2).map(tab)}
      <label className="plus"><span><Camera className="ic" /></span>Báo
        <input id="quickcam" type="file" accept="image/*" capture="environment" hidden onChange={async e => { const files = await readPhotos(e.currentTarget, []); if (files.length) { setQuick(q => ({ n: q.n + 1, files })); go('new'); } }} /></label>
      {TABS.slice(2).map(tab)}</nav>
  </>;
}
