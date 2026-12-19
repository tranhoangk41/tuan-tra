// ====================================================================
//  Giao diện ĐIỆN THOẠI cho nhân viên tuần tra
// ====================================================================
let USERS = [], FILTER = '';
let PENDING_PHOTOS = [];   // ảnh chụp ngay khi bấm nút ＋

async function start() {
  try { await loadMe(); } catch { return; }
  // Quản lý mở trên máy tính thì chuyển sang giao diện quản lý
  if (ME.user.role === 'admin' && !ME.impersonating && innerWidth >= 900 && !location.hash.includes('mobile')) return location.href = 'admin.html';
  await Promise.all([loadLoc(), DB.users().then(u => USERS = u)]);
  shell(); route();
  setInterval(refreshBadge, 30000);
}
function shell() {
  $('#app').innerHTML = `
    ${ME.impersonating ? `<div class="imp">Đang dùng tài khoản <b>${esc(ME.user.full_name)}</b> <button class="btn small" onclick="logout()">Quay lại quản lý</button></div>` : ''}
    <header class="top"><b id="title">Tuần tra</b><span class="muted">${esc(ME.user.full_name)}</span></header>
    <main id="view"></main>
    <nav class="tabs">
      <a data-t="home">🏠<span>Tất cả</span></a>
      <a data-t="mine">📌<span>Việc của tôi</span></a>
      <label class="plus" data-t="new">＋<input type="file" accept="image/*" capture="environment" hidden id="quickcam"></label>
      <a data-t="noti">🔔<span>Thông báo</span><i id="badge"></i></a>
      <a data-t="me">👤<span>Tài khoản</span></a>
    </nav>`;
  $$('.tabs a').forEach(a => a.onclick = () => go(a.dataset.t));
  // Bấm ＋ là mở camera; chụp xong chuyển thẳng sang bước điền thông tin
  $('#quickcam').onchange = async e => {
    PENDING_PHOTOS = [];
    for (const x of e.target.files) PENDING_PHOTOS.push(await compress(x));
    e.target.value = '';
    if (location.hash === '#new') newView(); else go('new');
  };
  refreshBadge();
}
function go(t) { location.hash = t; }
window.onhashchange = () => route();
function route() {
  const [t, id] = (location.hash.slice(1) || 'home').split('/');
  $$('.tabs [data-t]').forEach(a => a.classList.toggle('on', a.dataset.t === t));
  window.scrollTo(0, 0);
  const fn = { home: () => listView(), mine: () => listView('assigned'), new: newView, noti: notiView, me: meView, i: () => detailView(id) }[t] || listView;
  Promise.resolve(fn()).catch(err => toast(err.message, true));
}
async function refreshBadge() {
  try { const n = await DB.unread(); const b = $('#badge'); if (b) b.textContent = n || ''; } catch {}
}
const setTitle = t => $('#title').textContent = t;

// ===== Danh sách =====
async function listView(mine) {
  setTitle(mine ? 'Việc của tôi' : 'Bất thường');
  const v = $('#view');
  v.innerHTML = `<div class="filters">${['', 'new', 'in_progress', 'resolved', 'closed'].map(s => `<span class="chip ${FILTER === s ? 'on' : ''}" data-s="${s}">${s ? STATUS[s] : 'Tất cả'}</span>`).join('')}</div>
    ${mine ? `<div class="filters"><span class="chip ${mine === 'assigned' ? 'on' : ''}" data-m="assigned">Được giao cho tôi</span><span class="chip ${mine === 'reported' ? 'on' : ''}" data-m="reported">Tôi phát hiện</span></div>` : ''}
    <div id="list" class="muted pad">Đang tải...</div>`;
  $$('[data-s]', v).forEach(c => c.onclick = () => { FILTER = c.dataset.s; listView(mine); });
  $$('[data-m]', v).forEach(c => c.onclick = () => listView(c.dataset.m));
  const rows = await DB.incidents({ status: FILTER, mine, limit: 100 });
  $('#list').className = '';
  $('#list').innerHTML = rows.map(card).join('') || '<p class="muted pad">Chưa có bất thường nào.</p>';
}
function card(i) {
  return `<a class="card" href="#i/${i.id}">
    ${i.thumb && imgUrl(i.thumb) ? `<img src="${imgUrl(i.thumb)}" loading="lazy">` : '<div class="noimg">📋</div>'}
    <div class="ci"><div><b>#${i.id} ${esc(i.title)}</b></div>
      <div class="muted small">📍 ${esc(locText(i) || 'Chưa rõ vị trí')}</div>
      <div class="small">${statusBadge(i.status)} ${sevBadge(i.severity)} ${isOverdue(i) ? '<span class="badge st-new">Quá hạn</span>' : ''} <span class="muted">${timeAgo(i.created_at)}</span></div>
      ${i.assignee_names ? `<div class="small muted">👷 ${esc(i.assignee_names)}</div>` : ''}
    </div></a>`;
}

