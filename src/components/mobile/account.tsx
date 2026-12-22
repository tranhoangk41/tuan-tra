'use client';
import { LogOut, Monitor, Smartphone } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { db } from '@/lib/db';
import { errText } from '@/lib/format';
import { isIos } from '@/lib/push';
import { toast } from '../overlays';
import { PushCard } from '../push';
import { openPage, useSession } from '../session';
import { Avatar } from '../ui';

// Android/Chrome báo trước khi cho phép cài app; giữ lại để dùng cho nút "Cài đặt ngay"
let installEvent: (Event & { prompt: () => void }) | null = null;
if (typeof window !== 'undefined') addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e as typeof installEvent; });

export function Account() {
  const { me: { user: u, impersonating }, loc, logout } = useSession();
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isIos()), []);
  const change = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, f = new FormData(form);
    try { await db.changePassword(String(f.get('old')), String(f.get('new'))); toast('Đã đổi mật khẩu'); form.reset(); } catch (err) { toast(errText(err), true); }
  };
  return <div className="pad">
    <div className="me"><Avatar name={u.full_name} /><div><h2>{u.full_name}</h2><span className="muted">{u.role === 'admin' ? 'Quản lý' : 'Nhân viên'}</span></div></div>
    <dl className="info"><div><dt>Mã nhân viên</dt><dd>{u.employee_code || 'Chưa có'}</dd></div><div><dt>Tên đăng nhập</dt><dd>{u.username}</dd></div>
      <div><dt>Bộ phận</dt><dd>{loc.departments.find(d => d.id === u.department_id)?.name || 'Chưa có'}</dd></div></dl>
    {u.role === 'admin' && !impersonating && <button className="btn big" style={{ marginBottom: 14 }} onClick={() => openPage('admin')}><Monitor className="ic" />Mở giao diện quản lý</button>}
    <PushCard always />
    <div className="note"><Smartphone className="ic" /><div><b>Cài app ra màn hình chính</b><br />
      {ios ? 'Mở bằng Safari, bấm nút Chia sẻ (ô vuông có mũi tên), chọn "Thêm vào MH chính".' : 'Mở bằng Chrome, bấm ⋮, chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".'}
      {installEvent && <div><button className="btn small" style={{ marginTop: 8 }} onClick={() => installEvent?.prompt()}>Cài đặt ngay</button></div>}</div></div>
    <form className="form" onSubmit={change}><h3 className="sect">Đổi mật khẩu</h3>
      <label className="l" htmlFor="p1">Mật khẩu cũ</label><input id="p1" type="password" name="old" autoComplete="current-password" required />
      <label className="l" htmlFor="p2">Mật khẩu mới (từ 6 ký tự)</label><input id="p2" type="password" name="new" autoComplete="new-password" required />
      <button className="btn big">Đổi mật khẩu</button></form>
    <button className="btn danger big" style={{ marginTop: 28 }} onClick={logout}><LogOut className="ic" />{impersonating ? 'Quay lại quản lý' : 'Đăng xuất'}</button></div>;
}
