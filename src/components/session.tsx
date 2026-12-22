'use client';
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { cacheClear, cacheGet, cacheSet } from '@/lib/cache';
import { BASE, CONFIG, DEMO } from '@/lib/config';
import { db } from '@/lib/db';
import { errText } from '@/lib/format';
import type { Locations, Me, User } from '@/lib/types';
import { toast } from './overlays';

interface Ctx { me: Me; loc: Locations; users: User[]; unread: number; reloadLoc: () => Promise<void>; reloadUsers: () => Promise<void>; reloadUnread: () => Promise<void>; logout: () => void }
const SessionContext = createContext<Ctx | null>(null);
export const useSession = () => useContext(SessionContext)!;

// Bản xuất tĩnh nằm ở admin.html; khi chạy thử trên máy (npm run dev) là /admin
const ADMIN = `${BASE}/admin${process.env.NODE_ENV === 'production' ? '.html' : ''}`;

/** Chuyển giữa app điện thoại và trang quản lý */
export function openPage(page: 'admin' | 'mobile' | 'home') {
  if (DEMO) return toast('Bản xem thử: dùng nút chuyển Máy tính / Điện thoại ở trên cùng');
  location.href = page === 'admin' ? ADMIN : page === 'mobile' ? `${BASE}/#mobile` : `${BASE}/`;
}

type Boot = Pick<Ctx, 'me' | 'loc' | 'users'>;
const BOOT = '@boot';

type View = 'loading' | 'login' | 'password' | 'ready';

/** Kiểm tra đăng nhập, tải danh mục rồi mới hiện giao diện bên trong */
export function Session({ kind, children }: { kind: 'mobile' | 'desk'; children: ReactNode }) {
  const [view, setView] = useState<View>('loading');
  const [ctx, setCtx] = useState<Boot | null>(null);
  const [unread, setUnread] = useState(0);

  // Lần mở trước đã vào được thì hiện app ngay bằng dữ liệu đã lưu; start() vẫn kiểm tra lại với máy chủ
  const fast = useCallback(() => {
    if (DEMO) return false;
    const b = cacheGet<Boot>(BOOT);
    if (!b || b.me.impersonating !== db.impersonating()) return false;
    const manager = b.me.user.role === 'admin' && !b.me.impersonating;
    if (kind === 'desk' ? !manager : manager && innerWidth >= 900 && !location.hash.includes('mobile')) return false;
    db.restore(b.me); setCtx(b); setView('ready');
    return true;
  }, [kind]);
  const start = useCallback(async () => {
    const me = await db.me();
    if (!me) { cacheClear(); return setView('login'); }
    if (!me.user.active) { await db.logout(); toast('Tài khoản đã bị khóa', true); return setView('login'); }
    if (me.user.must_change_password && !me.impersonating) { setCtx({ me, loc: null!, users: [] }); return setView('password'); }
    const manager = me.user.role === 'admin' && !me.impersonating;
    if (!DEMO) {
      if (kind === 'desk' && !manager) return location.replace(`${BASE}/`);
      // Quản lý mở trang gốc trên máy tính thì chuyển sang giao diện quản lý
      if (kind === 'mobile' && manager && innerWidth >= 900 && !location.hash.includes('mobile')) return location.replace(ADMIN);
    }
    const [loc, users] = await Promise.all([db.locations(), db.users()]);
    cacheSet(BOOT, { me, loc, users }); setCtx({ me, loc, users }); setView('ready');
  }, [kind]);
  const boot = useCallback(() => { const shown = fast(); start().catch(e => { toast(errText(e), true); if (!shown) setView('login'); }); }, [start, fast]);

  useEffect(() => {
    boot();
    if ('serviceWorker' in navigator && !DEMO && process.env.NODE_ENV === 'production') navigator.serviceWorker.register(`${BASE}/sw.js`).catch(() => {});
  }, [boot]);
  useEffect(() => { document.body.className = view === 'login' || view === 'password' ? 'auth' : kind; }, [view, kind]);

  const reloadUnread = useCallback(async () => { try { setUnread(await db.unread()); } catch { /* thử lại ở lần sau */ } }, []);
  useEffect(() => {
    if (view !== 'ready') return;
    reloadUnread(); const t = setInterval(reloadUnread, 30000);
    // sw.js báo sang khi có thông báo đẩy, để số chưa đọc đổi ngay
    const sw = navigator.serviceWorker;
    sw?.addEventListener('message', reloadUnread);
    return () => { clearInterval(t); sw?.removeEventListener('message', reloadUnread); };
  }, [view, reloadUnread]);
  const reloadLoc = useCallback(async () => { const loc = await db.locations(); setCtx(c => c && { ...c, loc }); }, []);
  const reloadUsers = useCallback(async () => { const users = await db.users(); setCtx(c => c && { ...c, users }); }, []);
  const logout = useCallback(async () => {
    if (DEMO) return toast('Bản xem thử: nút này chạy ở bản chính thức');
    try { const to = await db.logout(); if (to === 'home' && kind === 'mobile') { history.replaceState(null, '', location.pathname); location.reload(); } else openPage(to); } catch (e) { toast(errText(e), true); }
  }, [kind]);

  if (view === 'loading') return <div className="boot" role="status" aria-label="Đang tải"><img src={`${BASE}/icon.svg`} alt="" /><i /></div>;
  if (view === 'login') return <Login onDone={boot} />;
  if (view === 'password') return <FirstPassword me={ctx!.me} onDone={boot} onLogout={logout} />;
  return <SessionContext.Provider value={{ ...ctx!, unread, reloadLoc, reloadUsers, reloadUnread, logout }}>{children}</SessionContext.Provider>;
}

