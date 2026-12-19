// ====================================================================
//  Dùng chung cho giao diện điện thoại (app.js) và quản lý (admin.js)
//  Toàn bộ việc đọc/ghi dữ liệu Supabase nằm trong file này (đối tượng DB).
// ====================================================================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STATUS = { new: 'Chờ cải thiện', in_progress: 'Đang cải thiện', resolved: 'Đã cải thiện', closed: 'Đã đóng' };
const SEVERITY = { low: 'Thấp', normal: 'Bình thường', high: 'Cao', urgent: 'Khẩn cấp' };
const BUCKET = 'photos';

const sb = supabase.createClient(TT_CONFIG.url, TT_CONFIG.key);
let ME = null, LOC = null;

// Dịch lỗi thường gặp sang tiếng Việt
function viErr(m) {
  m = String(m || 'Lỗi');
  if (/Invalid login credentials/i.test(m)) return 'Sai tên đăng nhập hoặc mật khẩu';
  if (/rate limit|too many/i.test(m)) return 'Thử quá nhiều lần, vui lòng đợi ít phút';
  if (/JWT|not authenticated|session/i.test(m)) return 'Phiên đăng nhập hết hạn, hãy đăng nhập lại';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Mất kết nối mạng';
  if (/duplicate key.*employee_code/i.test(m)) return 'Mã nhân viên đã tồn tại';
  return m;
}
async function q(p) { const { data, error } = await p; if (error) throw new Error(viErr(error.message)); return data; }