// ===== Báo bất thường: ① Chụp ảnh → ② Thông tin → ③ Cải thiện =====
function newView() {
  setTitle('Báo bất thường');
  if (!ME.user.can_report && ME.user.role !== 'admin') return $('#view').innerHTML = '<p class="pad">Tài khoản chưa được cấp quyền báo bất thường. Liên hệ quản lý.</p>';
  const before = PENDING_PHOTOS.splice(0), after = [];
  let step = before.length ? 2 : 1, mode = null;

  $('#view').innerHTML = `<div class="steps"><span data-s="1">① Chụp ảnh</span><span data-s="2">② Thông tin</span><span data-s="3">③ Cải thiện</span></div>
  <form id="nf" class="form" novalidate>
    <section data-step="1">
      <div class="bigcam">
        <label class="camhit"><input type="file" accept="image/*" capture="environment" hidden id="cam1"><span>📷</span><b>Chụp ảnh bất thường</b></label>
        <label class="btn ghost"><input type="file" accept="image/*" multiple hidden id="lib1">🖼️ Chọn ảnh có sẵn</label>
      </div>
    </section>
    <section data-step="2" hidden>
      <div class="photos-row" id="beforeRow"></div>
      <label class="btn ghost small"><input type="file" accept="image/*" capture="environment" hidden id="cam2">📷 Chụp thêm</label>
      <label>Bất thường là gì? *</label><input name="title" placeholder="VD: Rò rỉ nước, cửa thoát hiểm bị khóa...">
      <label>Loại bất thường</label><select name="category_id"></select>
      <label>Mô tả thêm</label><textarea name="description" rows="2"></textarea>
      <label>Vị trí *</label>
      <div class="grid3"><select name="zone_id"></select><select name="building_id"></select><select name="floor_id"></select></div>
      <input name="location_note" placeholder="Vị trí cụ thể (phòng, hành lang...)">
      <label>Bộ phận phụ trách</label><select name="department_id"></select>
      <label>Mức độ</label>
      <div class="seg">${Object.entries(SEVERITY).map(([k, t]) => `<label><input type="radio" name="severity" value="${k}" ${k === 'normal' ? 'checked' : ''}><span class="sev-${k}">${t}</span></label>`).join('')}</div>
      <button type="button" class="btn primary big" id="to3">Tiếp: Cải thiện →</button>
    </section>
    <section data-step="3" hidden>
      <div class="choice">
        <button type="button" data-mode="self"><span>🛠️</span><b>Tôi tự cải thiện ngay</b><small>Chụp ảnh sau khi cải thiện xong</small></button>
        <button type="button" data-mode="assign"><span>📣</span><b>Giao người khác cải thiện</b><small>@Tag người / bộ phận phụ trách</small></button>
      </div>
      <div id="selfbox" hidden>
        <label>Ảnh sau cải thiện *</label><div class="photos-row" id="afterRow"></div>
        <label class="btn ghost"><input type="file" accept="image/*" capture="environment" hidden id="cam3">📷 Chụp ảnh sau cải thiện</label>
        <label>Đã cải thiện như thế nào?</label><textarea name="handle_note" rows="2" placeholder="VD: Đã mở khóa cửa, báo bảo vệ..."></textarea>
      </div>
      <div id="assignbox" hidden>
        <label>Yêu cầu cải thiện</label><textarea name="improve_note" rows="2" placeholder="Cần làm gì? VD: Thay ống nước, sửa khóa cửa..."></textarea>
        <label>Hạn hoàn thành</label><input type="date" name="due_date">
        <label>Giao cho (@tag)</label><div id="tg"></div>
        <small class="muted">Không tag ai thì cả bộ phận phụ trách sẽ nhận việc.</small>
      </div>
      <button class="btn primary big" id="send" hidden>Gửi</button>
    </section>
  </form>`;

  const f = $('#nf');
  locationSelects(f);
  const tg = userTagger($('#tg'), USERS.filter(u => u.id !== ME.user.id));
  const thumbs = (list, row) => {
    row.innerHTML = list.map((x, i) => `<div class="thumb"><img src="${URL.createObjectURL(x)}"><b data-i="${i}">×</b></div>`).join('');
    row.onclick = e => { if (e.target.dataset.i) { list.splice(e.target.dataset.i, 1); thumbs(list, row); if (list === before && !before.length) show(1); } };
  };
  const addFrom = (inp, list, row, then) => inp.onchange = async () => {
    for (const x of inp.files) if (list.length < 10) list.push(await compress(x));
    inp.value = ''; thumbs(list, row); then && then();
  };
  const show = n => {
    step = n;
    $$('section[data-step]', f).forEach(s => s.hidden = +s.dataset.step !== n);
    $$('.steps span').forEach(s => s.className = +s.dataset.s < n ? 'done' : +s.dataset.s === n ? 'on' : '');
    window.scrollTo(0, 0);
  };
  $$('.steps span').forEach(s => s.onclick = () => { if (+s.dataset.s < step) show(+s.dataset.s); });
  addFrom($('#cam1'), before, $('#beforeRow'), () => before.length && show(2));
  addFrom($('#lib1'), before, $('#beforeRow'), () => before.length && show(2));
  addFrom($('#cam2'), before, $('#beforeRow'));
  addFrom($('#cam3'), after, $('#afterRow'));
  thumbs(before, $('#beforeRow'));

  $('#to3').onclick = () => {
    if (!f.title.value.trim()) { toast('Hãy ghi bất thường là gì', true); return f.title.focus(); }
    if (!f.zone_id.value) return toast('Hãy chọn vị trí (khu)', true);
    show(3);
  };
  $$('[data-mode]', f).forEach(b => b.onclick = () => {
    mode = b.dataset.mode;
    $$('[data-mode]', f).forEach(x => x.classList.toggle('on', x === b));
    $('#selfbox').hidden = mode !== 'self'; $('#assignbox').hidden = mode !== 'assign';
    const send = $('#send'); send.hidden = false;
    send.textContent = mode === 'self' ? '✅ Gửi: đã cải thiện xong' : '📣 Gửi yêu cầu cải thiện';
  });
  f.onsubmit = async e => {
    e.preventDefault();
    if (mode === 'self' && !after.length) return toast('Hãy chụp ảnh sau khi cải thiện', true);
    const btn = $('#send'); btn.disabled = true; const label = btn.textContent; btn.textContent = 'Đang gửi ảnh...';
    const d = Object.fromEntries(new FormData(f));
    const data = {
      title: d.title, description: d.description, category_id: d.category_id, zone_id: d.zone_id, building_id: d.building_id, floor_id: d.floor_id,
      location_note: d.location_note, department_id: d.department_id, severity: d.severity,
      self_handled: mode === 'self', handle_note: d.handle_note, improve_note: d.improve_note, due_date: d.due_date,
      assignees: mode === 'assign' ? tg.get() : [],
    };
    try { const id = await DB.createIncident(data, before, mode === 'self' ? after : []); toast('Đã gửi #' + id); go('i/' + id); }
    catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = label; }
  };
  show(step);
}

