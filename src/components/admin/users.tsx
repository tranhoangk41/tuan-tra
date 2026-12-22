'use client';
import { KeyRound, Search, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DEMO } from '@/lib/config';
import { db } from '@/lib/db';
import { errText } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import type { User } from '@/lib/types';
import { toast } from '../overlays';
import { openPage, useSession } from '../session';
import { Avatar, Options, PageHead } from '../ui';
import { Drawer } from './drawer';

export function UsersPage() {
  const { me, users } = useSession();
  const [text, setText] = useState(''), [edit, setEdit] = useState<User | 'new' | null>(null);
  const [pushed] = useLoad(db.pushUsers, []);
  const s = text.toLowerCase();
  const shown = users.filter(u => [u.full_name, u.employee_code, u.username, u.phone, u.department_name].some(x => (x || '').toLowerCase().includes(s)));
  const loginAs = async (u: User) => {
    if (DEMO) return toast('Bản xem thử: đăng nhập thay chạy ở bản chính thức');
    try { await db.impersonate(u.id); openPage('home'); } catch (e) { toast(errText(e), true); }
  };
  return <>
    <PageHead title="Nhân viên và quyền" sub={`${users.filter(u => u.active).length} tài khoản đang hoạt động`}>
      <div className="search"><Search className="ic" /><input value={text} onChange={e => setText(e.target.value)} placeholder="Tìm mã NV, tên" aria-label="Tìm nhân viên" /></div><button className="btn primary" onClick={() => setEdit('new')}><UserPlus className="ic" />Cấp tài khoản</button></PageHead>
    <div className="panel tw"><table className="tbl"><thead><tr><th>Họ tên</th><th>Mã NV</th><th>Tên đăng nhập</th><th>Số điện thoại</th><th>Bộ phận</th><th>Vai trò</th><th>Quyền</th><th>Thông báo</th><th>Trạng thái</th><th /></tr></thead>
      <tbody>{shown.map(u => <tr key={u.id}><td><div className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={u.full_name} /><b>{u.full_name}</b></div></td><td><span className="code">{u.employee_code}</span></td><td>{u.username}</td><td className="num">{u.phone}</td><td>{u.department_name}</td>
        <td>{u.role === 'admin' ? 'Quản lý' : 'Nhân viên'}</td><td>{[u.can_report && 'Báo', u.can_handle && 'Cải thiện'].filter(Boolean).join(', ')}</td><td>{!pushed ? '' : pushed.includes(u.id) ? 'Đã bật' : <span className="muted">Chưa bật</span>}</td><td>{u.active ? <span className="badge st-resolved">Hoạt động</span> : <span className="badge st-closed">Đã khóa</span>}</td>
        <td className="nowrap" style={{ textAlign: 'right' }}>{u.id !== me.user.id && u.active && <button className="btn small ghost" onClick={() => loginAs(u)}><KeyRound className="ic s" />Đăng nhập thay</button>} <button className="btn small" onClick={() => setEdit(u)}>Sửa</button></td></tr>)}
        {!shown.length && <tr><td colSpan={10} className="none">Không tìm thấy ai</td></tr>}</tbody></table></div>
    {edit && <UserForm u={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
  </>;
}
function UserForm({ u, onClose }: { u: User | null; onClose: () => void }) {
  const { loc, reloadUsers } = useSession();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true);
    const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? '').trim();
    try {
      await db.saveUser(u, { full_name: t('full_name'), employee_code: t('employee_code').toUpperCase() || null, phone: t('phone') || null, department_id: +t('department_id') || null, role: t('role') as User['role'], can_report: f.has('can_report'), can_handle: f.has('can_handle') },
        { username: t('username'), password: String(f.get('password') ?? ''), active: f.has('active') });
      await reloadUsers(); toast('Đã lưu'); onClose();
    } catch (err) { toast(errText(err), true); setBusy(false); }
  };
  const check = (name: string, text: string, on: boolean) => <label className="check"><input type="checkbox" name={name} defaultChecked={on} /> {text}</label>;
  return <Drawer title={u ? 'Sửa tài khoản' : 'Cấp tài khoản mới'} onClose={onClose}><form className="form" onSubmit={submit}>
    <label className="l" htmlFor="u1">Họ tên <em>*</em></label><input id="u1" name="full_name" required defaultValue={u?.full_name} />
    <label className="l" htmlFor="u2">Mã nhân viên</label><input id="u2" name="employee_code" defaultValue={u?.employee_code ?? ''} placeholder="VD: NV001 (dùng được để đăng nhập)" />
    <label className="l" htmlFor="u3">Tên đăng nhập {!u && <em>*</em>}</label><input id="u3" name="username" autoCapitalize="none" disabled={!!u} required={!u} defaultValue={u?.username} placeholder="VD: nguyenvana (chữ không dấu)" />
    <label className="l" htmlFor="u4">{u ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : <>Mật khẩu ban đầu <em>*</em></>}</label><input id="u4" name="password" autoComplete="off" required={!u} placeholder="Từ 6 ký tự, nhân viên sẽ được yêu cầu đổi" />
    <label className="l" htmlFor="u5">Số điện thoại</label><input id="u5" name="phone" type="tel" defaultValue={u?.phone ?? ''} />
    <label className="l" htmlFor="u6">Bộ phận</label><select id="u6" name="department_id" defaultValue={u?.department_id ?? ''}><Options list={loc.departments} empty="Không" /></select>
    <label className="l" htmlFor="u7">Vai trò</label><select id="u7" name="role" defaultValue={u?.role ?? 'staff'}><option value="staff">Nhân viên</option><option value="admin">Quản lý</option></select>
    <label className="l">Quyền</label>{check('can_report', 'Được báo bất thường', !u || u.can_report)}{check('can_handle', 'Được nhận việc cải thiện (được gắn tên)', !u || u.can_handle)}
    {u && check('active', 'Tài khoản đang hoạt động (bỏ chọn để khóa)', u.active)}
    <div className="row" style={{ marginTop: 20 }}><button className="btn primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button><button type="button" className="btn ghost" onClick={onClose}>Hủy</button></div></form></Drawer>;
}