function AuthBox({ sub, children }: { sub: string; children: ReactNode }) {
  return <div className="login"><header><img src={`${BASE}/icon.svg`} alt="" /><div><h1>{CONFIG.orgName}</h1><small>{sub}</small></div></header>{children}</div>;
}
function Login({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true);
    const f = new FormData(e.currentTarget);
    try { await db.login(String(f.get('username')).trim(), String(f.get('password'))); onDone(); }
    catch (err) { toast(errText(err), true); setBusy(false); }
  };
  return <AuthBox sub="Đăng nhập để tiếp tục"><form className="form" onSubmit={submit}>
    <label className="l" htmlFor="lu">Tên đăng nhập hoặc mã nhân viên</label><input id="lu" name="username" autoCapitalize="none" autoComplete="username" required />
    <label className="l" htmlFor="lp">Mật khẩu</label><input id="lp" name="password" type="password" autoComplete="current-password" required />
    <button className="btn primary big" disabled={busy}>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'}</button></form>
    <p className="foot muted small">Quên mật khẩu? Liên hệ quản lý để được đặt lại.</p></AuthBox>;
}
function FirstPassword({ me, onDone, onLogout }: { me: Me; onDone: () => void; onLogout: () => void }) {
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), pw = String(f.get('new'));
    if (pw !== f.get('again')) return toast('Hai mật khẩu mới không khớp', true);
    try { await db.changePassword(String(f.get('old')), pw); toast('Đã đổi mật khẩu'); onDone(); } catch (err) { toast(errText(err), true); }
  };
  return <AuthBox sub="Đặt mật khẩu mới"><form className="form" onSubmit={submit}>
    <p style={{ marginTop: 14 }}>Xin chào <b>{me.user.full_name}</b>. Lần đầu đăng nhập, hãy đặt mật khẩu của riêng bạn.</p>
    <label className="l" htmlFor="c1">Mật khẩu hiện tại</label><input id="c1" name="old" type="password" autoComplete="current-password" required />
    <label className="l" htmlFor="c2">Mật khẩu mới (từ 6 ký tự)</label><input id="c2" name="new" type="password" autoComplete="new-password" minLength={6} required />
    <label className="l" htmlFor="c3">Nhập lại mật khẩu mới</label><input id="c3" name="again" type="password" autoComplete="new-password" required />
    <button className="btn primary big">Lưu mật khẩu</button></form>
    <p className="foot"><button className="btn ghost" onClick={onLogout}>Đăng xuất</button></p></AuthBox>;
}