// ===== Chi tiết + cải thiện =====
async function detailView(id) {
  setTitle('Bất thường #' + id);
  const i = await DB.incident(id);
  refreshBadge();
  $('#view').innerHTML = `<div class="pad">
    <h2>${esc(i.title)}</h2>
    <div>${statusBadge(i.status)} ${sevBadge(i.severity)}</div>
    ${beforeAfter(i)}
    ${i.description ? `<p>${esc(i.description)}</p>` : ''}
    ${infoBox(i)}
    <div id="act"></div>
    <h3>Quá trình</h3>${timeline(i)}</div>`;
  $('#act').appendChild(actionForm(i, USERS, () => detailView(id)));
}

async function notiView() {
  setTitle('Thông báo');
  const rows = await DB.notifications();
  $('#view').innerHTML = `<div class="pad"><button class="btn small ghost" id="ra">Đánh dấu đã đọc hết</button></div>` +
    (rows.map(n => `<a class="noti ${n.read ? '' : 'unread'}" href="#i/${n.incident_id}">${esc(n.message)}<br><small class="muted">${timeAgo(n.created_at)}</small></a>`).join('') || '<p class="pad muted">Chưa có thông báo.</p>');
  $('#ra').onclick = async () => { await DB.readAll(); notiView(); refreshBadge(); };
}

function meView() {
  setTitle('Tài khoản');
  const isIOS = /iphone|ipad/i.test(navigator.userAgent);
  $('#view').innerHTML = `<div class="pad">
    <h2>${esc(ME.user.full_name)}</h2><p class="muted">${ME.user.employee_code ? 'Mã NV: ' + esc(ME.user.employee_code) + ' · ' : ''}@${esc(ME.user.username)} · ${ME.user.role === 'admin' ? 'Quản lý' : 'Nhân viên'} · ${esc(nameOf('departments', ME.user.department_id) || 'Chưa có bộ phận')}</p>
    ${ME.user.role === 'admin' && !ME.impersonating ? '<a class="btn ghost" href="admin.html">🖥️ Mở giao diện quản lý</a>' : ''}
    <div class="box"><b>Cài app ra màn hình chính</b><br>
      ${isIOS ? 'Mở bằng Safari → bấm nút Chia sẻ (ô vuông có mũi tên) → "Thêm vào MH chính".' : 'Mở bằng Chrome → bấm ⋮ → "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".'}
      <button class="btn small" id="inst" hidden>Cài đặt ngay</button></div>
    <form id="pf" class="form"><h3>Đổi mật khẩu</h3>
      <input type="password" name="old_password" placeholder="Mật khẩu cũ" required>
      <input type="password" name="new_password" placeholder="Mật khẩu mới (≥ 6 ký tự)" required>
      <button class="btn">Đổi mật khẩu</button></form>
    <button class="btn danger big" onclick="logout()">${ME.impersonating ? 'Quay lại quản lý' : 'Đăng xuất'}</button></div>`;
  if (window._installEvt) { $('#inst').hidden = false; $('#inst').onclick = () => window._installEvt.prompt(); }
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    try { await DB.changePassword(e.target.old_password.value, e.target.new_password.value); toast('Đã đổi mật khẩu'); e.target.reset(); }
    catch (err) { toast(err.message, true); }
  };
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window._installEvt = e; });
start();
