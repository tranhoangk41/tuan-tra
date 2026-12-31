// ====================================================================
//  Toàn bộ việc đọc / ghi dữ liệu Supabase nằm trong file này
// ====================================================================
import { cacheClear } from './cache';
import { isoDay, personName } from './format';
import { compress, loadUrls, toBase64, uploadPhotos } from './photos';
import { pushOff } from './push';
import { callFn, fetchAll, q, sb, viErr } from './supabase';
import type { Counts, Incident, IncidentFilter, Locations, LocTable, Me, Notification, User } from './types';

const ADMIN_SESSION = 'tt_admin_session'; // phiên của quản lý khi đang đăng nhập thay nhân viên
let me: Me | null = null;
const uid = () => me!.user.id;

export const INC_COLS = `*, zone:zones(name), building:buildings(name), floor:floors(name), department:departments(name), category:categories(name),
  reporter:profiles!reporter_id(full_name, employee_code), assignees:incident_assignees(user:profiles(id, full_name, employee_code)), photos(path, phase, update_id)`;

export function norm(i: any): Incident {
  const photos = i.photos || [], assignees = (i.assignees || []).map((a: any) => a.user).filter(Boolean);
  const of = (phase: string) => photos.filter((p: any) => p.phase === phase).map((p: any) => p.path);
  return {
    ...i, photos, assignees, updates: i.updates || [],
    zone_name: i.zone?.name, building_name: i.building?.name, floor_name: i.floor?.name, department_name: i.department?.name, category_name: i.category?.name,
    reporter_name: i.reporter?.full_name, reporter_code: i.reporter?.employee_code,
    assignee_names: assignees.map(personName).join(', '), before: of('report'), after: of('after'), thumb: of('report')[0],
  };
}

/** Hiện nội dung trước, ảnh tự hiện khi có link */
const showPhotos = (paths: (string | undefined)[]) => { loadUrls(paths).catch(e => console.warn('Không lấy được link ảnh:', e)); };