function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}
const fmtDate = d => d ? new Date(d).toLocaleDateString('vi-VN') : '';
const fmtTime = d => d ? new Date(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
function timeAgo(t) {
  const d = (Date.now() - new Date(t)) / 60000;
  if (d < 1) return 'vừa xong'; if (d < 60) return Math.floor(d) + ' phút trước';
  if (d < 1440) return Math.floor(d / 60) + ' giờ trước'; return fmtTime(t);
}
const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD theo giờ máy
const isOverdue = i => (i.status === 'new' || i.status === 'in_progress') && i.due_date && i.due_date < today();
const nameOf = (list, id) => (LOC[list].find(x => x.id == id) || {}).name || '';
const locText = i => [i.zone_name, i.building_name, i.floor_name].filter(Boolean).join(' › ') + (i.location_note ? ` (${i.location_note})` : '');
const statusBadge = s => `<span class="badge st-${s}">${esc(STATUS[s])}</span>`;
const sevBadge = s => s === 'normal' ? '' : `<span class="badge sev-${s}">${esc(SEVERITY[s])}</span>`;
const options = (list, sel, empty = '-- Chọn --') => `<option value="">${empty}</option>` + list.map(x => `<option value="${x.id}" ${x.id == sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
const personName = p => p ? p.full_name + (p.employee_code ? ` (${p.employee_code})` : '') : '';

// ---------- Ảnh ----------
async function compress(file, max = 1280, quality = 0.72) {
  // Nén còn khoảng 150-250KB/ảnh để tiết kiệm dung lượng miễn phí
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', quality));
    return new File([blob], 'anh.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}
async function uploadPhotos(files) {
  const paths = [];
  for (const f of files) {
    const path = `${ME.user.id}/${new Date().toISOString().slice(0, 7)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    await q(sb.storage.from(BUCKET).upload(path, f, { contentType: 'image/jpeg' }));
    paths.push(path);
  }
  return paths;
}
const URLS = new Map(); // đường dẫn ảnh -> link tạm (1 giờ)
async function signUrls(paths) {
  const need = [...new Set(paths.filter(p => p && !URLS.has(p)))];
  for (let i = 0; i < need.length; i += 100) {
    const res = await q(sb.storage.from(BUCKET).createSignedUrls(need.slice(i, i + 100), 3600));
    res.forEach(r => r.signedUrl && URLS.set(r.path, r.signedUrl));
  }
}
const imgUrl = p => URLS.get(p) || '';

// ---------- Đọc / ghi dữ liệu ----------
const INC_COLS = `*, zone:zones(name), building:buildings(name), floor:floors(name), department:departments(name), category:categories(name),
  reporter:profiles!reporter_id(full_name, employee_code), assignees:incident_assignees(user:profiles(id, full_name, employee_code)), photos(path, phase, update_id)`;
function norm(i) {
  return {
    ...i, zone_name: i.zone?.name, building_name: i.building?.name, floor_name: i.floor?.name,
    department_name: i.department?.name, category_name: i.category?.name,
    reporter_name: i.reporter?.full_name, reporter_code: i.reporter?.employee_code,
    assignees: (i.assignees || []).map(a => a.user).filter(Boolean),
    assignee_names: (i.assignees || []).map(a => personName(a.user)).join(', '),
    before: (i.photos || []).filter(p => p.phase === 'report').map(p => p.path),
    after: (i.photos || []).filter(p => p.phase === 'after').map(p => p.path),
    thumb: (i.photos || []).find(p => p.phase === 'report')?.path,
  };
}
const DB = {
  async login(key, password) {
    const email = await q(sb.rpc('login_email', { p_key: key }));
    if (!email) throw new Error('Sai tên đăng nhập hoặc mật khẩu');
    await q(sb.auth.signInWithPassword({ email, password }));
  },
  async me() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    const user = await q(sb.rpc('me'));
    if (!user?.id) return null;
    return { user, impersonating: !!localStorage.getItem('tt_admin_session') };
  },
  async unread() {
    const { count } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', ME.user.id).eq('read', false);
    return count || 0;
  },
  async locations() {
    const [zones, buildings, floors, departments, categories] = await Promise.all(['zones', 'buildings', 'floors', 'departments', 'categories']
      .map(t => q(sb.from(t).select('*').order(t === 'floors' ? 'id' : 'name'))));
    return { zones, buildings, floors, departments, categories };
  },
  async users() {
    let r = sb.from('profiles').select('*, department:departments(name)').order('full_name');
    if (ME.user.role !== 'admin') r = r.eq('active', true);
    return (await q(r)).map(u => ({ ...u, department_name: u.department?.name }));
  },
  async incidents(f = {}) {
    let r = sb.from('incidents').select(INC_COLS).order('id', { ascending: false }).limit(f.limit || 300);
    if (f.status) r = r.eq('status', f.status);
    if (f.zone_id) r = r.eq('zone_id', f.zone_id);
    if (f.department_id) r = r.eq('department_id', f.department_id);
    if (f.category_id) r = r.eq('category_id', f.category_id);
    if (f.from) r = r.gte('created_at', new Date(f.from + 'T00:00:00').toISOString());
    if (f.to) r = r.lt('created_at', new Date(new Date(f.to + 'T00:00:00').getTime() + 864e5).toISOString());
    if (f.q) { const s = f.q.replace(/[%,()]/g, ' '); r = r.or(`title.ilike.%${s}%,description.ilike.%${s}%,location_note.ilike.%${s}%`); }
    if (f.mine === 'reported') r = r.eq('reporter_id', ME.user.id);
    if (f.mine === 'assigned') {
      const ids = (await q(sb.from('incident_assignees').select('incident_id').eq('user_id', ME.user.id))).map(x => x.incident_id);
      r = r.in('id', ids.length ? ids : [0]);
    }
    const rows = (await q(r)).map(norm);
    await signUrls(rows.map(i => i.thumb));
    return rows;
  },
  async incident(id) {
    const i = norm(await q(sb.from('incidents').select(INC_COLS + ', updates(*, user:profiles(full_name, employee_code))').eq('id', id).single()));
    i.updates.sort((a, b) => a.id - b.id);
    for (const u of i.updates) { u.full_name = u.user?.full_name; u.employee_code = u.user?.employee_code; u.photos = (i.photos || []).filter(p => p.update_id === u.id).map(p => p.path); }
    await signUrls((i.photos || []).map(p => p.path));
    sb.from('notifications').update({ read: true }).eq('user_id', ME.user.id).eq('incident_id', id).then(() => {});
    return i;
  },
  async createIncident(data, before, after) {
    const photos = await uploadPhotos(before);
    const after_photos = await uploadPhotos(after);
    return q(sb.rpc('create_incident', { p: { ...data, photos, after_photos } }));
  },
  async addUpdate(id, note, status, assignees, files) {
    const photos = await uploadPhotos(files);
    return q(sb.rpc('add_update', { p_incident: +id, p_note: note || '', p_status: status || '', p_assignees: assignees, p_photos: photos }));
  },
  notifications: () => q(sb.from('notifications').select('*').eq('user_id', ME.user.id).order('id', { ascending: false }).limit(100)),
  readAll: () => q(sb.from('notifications').update({ read: true }).eq('user_id', ME.user.id).eq('read', false)),
  async changePassword(oldPw, newPw) {
    if (!newPw || newPw.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự');
    if (newPw === oldPw) throw new Error('Mật khẩu mới phải khác mật khẩu cũ');
    const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.auth.signInWithPassword({ email: user.email, password: oldPw });
    if (error) throw new Error('Mật khẩu hiện tại không đúng');
    await q(sb.auth.updateUser({ password: newPw }));
    await q(sb.rpc('password_changed'));
  },
  // Việc của quản lý cần khóa bí mật -> gọi hàm admin-users trên Supabase
  async adminFn(body) {
    const { data, error } = await sb.functions.invoke('admin-users', { body });
    if (error) {
      let msg = error.message;
      try { msg = (await error.context.json()).error || msg; } catch {}
      throw new Error(viErr(msg));
    }
    return data;
  },
};

// ---------- Đăng nhập / phiên ----------
async function loadMe() {
  ME = await DB.me();
  if (!ME) { showLogin(); throw new Error('login'); }
  if (!ME.user.active) { await sb.auth.signOut(); showLogin(); throw new Error('locked'); }
  if (ME.user.must_change_password && !ME.impersonating) { forceChangePassword(); throw new Error('must change'); }
  return ME;
}
async function loadLoc() { LOC = await DB.locations(); return LOC; }

function showLogin() {
  document.body.className = document.body.className.replace('desk', 'mobile');
  document.body.innerHTML = `<div class="login">
    <img src="icon.svg" width="72"><h1>${esc(TT_CONFIG.orgName)}</h1>
    <form id="lf"><input name="username" placeholder="Tên đăng nhập hoặc mã NV" autocapitalize="none" autocomplete="username" required>
    <input name="password" type="password" placeholder="Mật khẩu" autocomplete="current-password" required>
    <button class="btn primary big">Đăng nhập</button></form></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const b = $('#lf button'); b.disabled = true;
    try { await DB.login(e.target.username.value.trim(), e.target.password.value); location.reload(); }
    catch (err) { toast(err.message, true); b.disabled = false; }
  };
}
function forceChangePassword() {
  document.body.innerHTML = `<div class="login"><img src="icon.svg" width="64"><h1>Đặt mật khẩu mới</h1>
    <p class="muted">Xin chào ${esc(ME.user.full_name)}. Lần đầu đăng nhập, hãy đặt mật khẩu của riêng bạn.</p>
    <form id="cf"><input type="password" name="old_password" placeholder="Mật khẩu hiện tại" required>
    <input type="password" name="new_password" placeholder="Mật khẩu mới (≥ 6 ký tự)" required minlength="6">
    <input type="password" name="again" placeholder="Nhập lại mật khẩu mới" required>
    <button class="btn primary big">Lưu mật khẩu</button></form>
    <button class="btn ghost" onclick="logout()" style="margin-top:10px">Đăng xuất</button></div>`;
  $('#cf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.new_password.value !== f.again.value) return toast('Hai mật khẩu mới không khớp', true);
    try { await DB.changePassword(f.old_password.value, f.new_password.value); toast('Đã đổi mật khẩu'); setTimeout(() => location.reload(), 600); }
    catch (err) { toast(err.message, true); }
  };
}
async function logout() {
  const saved = localStorage.getItem('tt_admin_session');
  if (saved) {
    // Đang đăng nhập thay -> quay lại tài khoản quản lý
    localStorage.removeItem('tt_admin_session');
    await sb.auth.signOut({ scope: 'local' });
    const s = JSON.parse(saved);
    const { error } = await sb.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
    location.href = error ? 'index.html' : 'admin.html';
    return;
  }
  await sb.auth.signOut({ scope: 'local' });
  location.href = 'index.html';
}
async function impersonate(userId) {
  const { data: { session } } = await sb.auth.getSession();
  const { token_hash } = await DB.adminFn({ action: 'impersonate', user_id: userId });
  localStorage.setItem('tt_admin_session', JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token }));
  let { error } = await sb.auth.verifyOtp({ token_hash, type: 'email' });
  if (error) ({ error } = await sb.auth.verifyOtp({ token_hash, type: 'magiclink' }));
  if (error) { localStorage.removeItem('tt_admin_session'); await sb.auth.setSession(session); throw new Error(viErr(error.message)); }
  location.href = 'index.html#home';
}

// ---------- Thành phần giao diện ----------
function photoPicker(el) {
  const files = [];
  el.innerHTML = `<div class="photos-row"></div>
    <label class="btn ghost"><input type="file" accept="image/*" capture="environment" hidden>📷 Chụp ảnh</label>
    <label class="btn ghost"><input type="file" accept="image/*" multiple hidden>🖼️ Thư viện</label>`;
  const row = $('.photos-row', el);
  const render = () => row.innerHTML = files.map((f, i) => `<div class="thumb"><img src="${URL.createObjectURL(f)}"><b data-i="${i}">×</b></div>`).join('');
  row.onclick = e => { if (e.target.dataset.i) { files.splice(e.target.dataset.i, 1); render(); } };
  $$('input', el).forEach(inp => inp.onchange = async () => {
    for (const f of inp.files) if (files.length < 10) files.push(await compress(f));
    inp.value = ''; render();
  });
  return { files };
}
function userTagger(el, users, selected = []) {
  const sel = new Set(selected);
  el.innerHTML = `<input class="tag-search" placeholder="🔍 Tìm tên hoặc mã NV..."><div class="tag-list"></div>`;
  const list = $('.tag-list', el), qi = $('.tag-search', el);
  const render = () => {
    const s = qi.value.toLowerCase();
    const shown = users.filter(u => u.can_handle && u.active && (sel.has(u.id) || !s || u.full_name.toLowerCase().includes(s) || (u.department_name || '').toLowerCase().includes(s) || (u.employee_code || '').toLowerCase().includes(s)));
    list.innerHTML = shown.map(u => `<span class="chip ${sel.has(u.id) ? 'on' : ''}" data-id="${u.id}">${sel.has(u.id) ? '✓ ' : '@'}${esc(u.full_name)}${u.employee_code ? ` <small>${esc(u.employee_code)}</small>` : ''}${u.department_name ? ` <small>${esc(u.department_name)}</small>` : ''}</span>`).join('') || '<small class="muted">Không có ai</small>';
  };
  list.onclick = e => { const c = e.target.closest('.chip'); if (!c) return; const id = c.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); render(); };
  qi.oninput = render; render();
  return { get: () => [...sel] };
}
function locationSelects(form) {
  const z = form.zone_id, b = form.building_id, f = form.floor_id;
  z.innerHTML = options(LOC.zones, null, '-- Khu --');
  const fillB = () => { b.innerHTML = options(LOC.buildings.filter(x => x.zone_id == z.value), null, '-- Tòa --'); fillF(); };
  const fillF = () => { f.innerHTML = options(LOC.floors.filter(x => x.building_id == b.value), null, '-- Tầng --'); };
  z.onchange = fillB; b.onchange = fillF; fillB();
  if (form.department_id) form.department_id.innerHTML = options(LOC.departments, null, '-- Bộ phận phụ trách --');
  if (form.category_id) form.category_id.innerHTML = options(LOC.categories, null, '-- Loại bất thường --');
}
const pics = list => list.map(p => `<a href="${imgUrl(p)}" target="_blank"><img src="${imgUrl(p)}" loading="lazy"></a>`).join('');
function beforeAfter(i) {
  if (i.photos_purged) return `<div class="box muted">🗄️ Ảnh của bất thường này đã được lưu vào file báo cáo tháng và xóa khỏi hệ thống.</div>`;
  return `<div class="ba">
    <div><b>Trước</b><div class="photos-row">${pics(i.before) || '<small class="muted">Không có ảnh</small>'}</div></div>
    <div><b>Sau cải thiện</b><div class="photos-row">${pics(i.after) || '<small class="muted">Chưa có</small>'}</div></div></div>`;
}
function infoBox(i) {
  return `<div class="info">
    ${i.category_name ? `<div>🏷️ Loại: ${esc(i.category_name)}</div>` : ''}
    <div>📍 ${esc(locText(i) || 'Chưa rõ')}</div>
    <div>🏢 Bộ phận: ${esc(i.department_name || 'Chưa rõ')}</div>
    <div>🙋 Người phát hiện: ${esc(i.reporter_name)}${i.reporter_code ? ` (${esc(i.reporter_code)})` : ''} · ${fmtTime(i.created_at)}</div>
    <div>👷 Người cải thiện: ${esc(i.assignee_names || (i.self_handled ? i.reporter_name : 'Chưa giao'))}</div>
    ${i.improve_note ? `<div>📝 Yêu cầu: ${esc(i.improve_note)}</div>` : ''}
    ${i.due_date ? `<div>⏰ Hạn: ${fmtDate(i.due_date)}${isOverdue(i) ? ' <span class="badge st-new">Quá hạn</span>' : ''}</div>` : ''}
  </div>`;
}
function timeline(i) {
  return i.updates.map(u => `<div class="tl">
    <div class="tl-head"><b>${esc(u.full_name)}</b>${u.employee_code ? ` <small class="muted">${esc(u.employee_code)}</small>` : ''} <small class="muted">${fmtTime(u.created_at)}</small>
      ${u.status_to ? statusBadge(u.status_to) : ''}</div>
    ${u.note ? `<div>${esc(u.note)}</div>` : ''}
    ${u.photos.length ? `<div class="photos-row">${pics(u.photos)}</div>` : ''}
  </div>`).join('');
}
// Khung hành động "Cải thiện" dùng chung cho điện thoại và quản lý
function actionForm(i, users, onDone) {
  const isAssignee = i.assignees.some(a => a.id === ME.user.id);
  const canFix = ME.user.role === 'admin' || isAssignee || i.reporter_id === ME.user.id || ME.user.can_handle;
  const canClose = ME.user.role === 'admin' || i.reporter_id === ME.user.id;
  const open = i.status === 'new' || i.status === 'in_progress';
  let html;
  if (open && canFix) html = `<h3>🛠️ Cải thiện</h3><label>Ảnh sau cải thiện</label><div class="pp"></div>
    <textarea name="note" rows="2" placeholder="Đã làm gì để cải thiện / tiến độ..."></textarea>
    <button type="button" class="btn primary big" data-st="resolved">✅ Đã cải thiện xong</button>
    <button type="button" class="btn big" data-st="in_progress">💬 Cập nhật tiến độ</button>
    <details><summary>@ Giao thêm người cải thiện</summary><div class="tg"></div><button type="button" class="btn" data-st="">Giao việc</button></details>`;
  else if (i.status === 'resolved' && canClose) html = `<h3>Kiểm tra kết quả cải thiện</h3>
    <textarea name="note" rows="2" placeholder="Nhận xét (nếu có)..."></textarea><div class="pp"></div>
    <button type="button" class="btn primary big" data-st="closed">👍 Đạt, đóng lại</button>
    <button type="button" class="btn big danger" data-st="in_progress">↩️ Chưa đạt, cải thiện lại</button>`;
  else if (i.status === 'closed' && canClose) html = `<textarea name="note" rows="2" placeholder="Lý do mở lại..."></textarea><div class="pp"></div>
    <button type="button" class="btn big" data-st="in_progress">↩️ Mở lại để cải thiện</button>`;
  else html = `<h3>Bình luận</h3><div class="pp"></div><textarea name="note" rows="2" placeholder="Ghi chú..."></textarea><button type="button" class="btn big" data-st="">Gửi</button>`;
  const f = document.createElement('form'); f.className = 'form'; f.innerHTML = html;
  const pp = photoPicker($('.pp', f));
  const tg = $('.tg', f) ? userTagger($('.tg', f), users.filter(u => !i.assignees.some(a => a.id === u.id))) : { get: () => [] };
  $$('[data-st]', f).forEach(btn => btn.onclick = async () => {
    const st = btn.dataset.st;
    if (st === 'resolved' && !pp.files.length && !confirm('Chưa có ảnh sau cải thiện. Vẫn gửi?')) return;
    btn.disabled = true; const label = btn.textContent; btn.textContent = 'Đang gửi...';
    try { await DB.addUpdate(i.id, f.note.value, st, tg.get(), pp.files); toast('Đã cập nhật'); onDone(); }
    catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = label; }
  });
  return f;
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
