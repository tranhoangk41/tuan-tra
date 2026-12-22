// ====================================================================
//  Giao diện ĐIỆN THOẠI cho nhân viên tuần tra
// ====================================================================
let USERS = [], FILTER = '', MINE = 'assigned';
let PENDING_PHOTOS = [];   // ảnh chụp ngay khi bấm nút Báo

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
    ${ME.impersonating ? `<div class="imp"><span>Đang dùng tài khoản <b>${esc(ME.user.full_name)}</b></span> <button class="btn small" onclick="logout()">Quay lại quản lý</button></div>` : ''}
    <header class="top"><img src="icon.svg" alt="" id="logo"><button class="back" id="back" aria-label="Quay lại" hidden>${ic('chevron-left')}</button><b id="title">Tuần tra</b><a href="#me" aria-label="Tài khoản">${avatar(ME.user.full_name)}</a></header>
    <main id="view"></main>
    <nav class="tabs">
      <a data-t="home">${ic('clipboard-list')}Bất thường</a>
      <a data-t="mine">${ic('wrench')}Việc của tôi</a>
      <label class="plus" data-t="new"><span>${ic('camera')}</span>Báo<input type="file" accept="image/*" capture="environment" hidden id="quickcam"></label>
      <a data-t="noti">${ic('bell')}Thông báo<i id="badge"></i></a>
      <a data-t="me">${ic('user')}Tài khoản</a>
    </nav>`;
  $$('.tabs a').forEach(a => a.onclick = () => go(a.dataset.t));
  $('#back').onclick = () => history.length > 1 ? history.back() : go('home');
  // Bấm Báo là mở camera; chụp xong chuyển thẳng sang bước điền thông tin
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
  if (!$('#view')) return;
  const [t, id] = (location.hash.slice(1) || 'home').split('/');
  $$('.tabs [data-t]').forEach(a => a.classList.toggle('on', a.dataset.t === t || (t === 'mobile' && a.dataset.t === 'home')));
  const deep = t === 'i' || t === 'new'; $('#back').hidden = !deep; $('#logo').hidden = deep;
  window.scrollTo(0, 0);
  const fn = { home: () => listView(), mine: () => listView(MINE), new: newView, noti: notiView, me: meView, i: () => detailView(id) }[t] || listView;
  Promise.resolve(fn()).catch(err => toast(err.message, true));
}
async function refreshBadge() {
  try { const n = await DB.unread(); const b = $('#badge'); if (b) b.textContent = n || ''; } catch {}
}
const setTitle = t => $('#title').textContent = t;

// ===== Danh sách =====
let listRun = 0;
async function listView(mine) {
  const run = ++listRun, here = location.hash;
  setTitle(mine ? 'Việc của tôi' : 'Bất thường');
  const v = $('#view');
  const names = { '': 'Tất cả', ...STATUS, overdue: 'Quá hạn' };
  v.innerHTML = `${mine ? '' : `<div class="sum">
      <button data-s="new"><b data-n="new">–</b><span>Chờ cải thiện</span></button><button data-s="in_progress"><b data-n="in_progress">–</b><span>Đang cải thiện</span></button>
      <button data-s="overdue"><b data-n="overdue">–</b><span>Quá hạn</span></button></div>`}
    <div class="stabs">${Object.entries(names).map(([k, t]) => `<button data-s="${k}" class="${FILTER === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${mine ? `<div class="mseg"><div class="seg2"><button data-m="assigned" class="${mine === 'assigned' ? 'on' : ''}">Được giao cho tôi</button><button data-m="reported" class="${mine === 'reported' ? 'on' : ''}">Tôi phát hiện</button></div></div>` : ''}
    <div id="list"><p class="muted pad">Đang tải...</p></div>`;
  $$('[data-s]', v).forEach(c => c.onclick = () => { FILTER = c.dataset.s; listView(mine).catch(e => toast(e.message, true)); });
  $$('[data-m]', v).forEach(c => c.onclick = () => { MINE = c.dataset.m; listView(MINE).catch(e => toast(e.message, true)); });
  const on = $('.stabs .on', v); if (on) on.parentElement.scrollLeft = on.offsetLeft - 60;
  if (!mine) DB.counts().then(c => $$('[data-n]', v).forEach(b => { b.textContent = c[b.dataset.n]; b.parentElement.classList.toggle('hot', b.dataset.n === 'overdue' && c.overdue > 0); })).catch(() => {});
  const rows = await DB.incidents({ status: FILTER, mine, limit: 100 });
  if (run !== listRun || here !== location.hash) return; // đã chuyển sang mục khác trong lúc tải
  $('#list').innerHTML = rows.length ? `<div class="list">${rows.map(card).join('')}</div>` : blank('inbox', mine ? 'Không có việc nào ở mục này.' : 'Chưa có bất thường nào ở mục này.');
}
function card(i) {
  return `<a class="card" href="#i/${i.id}">
    ${i.thumb && imgUrl(i.thumb) ? `<img src="${esc(imgUrl(i.thumb))}" alt="" loading="lazy">` : `<div class="noimg">${ic('image')}</div>`}
    <div class="ci"><div class="meta">${code(i.id)}<span>${timeAgo(i.created_at)}</span></div>
      <h4>${esc(i.title)}</h4>
      <div class="loc">${esc(locText(i) || 'Chưa rõ vị trí')}</div>
      <div class="row">${statusBadge(i.status)}${i.severity === 'high' || i.severity === 'urgent' ? sevBadge(i.severity) : ''}${isOverdue(i) ? '<span class="late">Quá hạn</span>' : ''}</div>
    </div></a>`;
}

// ===== Báo bất thường: 1 Chụp ảnh → 2 Thông tin → 3 Cải thiện =====
function newView() {
  setTitle('Báo bất thường');
  if (!ME.user.can_report && ME.user.role !== 'admin') return $('#view').innerHTML = blank('lock', 'Tài khoản chưa được cấp quyền báo bất thường. Liên hệ quản lý.');
  const before = PENDING_PHOTOS.splice(0), after = [];
  let step = before.length ? 2 : 1, mode = null;

  $('#view').innerHTML = `<div class="steps">${['Chụp ảnh', 'Thông tin', 'Cải thiện'].map((t, k) => `<button type="button" data-s="${k + 1}"><b></b>${t}</button>`).join('')}</div>
  <form id="nf" class="form" novalidate>
    <section data-step="1">
      <label class="finder"><input type="file" accept="image/*" capture="environment" hidden id="cam1">${ic('camera')}<b>Chụp ảnh bất thường</b><small>Chụp rõ vị trí và chi tiết cần cải thiện</small></label>
      <label class="btn big"><input type="file" accept="image/*" multiple hidden id="lib1">${ic('image')}Chọn ảnh có sẵn</label>
    </section>
    <section data-step="2" hidden>
      <div class="photos-row" id="beforeRow" style="margin:6px 0 12px"></div>
      <label class="btn small"><input type="file" accept="image/*" capture="environment" hidden id="cam2">${ic('camera', 's')}Chụp thêm</label>
      <label class="l" for="n1">Bất thường là gì? <em>*</em></label><input id="n1" name="title" placeholder="VD: Rò rỉ nước, cửa thoát hiểm bị khóa">
      <label class="l">Vị trí <em>*</em></label>
      <div class="grid3"><select name="zone_id" aria-label="Khu"></select><select name="building_id" aria-label="Tòa"></select><select name="floor_id" aria-label="Tầng"></select></div>
      <input name="location_note" placeholder="Vị trí cụ thể (phòng, hành lang)" aria-label="Vị trí cụ thể">
      <label class="l">Mức độ</label>
      <div class="sevpick">${Object.keys(SEVERITY).map(k => `<label><input type="radio" name="severity" value="${k}" ${k === 'normal' ? 'checked' : ''}>${sevBadge(k)}</label>`).join('')}</div>
      <label class="l" for="n2">Loại bất thường</label><select id="n2" name="category_id"></select>
      <label class="l" for="n3">Bộ phận phụ trách</label><select id="n3" name="department_id"></select>
      <label class="l" for="n4">Mô tả thêm</label><textarea id="n4" name="description" rows="2"></textarea>
      <button type="button" class="btn primary big" id="to3">Tiếp tục${ic('arrow-right')}</button>
    </section>
    <section data-step="3" hidden>
      <div class="choice">
        <button type="button" data-mode="self"><span class="bx">${ic('wrench')}</span><span><b>Tôi tự cải thiện ngay</b><small>Chụp ảnh sau khi cải thiện xong</small></span><span class="rd"></span></button>
        <button type="button" data-mode="assign"><span class="bx">${ic('user-plus')}</span><span><b>Giao người khác cải thiện</b><small>Gắn tên người hoặc bộ phận phụ trách</small></span><span class="rd"></span></button>
      </div>
      <div id="selfbox" hidden>
        <label class="l">Ảnh sau cải thiện <em>*</em></label><div class="photos-row" id="afterRow" style="margin:6px 0 12px"></div>
        <label class="btn big" style="margin-top:0"><input type="file" accept="image/*" capture="environment" hidden id="cam3">${ic('camera')}Chụp ảnh sau cải thiện</label>
        <label class="l" for="n5">Đã cải thiện như thế nào?</label><textarea id="n5" name="handle_note" rows="2" placeholder="VD: Đã mở khóa cửa, báo bảo vệ"></textarea>
      </div>
      <div id="assignbox" hidden>
        <label class="l" for="n6">Yêu cầu cải thiện</label><textarea id="n6" name="improve_note" rows="2" placeholder="VD: Thay ống nước, sửa khóa cửa"></textarea>
        <label class="l" for="n7" style="margin-top:6px">Hạn hoàn thành</label><input id="n7" type="date" name="due_date" min="${today()}">
        <label class="l">Giao cho</label><div id="tg"></div>
        <p class="muted small" style="margin-top:8px">Không chọn ai thì cả bộ phận phụ trách sẽ nhận việc.</p>
      </div>
      <button class="btn primary big" id="send" hidden>Gửi</button>
    </section>
  </form>`;

  const f = $('#nf');
  locationSelects(f);
  const tg = userTagger($('#tg'), USERS.filter(u => u.id !== ME.user.id));
  const drawBefore = () => thumbRow($('#beforeRow'), before, () => { if (!before.length) show(1); });
  const drawAfter = () => thumbRow($('#afterRow'), after);
  const addFrom = (inp, list, draw, then) => inp.onchange = async () => {
    for (const x of inp.files) if (list.length < 10) list.push(await compress(x));
    inp.value = ''; draw(); then && then();
  };
  const show = n => {
    step = n;
    $$('section[data-step]', f).forEach(s => s.hidden = +s.dataset.step !== n);
    $$('.steps button').forEach(s => { const k = +s.dataset.s; s.className = k < n ? 'done' : k === n ? 'on' : ''; $('b', s).innerHTML = k < n ? ic('check') : k; });
    window.scrollTo(0, 0);
  };
  $$('.steps button').forEach(s => s.onclick = () => { if (+s.dataset.s < step) show(+s.dataset.s); });
  addFrom($('#cam1'), before, drawBefore, () => before.length && show(2));
  addFrom($('#lib1'), before, drawBefore, () => before.length && show(2));
  addFrom($('#cam2'), before, drawBefore);
  addFrom($('#cam3'), after, drawAfter);
  drawBefore();

  $('#to3').onclick = () => {
    if (!before.length) { toast('Hãy chụp ảnh bất thường trước', true); return show(1); }
    if (!f.title.value.trim()) { toast('Hãy ghi bất thường là gì', true); return f.title.focus(); }
    if (!f.zone_id.value) { toast('Hãy chọn vị trí (khu)', true); return f.zone_id.focus(); }
    show(3);
  };
  $$('[data-mode]', f).forEach(b => b.onclick = () => {
    mode = b.dataset.mode;
    $$('[data-mode]', f).forEach(x => x.classList.toggle('on', x === b));
    $('#selfbox').hidden = mode !== 'self'; $('#assignbox').hidden = mode !== 'assign';
    const send = $('#send'); send.hidden = false;
    send.innerHTML = mode === 'self' ? ic('circle-check') + 'Gửi: đã cải thiện xong' : ic('send') + 'Gửi yêu cầu cải thiện';
  });
  f.onsubmit = async e => {
    e.preventDefault();
    if (step !== 3 || !mode) return;
    if (mode === 'self' && !after.length) return toast('Hãy chụp ảnh sau khi cải thiện', true);
    const btn = $('#send'); btn.disabled = true; const label = btn.innerHTML; btn.textContent = 'Đang gửi ảnh...';
    const d = Object.fromEntries(new FormData(f));
    const data = {
      title: d.title, description: d.description, category_id: d.category_id, zone_id: d.zone_id, building_id: d.building_id, floor_id: d.floor_id,
      location_note: d.location_note, department_id: d.department_id, severity: d.severity,
      self_handled: mode === 'self', handle_note: d.handle_note, improve_note: d.improve_note, due_date: d.due_date,
      assignees: mode === 'assign' ? tg.get() : [],
    };
    try { const id = await DB.createIncident(data, before, mode === 'self' ? after : []); toast('Đã gửi #' + String(id).padStart(4, '0')); go('i/' + id); }
    catch (err) { toast(err.message, true); btn.disabled = false; btn.innerHTML = label; }
  };
  show(step);
}

// ===== Chi tiết + cải thiện =====
async function detailView(id) {
  setTitle('Bất thường #' + String(id).padStart(4, '0'));
  const here = location.hash;
  const i = await DB.incident(id);
  if (here !== location.hash) return;
  refreshBadge();
  $('#view').innerHTML = `<div class="pad">
    <h2>${esc(i.title)}</h2>
    ${flowBar(i)}
    ${beforeAfter(i)}
    ${i.description ? `<p class="desc">${esc(i.description)}</p>` : ''}
    <div id="act"></div>
    ${infoBox(i)}
    <h3 class="sect">Quá trình</h3>${timeline(i)}</div>`;
  $('#act').appendChild(actionForm(i, USERS, () => detailView(id)));
}

async function notiView() {
  setTitle('Thông báo');
  const rows = await DB.notifications();
  if (location.hash !== '#noti') return;
  $('#view').innerHTML = rows.length ? `<div class="row" style="padding:8px 8px 0;justify-content:flex-end"><button class="btn small ghost" id="ra">${ic('check', 's')}Đánh dấu đã đọc hết</button></div>
    <div class="list">${rows.map(n => `<a class="noti ${n.read ? '' : 'unread'}" href="#i/${n.incident_id}"><span class="bx">${ic('bell')}</span><span>${esc(n.message)}<small>${timeAgo(n.created_at)}</small></span></a>`).join('')}</div>` : blank('bell', 'Chưa có thông báo.');
  if (rows.length) $('#ra').onclick = async () => { await DB.readAll(); notiView(); refreshBadge(); };
}

function meView() {
  setTitle('Tài khoản');
  const isIOS = /iphone|ipad/i.test(navigator.userAgent), u = ME.user;
  $('#view').innerHTML = `<div class="pad">
    <div class="me">${avatar(u.full_name)}<div><h2>${esc(u.full_name)}</h2><span class="muted">${u.role === 'admin' ? 'Quản lý' : 'Nhân viên'}</span></div></div>
    <dl class="info"><div><dt>Mã nhân viên</dt><dd>${esc(u.employee_code || 'Chưa có')}</dd></div><div><dt>Tên đăng nhập</dt><dd>${esc(u.username)}</dd></div><div><dt>Bộ phận</dt><dd>${esc(nameOf('departments', u.department_id) || 'Chưa có')}</dd></div></dl>
    ${u.role === 'admin' && !ME.impersonating ? `<a class="btn big" href="admin.html" style="margin-bottom:14px">${ic('monitor')}Mở giao diện quản lý</a>` : ''}
    <div class="note">${ic('smartphone')}<div><b>Cài app ra màn hình chính</b><br>
      ${isIOS ? 'Mở bằng Safari, bấm nút Chia sẻ (ô vuông có mũi tên), chọn "Thêm vào MH chính".' : 'Mở bằng Chrome, bấm ⋮, chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".'}
      <button class="btn small" id="inst" style="margin-top:8px" hidden>Cài đặt ngay</button></div></div>
    <form id="pf" class="form"><h3 class="sect">Đổi mật khẩu</h3>
      <label class="l" for="p1">Mật khẩu cũ</label><input id="p1" type="password" name="old_password" autocomplete="current-password" required>
      <label class="l" for="p2">Mật khẩu mới (từ 6 ký tự)</label><input id="p2" type="password" name="new_password" autocomplete="new-password" required>
      <button class="btn big">Đổi mật khẩu</button></form>
    <button class="btn danger big" style="margin-top:28px" onclick="logout()">${ic('log-out')}${ME.impersonating ? 'Quay lại quản lý' : 'Đăng xuất'}</button></div>`;
  if (window._installEvt) { $('#inst').hidden = false; $('#inst').onclick = () => window._installEvt.prompt(); }
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    try { await DB.changePassword(e.target.old_password.value, e.target.new_password.value); toast('Đã đổi mật khẩu'); e.target.reset(); }
    catch (err) { toast(err.message, true); }
  };
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window._installEvt = e; });
start();