export const db = {
  // ---------- Đăng nhập ----------
  async login(key: string, password: string) {
    const email = await q<string>(sb.rpc('login_email', { p_key: key }));
    if (!email) throw new Error('Sai tên đăng nhập hoặc mật khẩu');
    cacheClear();
    await q(sb.auth.signInWithPassword({ email, password }));
  },
  /** Dùng lại thông tin đăng nhập đã lưu trên máy để mở app ngay, me() kiểm tra lại sau */
  restore(saved: Me) { me = saved; },
  impersonating: () => !!localStorage.getItem(ADMIN_SESSION),
  async me(): Promise<Me | null> {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return (me = null);
    const user = await q<User>(sb.rpc('me'));
    return (me = user?.id ? { user, impersonating: !!localStorage.getItem(ADMIN_SESSION) } : null);
  },
  /** Đăng xuất. Nếu đang đăng nhập thay thì quay lại quản lý; trả về trang cần mở tiếp. */
  async logout(): Promise<'admin' | 'home'> {
    const saved = localStorage.getItem(ADMIN_SESSION);
    cacheClear();
    localStorage.removeItem(ADMIN_SESSION);
    if (!saved) await pushOff().catch(() => {}); // mất mạng vẫn cho đăng xuất
    await sb.auth.signOut({ scope: 'local' });
    if (!saved) return 'home';
    const { error } = await sb.auth.setSession(JSON.parse(saved));
    return error ? 'home' : 'admin';
  },
  async impersonate(userId: string) {
    const { data: { session } } = await sb.auth.getSession();
    const { token_hash } = await callFn<{ token_hash: string }>('admin-users', { action: 'impersonate', user_id: userId });
    const keep = { access_token: session!.access_token, refresh_token: session!.refresh_token };
    cacheClear();
    localStorage.setItem(ADMIN_SESSION, JSON.stringify(keep));
    let { error } = await sb.auth.verifyOtp({ token_hash, type: 'email' });
    if (error) ({ error } = await sb.auth.verifyOtp({ token_hash, type: 'magiclink' }));
    if (error) { localStorage.removeItem(ADMIN_SESSION); await sb.auth.setSession(keep); throw new Error(viErr(error.message)); }
  },
  async changePassword(oldPw: string, newPw: string) {
    if (newPw.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự');
    if (newPw === oldPw) throw new Error('Mật khẩu mới phải khác mật khẩu cũ');
    const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.auth.signInWithPassword({ email: user!.email!, password: oldPw });
    if (error) throw new Error('Mật khẩu hiện tại không đúng');
    await q(sb.auth.updateUser({ password: newPw }));
    await q(sb.rpc('password_changed'));
  },

  // ---------- Danh mục, nhân viên ----------
  async locations(): Promise<Locations> {
    const tables: LocTable[] = ['zones', 'buildings', 'floors', 'departments', 'categories'];
    const rows = await Promise.all(tables.map(t => q(sb.from(t).select('*').order(t === 'floors' ? 'id' : 'name'))));
    return Object.fromEntries(tables.map((t, k) => [t, rows[k]])) as unknown as Locations;
  },
  addLoc: (t: LocTable, rows: object[]) => q(sb.from(t).insert(rows)),
  renameLoc: (t: LocTable, id: number, name: string) => q(sb.from(t).update({ name }).eq('id', id)),
  deleteLoc: (t: LocTable, id: number) => q(sb.from(t).delete().eq('id', id)),
  async users(): Promise<User[]> {
    let r = sb.from('profiles').select('*, department:departments(name)').order('full_name');
    if (me!.user.role !== 'admin') r = r.eq('active', true);
    return (await q<any[]>(r)).map(u => ({ ...u, department_name: u.department?.name }));
  },
  async saveUser(u: User | null, p: Partial<User>, x: { username: string; password: string; active: boolean }) {
    if (!u) return callFn('admin-users', { action: 'create', username: x.username, password: x.password, ...p });
    if (u.id === uid() && (p.role !== 'admin' || !x.active)) throw new Error('Không thể tự hạ quyền hoặc khóa chính mình');
    await q(sb.from('profiles').update(p).eq('id', u.id));
    if (x.password) await callFn('admin-users', { action: 'set_password', user_id: u.id, password: x.password });
    if (x.active !== u.active) await callFn('admin-users', { action: 'set_active', user_id: u.id, active: x.active });
  },

  // ---------- Bất thường ----------
  /** Đếm theo trạng thái ngay trên máy chủ, không tải dữ liệu về */
  async counts(): Promise<Counts> {
    const c = async (f: (x: any) => any) => {
      const { count, error } = await f(sb.from('incidents').select('id', { count: 'exact', head: true }));
      if (error) throw new Error(viErr(error.message));
      return (count as number) || 0;
    };
    const st = (s: string) => c(x => x.eq('status', s));
    const [n, p, r, d, overdue] = await Promise.all([st('new'), st('in_progress'), st('resolved'), st('closed'), c(x => x.in('status', ['new', 'in_progress']).lt('due_date', isoDay()))]);
    return { new: n, in_progress: p, resolved: r, closed: d, overdue, '': n + p + r + d };
  },
  async incidents(f: IncidentFilter = {}): Promise<Incident[]> {
    let r = sb.from('incidents').select(INC_COLS).order('id', { ascending: false }).limit(f.limit || 300);
    if (f.status === 'overdue') r = r.in('status', ['new', 'in_progress']).lt('due_date', isoDay());
    else if (f.status) r = r.eq('status', f.status);
    if (f.zone_id) r = r.eq('zone_id', f.zone_id);
    if (f.department_id) r = r.eq('department_id', f.department_id);
    if (f.category_id) r = r.eq('category_id', f.category_id);
    if (f.from) r = r.gte('created_at', new Date(f.from + 'T00:00:00').toISOString());
    if (f.to) r = r.lt('created_at', new Date(new Date(f.to + 'T00:00:00').getTime() + 864e5).toISOString());
    if (f.q) { const s = f.q.replace(/[%,()]/g, ' '); r = r.or(`title.ilike.%${s}%,description.ilike.%${s}%,location_note.ilike.%${s}%`); }
    if (f.mine === 'reported') r = r.eq('reporter_id', uid());
    if (f.mine === 'assigned') {
      const ids = (await q<any[]>(sb.from('incident_assignees').select('incident_id').eq('user_id', uid()))).map(x => x.incident_id);
      r = r.in('id', ids.length ? ids : [0]);
    }
    const rows = (await q<any[]>(r)).map(norm);
    showPhotos(rows.map(i => i.thumb));
    return rows;
  },
  async incident(id: number | string): Promise<Incident> {
    const i = norm(await q(sb.from('incidents').select(INC_COLS + ', updates(*, user:profiles(full_name, employee_code))').eq('id', id).single()));
    i.updates = i.updates.map((u: any) => ({ ...u, full_name: u.user?.full_name, employee_code: u.user?.employee_code, photos: i.photos.filter(p => p.update_id === u.id).map(p => p.path) })).sort((a, b) => a.id - b.id);
    showPhotos(i.photos.map(p => p.path));
    await sb.from('notifications').update({ read: true }).eq('user_id', uid()).eq('incident_id', id);
    return i;
  },
  /** AI trên máy công ty xem tối đa 3 ảnh đầu, gợi ý tên và loại bất thường. Ảnh thu nhỏ riêng cho AI để gửi nhanh. */
  async analyze(files: File[]): Promise<{ title: string; category_id: number | null }> {
    const images = await Promise.all(files.slice(0, 3).map(async f => toBase64(await compress(f, 1024, 0.7))));
    const id = await q<string>(sb.rpc('ai_request', { p_images: images }));
    for (const end = Date.now() + 60_000; Date.now() < end;) { // máy công ty đang xem, 1,5 giây hỏi lại một lần
      await new Promise(r => setTimeout(r, 1500));
      const r = await q<{ status: string; title: string; category_id: number | null }>(sb.rpc('ai_result', { p_id: id }));
      if (r.status === 'done') return r;
      if (r.status === 'error') throw new Error('AI chưa xem được ảnh');
    }
    throw new Error('AI trả lời quá lâu');
  },
  async createIncident(data: object, before: File[], after: File[]): Promise<number> {
    const [photos, after_photos] = await Promise.all([uploadPhotos(before, uid()), uploadPhotos(after, uid())]);
    return q(sb.rpc('create_incident', { p: { ...data, photos, after_photos } }));
  },
  async addUpdate(id: number, note: string, status: string, assignees: string[], files: File[]) {
    const photos = await uploadPhotos(files, uid());
    return q(sb.rpc('add_update', { p_incident: id, p_note: note, p_status: status, p_assignees: assignees, p_photos: photos }));
  },
  deleteIncident: (id: number) => q(sb.from('incidents').delete().eq('id', id)),
  /** Mốc thời gian (created_at hoặc resolved_at) của các bất thường từ một ngày trở lại đây */
  since: (col: 'created_at' | 'resolved_at', from: Date) =>
    fetchAll<any>(() => sb.from('incidents').select(col).gte(col, from.toISOString()).order('id')).then(rows => rows.map(r => r[col] as string)),
  markPurged: (ids: number[]) => q(sb.rpc('mark_photos_purged', { p_ids: ids })),

  // ---------- Thông báo ----------
  async unread(): Promise<number> {
    const { count } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid()).eq('read', false);
    return count || 0;
  },
  notifications: () => q<Notification[]>(sb.from('notifications').select('*').eq('user_id', uid()).order('id', { ascending: false }).limit(100)),
  /** Mã những người đã bật thông báo trên ít nhất một máy (chỉ quản lý xem được) */
  pushUsers: () => q<string[]>(sb.rpc('push_users')),
  readAll: () => q(sb.from('notifications').update({ read: true }).eq('user_id', uid()).eq('read', false)),
};
