// @ts-nocheck
// Dữ liệu mẫu cho BẢN XEM THỬ (npm run demo). Thay cho Supabase, mọi thứ chỉ nằm trong trình duyệt và mất khi tải lại trang.
export function createDemo() {
// Trang quản lý xem bằng tài khoản quản lý, trang điện thoại xem bằng tài khoản nhân viên
const who = typeof location !== 'undefined' && !/admin/.test(location.pathname) ? 'u1' : 'u0';
const now = Date.now(), H = 36e5, D = 24 * H, iso = t => new Date(t).toISOString(), day = t => new Date(t).toLocaleDateString('sv-SE');
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
// Ảnh minh họa vẽ sẵn (không phải ảnh thật)
const room = (wall, floor, body) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><defs><linearGradient id="w" x2="1" y2="1"><stop stop-color="${wall[0]}"/><stop offset="1" stop-color="${wall[1]}"/></linearGradient><linearGradient id="f" x2="0" y2="1"><stop stop-color="${floor[0]}"/><stop offset="1" stop-color="${floor[1]}"/></linearGradient></defs><path fill="url(#w)" d="M0 0h640v480H0z"/><path fill="url(#f)" d="M0 350h640v130H0z"/><path fill="#0002" d="M0 340h640v10H0z"/>${body}</svg>`);
const W1 = ['#dfe2dc', '#b4bab4'], F1 = ['#8e9691', '#6b736f'], W2 = ['#d8d1c2', '#a99f8c'], F2 = ['#7d7468', '#5a5248'];
const pipe = '<path d="M0 120h390v120" fill="none" stroke="#59676b" stroke-width="34"/><path d="M0 112h398" stroke="#93a3a7" stroke-width="7"/><path d="M362 226h56v26h-56z" fill="#434f52"/>';
const door = c => `<path fill="#4b5553" d="M210 60h220v290H210z"/><path fill="${c}" d="M222 72h196v278H222z"/><path fill="#fff2" d="M222 72h60v278h-60z"/><path fill="#c9d0cd" d="M240 214h160v14H240z"/><path fill="#1d8a4e" d="M250 14h140v36H250z"/><path d="M300 32h42m-12-9 12 9-12 9" stroke="#fff" stroke-width="5" fill="none"/>`;
const box = (x, y, s) => `<path fill="#b98a56" d="M${x} ${y}h${s}v${s * .8}h-${s}z"/><path fill="#93693b" d="M${x + s} ${y}l24-18v${s * .8}l-24 18z"/><path fill="#d5a771" d="M${x} ${y}l24-18h${s}l-24 18z"/><path fill="#e6cfa4" d="M${x + s * .42} ${y}h${s * .16}v${s * .8}h-${s * .16}z"/>`;
const ext = '<path fill="#0003" d="M270 372h130v14H270z"/><path fill="#b3261c" d="M282 190q0-30 38-30t38 30v182h-76z"/><path fill="#e0604f" d="M292 192q2-18 16-22v196h-16z"/><path fill="#222" d="M306 128h28v34h-28zM296 116h70v14h-70z"/><path d="M350 128q50 20 44 130" stroke="#222" stroke-width="9" fill="none"/><path fill="#f1ead9" d="M294 232h52v66h-52z"/>';
const panelE = o => `<path fill="#747f82" d="M200 70h240v270H200z"/><path fill="#2b3133" d="M216 86h208v238H216z"/>${[0, 1, 2].map(r => [0, 1, 2, 3, 4].map(c => `<path fill="#d9dedd" d="M${234 + c * 36} ${110 + r * 70}h26v44h-26z"/><path fill="${r === 1 && c === 2 && o ? '#e8562f' : '#37454a'}" d="M${241 + c * 36} ${120 + r * 70}h12v16h-12z"/>`).join('')).join('')}${o ? '<path fill="#8c979a" d="M440 70l90 34v270l-90-34z"/><path fill="#1a1a1a99" d="M296 170q24-60 50 0t-6 60q-60 0-44-60z"/>' : ''}`;
const lamp = on => `<path fill="#89918e" d="M120 60h400v16H120z"/><path fill="${on ? '#fffbe2' : '#6d7472'}" d="M136 76h368v26H136z"/>${on ? '<path fill="#fffbe266" d="M136 102h368l110 248H26z"/>' : '<path fill="#0004" d="M0 0h640v480H0z"/><path fill="#c9cfcb" d="M136 80h110v18H136z"/>'}`;
const IMG = {
  leak: room(W1, F1, pipe + '<path d="M392 254q-6 50 0 116M378 260q-10 40-6 110M404 258q8 50 4 112" stroke="#7fc0d8" stroke-width="6" fill="none"/><ellipse cx="392" cy="400" rx="170" ry="34" fill="#6fb0c9"/><ellipse cx="360" cy="394" rx="80" ry="12" fill="#b9e0ec"/>'),
  leak2: room(W1, F1, pipe + '<path d="M352 210h76v58h-76z" fill="#2f7fa0"/><path d="M352 210h76v12h-76z" fill="#63b0cf"/><ellipse cx="392" cy="404" rx="110" ry="16" fill="#0001"/>'),
  door: room(W2, F2, door('#7f8f8b') + box(180, 290, 110) + box(300, 310, 96) + box(226, 206, 90)), door2: room(W2, F2, door('#7f8f8b')),
  ext: room(W1, F1, ext + '<path fill="#f4c430" d="M306 246h28v28h-28z"/>'), elec: room(W2, F2, panelE(1)), elec2: room(W2, F2, panelE(0)), lamp: room(W1, F1, lamp(0)), lamp2: room(W1, F1, lamp(1)),
  tile: room(W1, ['#c9cbc3', '#a5a89f'], '<path d="M0 415h640M160 350l-70 130M330 350v130M500 350l70 130" stroke="#80847b" stroke-width="4"/><path d="M210 370l50 26-20 24 60 16-14 40M260 396l70-14" stroke="#33362f" stroke-width="7" fill="none"/><path fill="#5f625a" d="M250 392l44 4-6 30-46-6z"/>'),
  trash: room(W2, F2, '<path fill="#2c3230" d="M150 380q-20-130 60-150 90-4 90 150zM290 384q-10-110 60-124 80 4 76 124z"/><path fill="#48514e" d="M190 250q10-16 40-18-20 40-20 100-24-40-20-82z"/>' + box(420, 300, 90)),
};
const zones: any[] = [{ id: 1, name: 'Khu A' }, { id: 2, name: 'Khu B' }, { id: 3, name: 'Khu C' }], buildings: any[] = [], floors: any[] = [];
[[1, 'Tòa A1', 5], [1, 'Tòa A2', 4], [2, 'Tòa B1', 6], [2, 'Nhà xe', 2], [3, 'Kho C1', 2]].forEach(([z, n, k], b) => { buildings.push({ id: b + 1, zone_id: z, name: n }); for (let f = 1; f <= k; f++) floors.push({ id: floors.length + 1, building_id: b + 1, name: 'Tầng ' + f }); });
const departments = ['Kỹ thuật', 'An ninh', 'Vệ sinh', 'PCCC'].map((name, k) => ({ id: k + 1, name }));
const categories = ['Điện', 'Nước', 'PCCC', 'An ninh', 'Vệ sinh', 'Kết cấu'].map((name, k) => ({ id: k + 1, name }));
const P = (id, full_name, employee_code, username, department_id, role = 'staff', x = {}) => ({ id, full_name, employee_code, username, department_id, role, phone: null, active: true, can_report: true, can_handle: true, must_change_password: false, ...x });
const profiles = [P('u0', 'Quản lý mẫu', 'QL001', 'admin', null, 'admin'), P('u1', 'Nguyễn Văn An', 'NV001', 'nguyenvanan', 2), P('u2', 'Trần Minh Bảo', 'NV002', 'tranminhbao', 1), P('u3', 'Lê Thị Cúc', 'NV003', 'lethicuc', 3), P('u4', 'Phạm Quốc Dũng', 'NV004', 'phamquocdung', 1), P('u5', 'Hoàng Thu Hà', 'NV005', 'hoangthuha', 4), P('u6', 'Vũ Đức Long', 'NV006', 'vuduclong', 2, 'staff', { active: false })];
const db = { zones, buildings, floors, departments, categories, profiles, incidents: [], incident_assignees: [], photos: [], updates: [], notifications: [] };
const nid = t => Math.max(0, ...db[t].map(x => x.id)) + 1;
const IMGOF = {}; const photo = (incident_id, key, phase, update_id) => { db.photos.push({ id: nid('photos'), incident_id, path: key, phase, update_id }); if (IMG[key]) IMGOF[key] = IMG[key]; };
const T = [['Rò rỉ ống nước trần hành lang', 2, 1, 'leak', 'leak2', 'Thay đoạn ống nứt, lau khô sàn'], ['Cửa thoát hiểm bị chặn bởi thùng hàng', 3, 4, 'door', 'door2', 'Dọn thùng hàng, giữ lối thoát thông thoáng'], ['Bình chữa cháy hết hạn kiểm định', 3, 4, 'ext', 'ext', 'Đổi bình mới, dán tem kiểm định'], ['Aptomat tủ điện bị cháy xém', 1, 1, 'elec', 'elec2', 'Ngắt nguồn, thay aptomat'], ['Đèn hành lang không sáng', 1, 1, 'lamp', 'lamp2', 'Thay bóng đèn'], ['Gạch nền bị vỡ, dễ vấp ngã', 6, 1, 'tile', 'tile', 'Đặt biển cảnh báo, thay gạch'], ['Rác tồn đọng cạnh cầu thang', 5, 3, 'trash', 'door2', 'Thu gom, nhắc lịch dọn'], ['Khóa cửa kho không chốt được', 4, 2, 'door2', 'door2', 'Thay ổ khóa']];
const HANDLER = { 1: ['u2', 'u4'], 2: ['u1'], 3: ['u3'], 4: ['u5'] };
function seedInc(created, status, k, sev, due) {
  const t = T[k], b = pick(buildings), f = pick(floors.filter(x => x.building_id === b.id)), id = nid('incidents'), self = status === 'closed' && rnd() < .25, h = pick(HANDLER[t[2]]), rep = pick(['u1', 'u3', 'u5', 'u1']);
  const resolved = status === 'resolved' || status === 'closed' ? Math.min(created + (self ? .4 : 5 + rnd() * 50) * H, now - H / 2) : null;
  db.incidents.push({ id, title: t[0], description: null, category_id: t[1], zone_id: b.zone_id, building_id: b.id, floor_id: f.id, location_note: pick([null, 'cạnh thang máy', 'gần phòng kỹ thuật', null]), department_id: t[2], severity: sev, status, self_handled: self, improve_note: self ? null : t[5], due_date: self ? null : day(due ?? created + 3 * D), reporter_id: rep, created_at: iso(created), resolved_at: resolved && iso(resolved), photos_purged: false });
  const up = (user_id, note, status_to, at) => { const u = { id: nid('updates'), incident_id: id, user_id, note, status_to, created_at: iso(at) }; db.updates.push(u); return u.id; };
  photo(id, t[3], 'report', up(rep, 'Phát hiện bất thường', 'new', created));
  if (!self) db.incident_assignees.push({ incident_id: id, user_id: h });
  if (status === 'in_progress') up(h, 'Đã đến kiểm tra, đang chuẩn bị vật tư.', 'in_progress', created + H);
  if (resolved) photo(id, t[4], 'after', up(self ? rep : h, t[5], 'resolved', resolved));
  if (status === 'closed') up(rep, 'Đạt yêu cầu.', 'closed', resolved + H / 4);
}
const SEV = ['normal', 'normal', 'normal', 'low', 'high'];
const anyHour = () => Math.floor(rnd() * 14 - 7) * H;
[[380, 9], [350, 8], [320, 11], [290, 7], [260, 9], [230, 12], [200, 8], [170, 10], [140, 7], [110, 11], [80, 13]].forEach(([d, n]) => { for (let k = 0; k < n; k++) seedInc(now - (d - k * 2.4) * D + anyHour(), 'closed', Math.floor(rnd() * 8), pick(SEV)); });
for (let k = 0; k < 26; k++) seedInc(now - (50 - k * 1.6) * D + anyHour(), 'closed', Math.floor(rnd() * 8), pick(SEV));
[[8, 'closed', 4, 'low'], [7.5, 'closed', 6, 'normal'], [6.6, 'new', 5, 'normal', -3], [6, 'closed', 0, 'high'], [5.2, 'in_progress', 2, 'high', -1], [4.6, 'resolved', 7, 'normal'], [3.4, 'closed', 6, 'normal'], [3.2, 'resolved', 4, 'low'], [2.3, 'in_progress', 7, 'normal', 1], [1.6, 'resolved', 1, 'high'], [1.1, 'in_progress', 4, 'low', 2], [.7, 'new', 6, 'normal', 1], [.2, 'in_progress', 0, 'high', 0], [.08, 'new', 3, 'urgent', 0], [.03, 'new', 1, 'high', 1]].forEach(([d, s, k, v, due]) => seedInc(now - d * D, s, k, v, due == null ? undefined : now + due * D));
const note = (user_id, incident_id, message, at, read = false) => db.notifications.push({ id: nid('notifications'), user_id, incident_id, message, created_at: iso(at), read });

db.incidents.slice(-9).forEach((i, k) => note(who, i.id, i.status === 'resolved' ? 'Đã cải thiện, chờ kiểm tra: ' + i.title : 'Bất thường mới: ' + i.title, new Date(i.created_at).getTime(), k < 6));
if (who !== 'u0') db.incidents.slice(-7).forEach((i, k) => { if (k % 2) db.incident_assignees.push({ incident_id: i.id, user_id: who }); });

const by = (t, id) => db[t].find(x => x.id == id) || null;
const expand = (t, r) => t === 'incidents' ? { ...r, zone: by('zones', r.zone_id), building: by('buildings', r.building_id), floor: by('floors', r.floor_id), department: by('departments', r.department_id), category: by('categories', r.category_id), reporter: by('profiles', r.reporter_id),
  assignees: db.incident_assignees.filter(a => a.incident_id === r.id).map(a => ({ user: by('profiles', a.user_id) })), photos: db.photos.filter(p => p.incident_id === r.id), updates: db.updates.filter(u => u.incident_id === r.id).map(u => ({ ...u, user: by('profiles', u.user_id) })) }
  : t === 'profiles' ? { ...r, department: by('departments', r.department_id) } : { ...r };
class Q {
  constructor(t) { this.t = t; this.f = []; this.op = 'select'; }
  select(c, o = {}) { this.o = o; return this; } insert(v) { this.op = 'insert'; this.v = v; return this; } update(v) { this.op = 'update'; this.v = v; return this; } delete() { this.op = 'delete'; return this; }
  eq(k, v) { this.f.push(r => r[k] == v); return this; } in(k, a) { this.f.push(r => a.some(x => x == r[k])); return this; }
  static cmp(a, b) { return /T/.test(a) && /T/.test(b) ? new Date(a) - new Date(b) : a < b ? -1 : a > b ? 1 : 0; }
  lt(k, v) { this.f.push(r => r[k] != null && Q.cmp(r[k], v) < 0); return this; } gte(k, v) { this.f.push(r => r[k] != null && Q.cmp(r[k], v) >= 0); return this; }
  or(s) { const m = s.match(/ilike\.%(.*?)%/)[1].toLowerCase(); this.f.push(r => [r.title, r.description, r.location_note].some(x => (x || '').toLowerCase().includes(m))); return this; }
  order(k, o = {}) { this.s = [k, o.ascending === false ? -1 : 1]; return this; } limit(n) { this.n = n; return this; } range(a, b) { this.rg = [a, b + 1]; return this; } single() { this.one = 1; return this; }
  run() {
    if (this.op === 'insert') { [].concat(this.v).forEach(v => db[this.t].push({ id: nid(this.t), ...v })); return { data: null, error: null }; }
    let rows = db[this.t].filter(r => this.f.every(f => f(r)));
    if (this.op === 'update') { rows.forEach(r => Object.assign(r, this.v)); return { data: null, error: null }; }
    if (this.op === 'delete') { db[this.t] = db[this.t].filter(r => !rows.includes(r)); return { data: null, error: null }; }
    if (this.o.head) return { count: rows.length, data: null, error: null };
    if (this.s) { const [k, d] = this.s; rows = [...rows].sort((a, b) => (typeof a[k] === 'number' ? a[k] - b[k] : String(a[k]).localeCompare(String(b[k]), 'vi')) * d); }
    if (this.rg) rows = rows.slice(...this.rg); if (this.n) rows = rows.slice(0, this.n);
    rows = rows.map(r => expand(this.t, r)); return { data: this.one ? rows[0] : rows, error: this.one && !rows[0] ? { message: 'Không tìm thấy' } : null };
  }
  then(a, b) { return Promise.resolve(this.run()).then(a, b); }
}
const RPC = {
  me: () => by('profiles', who), login_email: () => 'demo', password_changed: () => null, push_users: () => db.profiles.filter((_, k) => k % 3).map(p => p.id), storage_usage: () => ({ mb: 38.2, files: 214 }),
  mark_photos_purged: ({ p_ids }) => { p_ids.forEach(id => by('incidents', id).photos_purged = true); db.photos = db.photos.filter(p => !p_ids.includes(p.incident_id)); },
  create_incident({ p }) {
    const id = nid('incidents'), n = v => v ? +v : null, t = iso(Date.now());
    db.incidents.push({ id, title: p.title, description: p.description, category_id: n(p.category_id), zone_id: n(p.zone_id), building_id: n(p.building_id), floor_id: n(p.floor_id), location_note: p.location_note, department_id: n(p.department_id), severity: p.severity, status: p.self_handled ? 'resolved' : 'new', self_handled: p.self_handled, improve_note: p.improve_note, due_date: p.due_date || null, reporter_id: who, created_at: t, resolved_at: p.self_handled ? t : null, photos_purged: false });
    const up = (s, note) => { const u = nid('updates'); db.updates.push({ id: u, incident_id: id, user_id: who, note, status_to: s, created_at: t }); return u; };
    const a = up('new', 'Phát hiện bất thường'); p.photos.forEach(x => photo(id, x, 'report', a));
    if (p.self_handled) { const b = up('resolved', p.handle_note || 'Đã tự cải thiện'); p.after_photos.forEach(x => photo(id, x, 'after', b)); }
    p.assignees.forEach(u => db.incident_assignees.push({ incident_id: id, user_id: u })); return id;
  },
  add_update({ p_incident, p_note, p_status, p_assignees, p_photos }) {
    const i = by('incidents', p_incident), u = nid('updates'); db.updates.push({ id: u, incident_id: i.id, user_id: who, note: p_note || (p_assignees.length ? 'Giao thêm người cải thiện' : ''), status_to: p_status || null, created_at: iso(Date.now()) });
    if (p_status) { i.status = p_status; i.resolved_at = p_status === 'resolved' ? iso(Date.now()) : p_status === 'in_progress' ? null : i.resolved_at; }
    p_photos.forEach(x => photo(i.id, x, 'after', u)); p_assignees.forEach(a => db.incident_assignees.push({ incident_id: i.id, user_id: a })); return null;
  },
};
const ok = data => Promise.resolve({ data, error: null });
return {
  from: t => new Q(t), rpc: (n, a) => ok(RPC[n](a)),
  auth: { getSession: () => ok({ session: { user: {} } }), getUser: () => ok({ user: { email: 'demo' } }), signInWithPassword: () => ok({}), updateUser: () => ok({}), signOut: () => ok({}), setSession: () => ok({}), verifyOtp: () => ok({}) },
  storage: { from: () => ({ upload: (p, f) => { IMGOF[p] = URL.createObjectURL(f); return ok({}); }, createSignedUrls: ps => ok(ps.map(path => ({ path, signedUrl: IMGOF[path] }))), remove: () => ok({}) }) },
  functions: { invoke: (n, { body: b }) => { if (n === 'analyze') return new Promise(r => setTimeout(() => r({ data: { title: 'Rò rỉ nước ống trên trần', category_id: 2 }, error: null }), 1500)); if (b.action === 'create') db.profiles.push(P('u' + Date.now(), b.full_name, b.employee_code, b.username, +b.department_id || null, b.role, { can_report: b.can_report, can_handle: b.can_handle, phone: b.phone })); if (b.action === 'set_active') by('profiles', b.user_id).active = b.active; return ok({}); } },
};
}
