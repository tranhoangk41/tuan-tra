// ====================================================================
//  Giao diện QUẢN LÝ trên máy tính
// ====================================================================
let USERS = [];
async function start() {
  try { await loadMe(); } catch { return; }
  if (ME.user.role !== 'admin' || ME.impersonating) return location.href = 'index.html';
  await Promise.all([loadLoc(), loadUsers()]);
  const item = ([p, icon, text]) => `<a data-p="${p}" title="${text}">${ic(icon)}<span>${text}</span>${p === 'noti' ? '<i id="badge"></i>' : ''}</a>`;
  $('#app').innerHTML = `<aside>
      <div class="brand"><img src="icon.svg" alt=""> <span>${esc(TT_CONFIG.orgName)}</span></div>
      <h6>Giám sát</h6>${[['dash', 'layout-dashboard', 'Tổng quan'], ['inc', 'triangle-alert', 'Bất thường'], ['noti', 'bell', 'Thông báo']].map(item).join('')}
      <h6>Báo cáo</h6>${[['report', 'chart-column', 'Tổng kết và so sánh'], ['archive', 'archive', 'Báo cáo tháng, dọn ảnh']].map(item).join('')}
      <h6>Thiết lập</h6>${[['users', 'users', 'Nhân viên và quyền'], ['loc', 'building-2', 'Vị trí, bộ phận, loại'], ['access', 'qr-code', 'Link cho điện thoại']].map(item).join('')}
      <div class="grow"></div>
      <a href="index.html#mobile" title="Giao diện điện thoại">${ic('smartphone')}<span>Giao diện điện thoại</span></a>
      <div class="who">${avatar(ME.user.full_name)}<div>${esc(ME.user.full_name)}<small>Quản lý</small></div><button onclick="logout()" title="Đăng xuất" aria-label="Đăng xuất">${ic('log-out')}</button></div>
    </aside><section id="page"></section><div id="drawer" hidden></div>`;
  $$('aside a[data-p]').forEach(a => a.onclick = () => location.hash = a.dataset.p);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#drawer').hidden && !$('.modal, .lightbox')) $('#drawer').click(); });
  window.onhashchange = route; route();
  setInterval(badge, 30000); badge();
}
async function badge() { try { $('#badge').textContent = (await DB.unread()) || ''; } catch {} }
async function loadUsers() { USERS = await DB.users(); }
function route() {
  const [p, id] = (location.hash.slice(1) || 'dash').split('/');
  $$('aside a[data-p]').forEach(a => a.classList.toggle('on', a.dataset.p === p));
  $('#drawer').hidden = true;
  Promise.resolve(({ dash, inc, report, archive, users, loc, noti, access }[p] || dash)(id)).catch(err => toast(err.message, true));
}
// Đầu trang: tên trang + mô tả ngắn + các nút bên phải
const head = (title, sub = '', right = '') => `<div class="phead0 noprint"><div class="grow"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${right}</div>`;
const panel = (title, body, right = '', flush = false) => `<div class="panel"><div class="hd"><h3>${title}</h3>${right}</div>${flush ? body : `<div class="bd">${body}</div>`}</div>`;
const dueCell = i => i.due_date ? `<span class="num ${isOverdue(i) ? 'late' : ''}">${fmtDate(i.due_date)}</span>${isOverdue(i) ? '<small class="late">Quá hạn</small>' : ''}` : '<span class="muted">–</span>';
// Chú thích khi rê chuột vào biểu đồ: phần tử nào có data-tip thì hiện
document.addEventListener('mousemove', e => {
  const el = e.target.closest?.('[data-tip]'); let t = $('.tip');
  if (!el) return t && t.remove();
  if (!t) { t = document.createElement('div'); t.className = 'tip'; document.body.appendChild(t); }
  t.textContent = el.dataset.tip;
  t.style.left = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8) + 'px';
});
// Lấy hết dữ liệu (Supabase trả tối đa 1000 dòng mỗi lần)
async function fetchAll(build) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const rows = await q(build().range(i, i + 999));
    out.push(...rows); if (rows.length < 1000) return out;
  }
}

// ================= Tổng quan =================
let INC_STATUS = ''; // trạng thái đang lọc ở trang Bất thường
async function dash() {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - 13);
  const since = col => fetchAll(() => sb.from('incidents').select(col).gte(col, d0.toISOString()).order('id'));
  const [c, a, b, found, fixed] = await Promise.all([DB.counts(), DB.incidents({ status: 'new' }), DB.incidents({ status: 'in_progress' }), since('created_at'), since('resolved_at')]);
  if ((location.hash.slice(1) || 'dash') !== 'dash') return;
  const open = [...a, ...b].sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999') || y.id - x.id);
  const kpi = (k, label, sub, color) => `<button data-k="${k}" style="--k:var(--${color})" class="${k === 'overdue' && c.overdue ? 'hot' : ''}"><span>${label}</span><b>${c[k]}</b><small>${sub}</small></button>`;
  // Gom việc tồn theo khu / loại
  const group = key => { const m = new Map(); open.forEach(i => { const n = i[key] || 'Chưa rõ', o = m.get(n) || { n, late: 0, prog: 0, wait: 0 }; o[isOverdue(i) ? 'late' : i.status === 'new' ? 'wait' : 'prog']++; o.t = o.late + o.prog + o.wait; m.set(n, o); }); return [...m.values()].sort((x, y) => y.t - x.t).slice(0, 8); };
  const bars = rows => { const max = Math.max(1, ...rows.map(x => x.t)); return rows.map(x => `<div class="zrow" data-tip="${esc(x.n)}&#10;Quá hạn: ${x.late}&#10;Còn trong hạn: ${x.t - x.late}"><span>${esc(x.n)}</span><div class="zb">${x.late ? `<i class="over" style="width:${x.late / max * 100}%"></i>` : ''}${x.t - x.late ? `<i class="cur" style="width:${(x.t - x.late) / max * 100}%"></i>` : ''}</div><b>${x.t}</b></div>`).join('') || '<p class="muted">Không có việc tồn.</p>'; };
  const lg = '<div class="legend"><span><i class="over"></i>Quá hạn</span><span><i class="cur"></i>Còn trong hạn</span></div>';
  const days = Array.from({ length: 14 }, (_, k) => { const d = new Date(d0); d.setDate(d.getDate() + k); const key = d.toLocaleDateString('sv-SE');
    const n = (rows, col) => rows.filter(x => new Date(x[col]).toLocaleDateString('sv-SE') === key).length; return { l: `${d.getDate()}/${d.getMonth() + 1}`, f: n(found, 'created_at'), x: n(fixed, 'resolved_at') }; });
  const max = Math.max(1, ...days.flatMap(d => [d.f, d.x]));
  $('#page').innerHTML = `${head('Tổng quan', `Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, ${fmtDate(new Date())}`, `<button class="btn" id="rl">${ic('rotate-ccw')}Làm mới</button><a class="btn primary" href="#inc">Xem tất cả bất thường</a>`)}
    <div class="kpis">${kpi('overdue', 'Quá hạn', c.overdue ? 'Cần xử lý trước' : 'Không có việc trễ hạn', 'new')}${kpi('new', STATUS.new, 'Chưa ai bắt đầu', 'new')}${kpi('in_progress', STATUS.in_progress, 'Đã có người nhận', 'prog')}${kpi('resolved', STATUS.resolved, 'Chờ kiểm tra để đóng', 'done')}${kpi('closed', STATUS.closed, 'Hoàn tất', 'closed')}</div>
    <div class="dashg"><div class="stack">
      ${panel(`Việc đang tồn (${c.new + c.in_progress})`, `<div class="tw"><table class="tbl"><thead><tr><th>Mã</th><th>Nội dung</th><th>Người cải thiện</th><th>Hạn</th><th>Trạng thái</th></tr></thead><tbody id="ot">
        ${open.slice(0, 12).map(i => `<tr data-id="${i.id}"><td>${code(i.id)}</td><td><b>${esc(i.title)}</b><small>${esc(locText(i))}</small></td><td>${esc(i.assignee_names) || '<span class="muted">Chưa giao</span>'}</td><td>${dueCell(i)}</td><td>${statusBadge(i.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="none">Không có việc tồn</td></tr>'}
        </tbody></table></div>`, '<span class="muted small">Gần hạn nhất ở trên</span>', true)}</div>
      <div class="stack">
      ${panel('14 ngày gần nhất', `<div class="legend" style="margin-bottom:8px"><span><i class="found"></i>Phát hiện (${found.length})</span><span><i class="cur"></i>Đã cải thiện (${fixed.length})</span></div>
        <div class="trend" style="height:150px;gap:2px">${days.map((d, k) => `<div class="tc" data-tip="Ngày ${d.l}&#10;Phát hiện: ${d.f}&#10;Đã cải thiện: ${d.x}"><div class="bars" style="height:100%"><i class="found" style="height:${d.f / max * 100}%;max-width:10px"></i><i class="cur" style="height:${d.x / max * 100}%;max-width:10px"></i></div>${k % 3 === 1 ? `<small>${d.l}</small>` : ''}</div>`).join('')}</div>`)}
      ${panel('Việc tồn theo khu', bars(group('zone_name')), lg)}
      ${panel('Việc tồn theo loại', bars(group('category_name')), lg)}</div></div>`;
  $('#rl').onclick = () => dash().catch(e => toast(e.message, true));
  $$('[data-k]').forEach(b => b.onclick = () => { INC_STATUS = b.dataset.k; location.hash = 'inc'; });
  $('#ot').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) openIncident(tr.dataset.id, dash, 'dash'); };
}

// ================= Danh sách bất thường =================
async function inc(openId) {
  const names = { '': 'Tất cả', ...STATUS, overdue: 'Quá hạn' };
  $('#page').innerHTML = `${head('Bất thường', 'Bấm vào một dòng để xem ảnh, giao việc và duyệt đóng')}
    <div class="panel"><div class="stabs">${Object.entries(names).map(([k, t]) => `<button type="button" data-s="${k}">${t}<b data-n="${k}">–</b></button>`).join('')}</div>
    <form id="ff" class="filterbar">
      <div class="search">${ic('search')}<input name="q" placeholder="Tìm nội dung, vị trí" aria-label="Tìm"></div>
      <select name="category_id" aria-label="Loại">${options(LOC.categories, null, 'Mọi loại')}</select>
      <select name="zone_id" aria-label="Khu">${options(LOC.zones, null, 'Mọi khu')}</select>
      <select name="department_id" aria-label="Bộ phận">${options(LOC.departments, null, 'Mọi bộ phận')}</select>
      <label class="d">Từ<input type="date" name="from"></label><label class="d">Đến<input type="date" name="to"></label></form>
    <div class="tw"><table class="tbl wide"><thead><tr><th>Mã</th><th>Ảnh</th><th>Nội dung</th><th>Vị trí</th><th>Mức độ</th><th>Trạng thái</th><th>Người phát hiện</th><th>Người cải thiện</th><th>Hạn</th></tr></thead><tbody id="tb"></tbody></table></div></div>`;
  const f = $('#ff');
  let timer, runNo = 0;
  const load = async () => {
    const run = ++runNo;
    $$('.stabs button').forEach(b => b.classList.toggle('on', b.dataset.s === INC_STATUS));
    DB.counts().then(c => $$('[data-n]').forEach(b => b.textContent = c[b.dataset.n])).catch(() => {});
    const rows = await DB.incidents({ ...Object.fromEntries(new FormData(f)), status: INC_STATUS });
    if (run !== runNo || !$('#tb')) return;
    $('#tb').innerHTML = rows.map(i => `<tr data-id="${i.id}"><td>${code(i.id)}</td><td>${i.thumb && imgUrl(i.thumb) ? `<img src="${esc(imgUrl(i.thumb))}" class="mini" alt="">` : `<span class="mini">${ic('image')}</span>`}</td>
      <td><b>${esc(i.title)}</b><small>${esc(i.category_name || 'Chưa phân loại')}</small></td><td>${esc(locText(i))}<small>${esc(i.department_name || '')}</small></td><td>${sevBadge(i.severity)}</td>
      <td>${statusBadge(i.status)}</td><td>${esc(i.reporter_name)}<small class="num">${fmtTime(i.created_at)}</small></td><td>${esc(i.assignee_names || (i.self_handled ? i.reporter_name : '')) || '<span class="muted">Chưa giao</span>'}</td>
      <td>${dueCell(i)}</td></tr>`).join('') || '<tr><td colspan="9" class="none">Không có bất thường nào khớp bộ lọc</td></tr>';
  };
  const safe = () => load().catch(e => toast(e.message, true));
  $$('.stabs button').forEach(b => b.onclick = () => { INC_STATUS = b.dataset.s; safe(); });
  f.oninput = () => { clearTimeout(timer); timer = setTimeout(safe, 300); };
  f.onsubmit = e => e.preventDefault();
  $('#tb').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) openIncident(tr.dataset.id, load); };
  await load();
  if (openId) openIncident(openId, load);
}
async function openIncident(id, reload, back = 'inc') {
  const i = await DB.incident(id); badge();
  const d = $('#drawer'); d.hidden = false;
  d.innerHTML = `<div class="dr"><div class="hd"><h2>${code(i.id)}${esc(i.title)}</h2><button class="btn icon" id="x" aria-label="Đóng">${ic('x')}</button></div>
    <div class="bd">${flowBar(i)}${beforeAfter(i)}
    ${i.description ? `<p class="desc">${esc(i.description)}</p>` : ''}${infoBox(i)}
    <div id="act"></div><h3 class="sect">Quá trình</h3>${timeline(i)}
    <button type="button" class="btn ghost danger small" id="del">${ic('trash-2', 's')}Xóa hẳn bất thường này</button></div></div>`;
  const close = () => { d.hidden = true; history.replaceState(null, '', '#' + back); };
  $('#x').onclick = close; d.onclick = e => e.target === d && close();
  $('#act').appendChild(actionForm(i, USERS, () => { openIncident(id, reload, back); reload(); }));
  $('#del').onclick = async () => {
    if (!await ask({ title: 'Xóa hẳn bất thường này?', text: 'Cả dữ liệu và ảnh sẽ bị xóa, không lấy lại được.', ok: 'Xóa hẳn', danger: true })) return;
    try {
      const paths = (i.photos || []).map(p => p.path);
      if (paths.length) await q(sb.storage.from(BUCKET).remove(paths));
      await q(sb.from('incidents').delete().eq('id', id)); close(); reload(); toast('Đã xóa');
    } catch (e) { toast(e.message, true); }
  };
}

// ================= TỔNG KẾT & SO SÁNH =================
const RPT = { type: 'month', value: new Date().toISOString().slice(0, 7), cmp: 'prev' };
function periodRange(type, value, shiftYears = 0, shiftPeriods = 0) {
  let y, m0, len;
  if (type === 'month') { [y, m0] = value.split('-').map(Number); m0 -= 1; len = 1; }
  else if (type === 'quarter') { const [yy, qq] = value.split('-Q').map(Number); y = yy; m0 = (qq - 1) * 3; len = 3; }
  else { y = +value; m0 = 0; len = 12; }
  y += shiftYears; m0 += shiftPeriods * len;
  const start = new Date(y, m0, 1), end = new Date(y, m0 + len, 1);
  const label = type === 'month' ? `Tháng ${start.getMonth() + 1}/${start.getFullYear()}`
    : type === 'quarter' ? `Quý ${Math.floor(start.getMonth() / 3) + 1}/${start.getFullYear()}` : `Năm ${start.getFullYear()}`;
  return { start, end, label };
}
function summarize(rows) {
  const done = rows.filter(i => i.status === 'resolved' || i.status === 'closed');
  const withDue = done.filter(i => i.due_date && i.resolved_at);
  const onTime = withDue.filter(i => new Date(i.resolved_at).toLocaleDateString('sv-SE') <= i.due_date);
  const hrs = done.filter(i => i.resolved_at && !i.self_handled).map(i => (new Date(i.resolved_at) - new Date(i.created_at)) / 36e5);
  return {
    total: rows.length, done: done.length, self: rows.filter(i => i.self_handled).length,
    open: rows.filter(i => i.status === 'new' || i.status === 'in_progress').length,
    overdue: rows.filter(isOverdue).length, urgent: rows.filter(i => i.severity === 'urgent' || i.severity === 'high').length,
    doneRate: rows.length ? done.length / rows.length : null,
    onTimeRate: withDue.length ? onTime.length / withDue.length : null,
    avgHours: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null,
  };
}
function groupCompare(cur, prev, key, list) {
  const name = id => id == null ? '(Chưa rõ)' : (list.find(x => x.id == id)?.name || '(Đã xóa)');
  const m = new Map();
  for (const [rows, k] of [[cur, 'cur'], [prev, 'prev']]) for (const i of rows) {
    const n = name(i[key]); const o = m.get(n) || { name: n, cur: 0, prev: 0 }; o[k]++; m.set(n, o);
  }
  return [...m.values()].sort((a, b) => b.cur - a.cur || b.prev - a.prev);
}
const pct = x => x == null ? '–' : Math.round(x * 100) + '%';
const hoursTxt = h => h == null ? '–' : h < 24 ? h.toFixed(1) + ' giờ' : (h / 24).toFixed(1) + ' ngày';
function delta(cur, prev, lowerIsBetter = true) {
  if (cur == null || prev == null) return '';
  const d = cur - prev; if (Math.abs(d) < 1e-9) return '<span class="dl eq">= không đổi</span>';
  const good = lowerIsBetter ? d < 0 : d > 0;
  const p = prev ? ` (${d > 0 ? '+' : ''}${Math.round(d / prev * 100)}%)` : '';
  return `<span class="dl ${good ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${d > 0 ? '+' : ''}${Number.isInteger(d) ? d : d.toFixed(1)}${p}</span>`;
}
const INC_FIELDS = 'id,title,status,severity,self_handled,created_at,resolved_at,due_date,category_id,zone_id,building_id,floor_id,department_id,location_note';
async function reportData(type, value, cmp) {
  const cur = periodRange(type, value);
  const prev = cmp === 'year' ? periodRange(type, value, -1) : periodRange(type, value, 0, -1);
  const get = r => fetchAll(() => sb.from('incidents').select(INC_FIELDS).gte('created_at', r.start.toISOString()).lt('created_at', r.end.toISOString()).order('id'));
  const trendStart = new Date(cur.end.getFullYear(), cur.end.getMonth() - 12, 1);
  const [a, b, t] = await Promise.all([get(cur), get(prev),
    fetchAll(() => sb.from('incidents').select('created_at').gte('created_at', trendStart.toISOString()).lt('created_at', cur.end.toISOString()).order('id'))]);
  const trend = [];
  for (let k = 0; k < 12; k++) {
    const s = new Date(trendStart.getFullYear(), trendStart.getMonth() + k, 1), e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
    trend.push({ name: `${s.getMonth() + 1}/${String(s.getFullYear()).slice(2)}`, n: t.filter(x => new Date(x.created_at) >= s && new Date(x.created_at) < e).length });
  }
  // Bất thường lặp lại: cùng loại + cùng vị trí, xuất hiện từ 2 lần
  const rep = new Map();
  for (const i of a) {
    const k = [i.category_id, i.zone_id, i.building_id, i.floor_id].join('|');
    const o = rep.get(k) || { n: 0, sample: i, titles: new Set() }; o.n++; o.titles.add(i.title); rep.set(k, o);
  }
  const repeats = [...rep.values()].filter(x => x.n >= 2).sort((x, y) => y.n - x.n).slice(0, 10).map(x => ({
    n: x.n, category: nameOf('categories', x.sample.category_id) || '(Chưa rõ loại)',
    where: [nameOf('zones', x.sample.zone_id), nameOf('buildings', x.sample.building_id), nameOf('floors', x.sample.floor_id)].filter(Boolean).join(' › ') || 'Chưa rõ',
    titles: [...x.titles].slice(0, 3).join('; '),
  }));
  return {
    cur, prev, A: summarize(a), B: summarize(b), trend, repeats,
    byCat: groupCompare(a, b, 'category_id', LOC.categories), byZone: groupCompare(a, b, 'zone_id', LOC.zones),
    byDept: groupCompare(a, b, 'department_id', LOC.departments),
    bySev: groupCompare(a.map(i => ({ s: i.severity })), b.map(i => ({ s: i.severity })), 's', Object.entries(SEVERITY).map(([id, name]) => ({ id, name }))),
  };
}
function remarks(R) {
  const out = [];
  const { A, B } = R;
  if (B.total) out.push(`Tổng số bất thường ${A.total > B.total ? 'tăng' : A.total < B.total ? 'giảm' : 'không đổi'} ${A.total !== B.total ? Math.abs(A.total - B.total) + ' vụ (' + Math.round(Math.abs(A.total - B.total) / B.total * 100) + '%)' : ''} so với ${R.prev.label.toLowerCase()}.`);
  else out.push(`${R.prev.label} chưa có dữ liệu để so sánh.`);
  const up = R.byCat.map(x => ({ ...x, d: x.cur - x.prev })).sort((x, y) => y.d - x.d);
  if (up[0]?.d > 0) out.push(`Loại tăng nhiều nhất: <b>${esc(up[0].name)}</b> (+${up[0].d}).`);
  const dn = up[up.length - 1]; if (dn?.d < 0) out.push(`Loại giảm nhiều nhất: <b>${esc(dn.name)}</b> (${dn.d}).`);
  if (R.byZone[0]?.cur) out.push(`Khu có nhiều bất thường nhất: <b>${esc(R.byZone[0].name)}</b> (${R.byZone[0].cur} vụ).`);
  if (A.doneRate != null) out.push(`Tỉ lệ đã cải thiện: <b>${pct(A.doneRate)}</b>${A.onTimeRate != null ? `, đúng hạn: <b>${pct(A.onTimeRate)}</b>` : ''}.`);
  if (A.open) out.push(`Còn <b>${A.open}</b> bất thường chưa cải thiện xong${A.overdue ? `, trong đó <b>${A.overdue}</b> đã quá hạn` : ''}.`);
  if (R.repeats.length) out.push(`Có <b>${R.repeats.length}</b> điểm bất thường lặp lại cần xử lý tận gốc.`);
  return out;
}
// Biểu đồ cột đôi: kỳ này (đậm) – kỳ trước (nhạt), cùng một màu
function pairBars(rows) {
  const max = Math.max(1, ...rows.map(r => Math.max(r.cur, r.prev)));
  return rows.map(r => `<div class="pbar" data-tip="${esc(r.name)}&#10;Kỳ này: ${r.cur}&#10;Kỳ trước: ${r.prev}">
      <span class="pn">${esc(r.name)}</span>
      <div class="pt"><i class="cur" style="width:${r.cur / max * 100}%"></i><i class="prev" style="width:${r.prev / max * 100}%"></i></div>
      <b>${r.cur}</b><span class="pv">${r.prev}</span><span>${delta(r.cur, r.prev)}</span></div>`).join('') || '<p class="muted">Chưa có dữ liệu</p>';
}
function trendBars(t) {
  const max = Math.max(1, ...t.map(x => x.n));
  return `<div class="trend">${t.map((x, k) => `<div class="tc" data-tip="Tháng ${x.name}: ${x.n} bất thường"><span class="tv">${k === t.length - 1 || (x.n && x.n === max) ? x.n : ''}</span><div class="bars"><i class="cur" style="height:${x.n / max * 100}%"></i></div><small>${x.name}</small></div>`).join('')}</div>`;
}
async function report() {
  const y = new Date().getFullYear();
  const qNow = `${y}-Q${Math.floor(new Date().getMonth() / 3) + 1}`;
  $('#page').innerHTML = `${head('Tổng kết và so sánh', '', `<button class="btn" id="xls">${ic('download')}Xuất Excel</button><button class="btn primary" onclick="print()">${ic('printer')}In / Lưu PDF</button>`)}
    <div class="panel noprint"><form id="rf" class="filterbar" style="border:0">
      <select name="type" aria-label="Loại kỳ"><option value="month">Theo tháng</option><option value="quarter">Theo quý</option><option value="year">Theo năm</option></select>
      <span id="pv"></span>
      <select name="cmp" aria-label="So sánh với"><option value="prev">So với kỳ liền trước</option><option value="year">So với cùng kỳ năm trước</option></select></form></div>
    <div id="rp" class="muted">Đang tính...</div>`;
  const f = $('#rf');
  f.type.value = RPT.type; f.cmp.value = RPT.cmp;
  const picker = () => {
    const t = f.type.value;
    if (t === 'month') $('#pv').innerHTML = `<input type="month" name="value" value="${RPT.type === 'month' ? RPT.value : new Date().toISOString().slice(0, 7)}">`;
    if (t === 'quarter') $('#pv').innerHTML = `<select name="value">${[y, y - 1, y - 2].flatMap(yy => [4, 3, 2, 1].map(qq => `<option ${RPT.value === `${yy}-Q${qq}` || (RPT.type !== 'quarter' && `${yy}-Q${qq}` === qNow) ? 'selected' : ''}>${yy}-Q${qq}</option>`)).join('')}</select>`;
    if (t === 'year') $('#pv').innerHTML = `<select name="value">${[y, y - 1, y - 2, y - 3].map(yy => `<option ${RPT.value == yy ? 'selected' : ''}>${yy}</option>`).join('')}</select>`;
  };
  let R;
  const run = async () => {
    Object.assign(RPT, { type: f.type.value, value: f.value.value, cmp: f.cmp.value });
    $('#rp').innerHTML = '<p class="muted">Đang tính...</p>';
    R = await reportData(RPT.type, RPT.value, RPT.cmp);
    const { A, B } = R;
    const kpi = (label, a, b, fmt = x => x, lower = true) => `<div class="kc"><small>${label}</small><b>${fmt(a)}</b><div><span>${R.prev.label}: ${fmt(b)}</span>${fmt === pct ? '' : typeof a === 'number' ? delta(a, b, lower) : ''}</div></div>`;
    const table = (title, rows) => panel(title, `<div class="legend"><span><i class="cur"></i>${R.cur.label}</span><span><i class="prev"></i>${R.prev.label}</span></div>
      <div class="phead"><span></span><span></span><b>Kỳ này</b><span>Kỳ trước</span><span>Chênh lệch</span></div>${pairBars(rows)}`);
    $('#rp').className = '';
    $('#rp').innerHTML = `<div class="rhead"><h2>Báo cáo tổng kết bất thường: ${esc(R.cur.label.toLowerCase())}</h2>
        <p class="muted">${esc(TT_CONFIG.orgName)} · So sánh với ${esc(R.prev.label)} · Lập ngày ${fmtDate(new Date())}</p></div>
      <div class="kgrid">
        ${kpi('Tổng số bất thường', A.total, B.total)}
        ${kpi('Đã cải thiện', A.done, B.done, x => x, false)}
        ${kpi('Tỉ lệ cải thiện', A.doneRate, B.doneRate, pct, false)}
        ${kpi('Tự cải thiện tại chỗ', A.self, B.self, x => x, false)}
        ${kpi('Còn tồn', A.open, B.open)}
        ${kpi('Mức Cao + Khẩn cấp', A.urgent, B.urgent)}
        ${kpi('Đúng hạn', A.onTimeRate, B.onTimeRate, pct, false)}
        ${kpi('Thời gian cải thiện TB', A.avgHours, B.avgHours, hoursTxt)}
      </div>
      ${panel('Nhận xét', `<ul class="rm">${remarks(R).map(x => `<li>${x}</li>`).join('')}</ul>`)}
      <div class="cols">${table('Theo loại bất thường', R.byCat)}${table('Theo khu', R.byZone)}${table('Theo bộ phận phụ trách', R.byDept)}${table('Theo mức độ', R.bySev)}</div>
      <div class="cols">
        ${panel('Số bất thường 12 tháng gần nhất', trendBars(R.trend))}
        ${panel('Điểm lặp lại (cùng loại, cùng vị trí)', `<div class="tw"><table class="tbl"><thead><tr><th>Số lần</th><th>Loại và vị trí</th><th>Nội dung</th></tr></thead><tbody>
          ${R.repeats.map(r => `<tr><td><b>${r.n}</b></td><td>${esc(r.category)}<small>${esc(r.where)}</small></td><td>${esc(r.titles)}</td></tr>`).join('') || '<tr><td colspan="3" class="none">Không có điểm lặp lại</td></tr>'}
          </tbody></table></div>`, '', true)}</div>`;
  };
  f.type.onchange = () => { picker(); run().catch(e => toast(e.message, true)); };
  f.onchange = e => { if (e.target.name !== 'type') run().catch(e => toast(e.message, true)); };
  $('#xls').onclick = () => R && exportSummary(R);
  picker(); await run();
}
function summarySheets(R) {
  const { A, B } = R;
  const rows = [['BÁO CÁO TỔNG KẾT BẤT THƯỜNG', R.cur.label], ['Đơn vị', TT_CONFIG.orgName], ['So sánh với', R.prev.label], [],
    ['Chỉ tiêu', R.cur.label, R.prev.label, 'Chênh lệch'],
    ...[['Tổng số bất thường', 'total'], ['Đã cải thiện', 'done'], ['Tự cải thiện tại chỗ', 'self'], ['Còn tồn', 'open'], ['Quá hạn', 'overdue'], ['Mức Cao + Khẩn cấp', 'urgent']]
      .map(([l, k]) => [l, A[k], B[k], A[k] - B[k]]),
    ['Tỉ lệ cải thiện', pct(A.doneRate), pct(B.doneRate)], ['Tỉ lệ đúng hạn', pct(A.onTimeRate), pct(B.onTimeRate)],
    ['Thời gian cải thiện trung bình', hoursTxt(A.avgHours), hoursTxt(B.avgHours)], [], ['Nhận xét'], ...remarks(R).map(x => [x.replace(/<[^>]+>/g, '')])];
  const grp = (rs, title) => [[title, R.cur.label, R.prev.label, 'Chênh lệch'], ...rs.map(r => [r.name, r.cur, r.prev, r.cur - r.prev])];
  return [['Tổng kết', rows], ['Theo loại', grp(R.byCat, 'Loại')], ['Theo khu', grp(R.byZone, 'Khu')], ['Theo bộ phận', grp(R.byDept, 'Bộ phận')],
    ['Theo mức độ', grp(R.bySev, 'Mức độ')], ['12 tháng', [['Tháng', 'Số bất thường'], ...R.trend.map(t => [t.name, t.n])]],
    ['Lặp lại', [['Số lần', 'Loại', 'Vị trí', 'Nội dung'], ...R.repeats.map(r => [r.n, r.category, r.where, r.titles])]]];
}
function exportSummary(R) {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of summarySheets(R)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  XLSX.writeFile(wb, `tong-ket-${R.cur.label.replace(/[ /]/g, '-')}.xlsx`);
}

// ================= BÁO CÁO THÁNG & DỌN ẢNH =================
const EXPORTED = new Set();
async function archive() {
  const last = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const lastVal = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`;
  const usage = await q(sb.rpc('storage_usage'));
  const LIMIT = 1024;
  $('#page').innerHTML = `${head('Báo cáo tháng, dọn ảnh', 'Làm mỗi tháng một lần để luôn nằm trong gói miễn phí')}
    ${panel('Dung lượng ảnh đang dùng', `<div class="meter"><i style="width:${Math.min(100, usage.mb / LIMIT * 100)}%" class="${usage.mb > LIMIT * 0.8 ? 'hot' : ''}"></i></div>
      <b>${usage.mb} MB</b> trên ${LIMIT} MB miễn phí, ${usage.files} ảnh`)}
    ${panel('Lưu báo cáo rồi dọn ảnh', `
      <div class="job" style="border:0;padding-top:0"><b>1</b><div><b>Tải báo cáo tháng</b><p>File .zip gồm Excel chi tiết, tổng kết và toàn bộ ảnh. Lưu lên Google Drive hoặc USB.</p></div><button class="btn primary" id="exp">${ic('download')}Tải báo cáo</button></div>
      <div class="job"><b>2</b><div><b>Xóa ảnh của tháng này khỏi hệ thống</b><p>Chỉ xóa ảnh của việc đã cải thiện hoặc đã đóng. Dữ liệu, quá trình và thống kê giữ nguyên. Ảnh của việc đang tồn được giữ lại. Nút chỉ bật sau khi đã tải xong báo cáo của đúng tháng.</p></div><button class="btn danger" id="purge" disabled>${ic('trash-2')}Xóa ảnh</button></div>
      <div id="log" class="muted small"></div>`, `<label class="row muted">Tháng <input type="month" id="m" value="${lastVal}" style="width:170px;min-height:36px;padding-block:4px"></label>`)}`;
  const m = $('#m'), log = t => $('#log').innerHTML = t;
  const sync = () => $('#purge').disabled = !EXPORTED.has(m.value);
  m.onchange = sync; sync();
  $('#exp').onclick = async () => { $('#exp').disabled = true; try { await exportMonth(m.value, log); EXPORTED.add(m.value); sync(); } catch (e) { toast(e.message, true); } $('#exp').disabled = false; };
  $('#purge').onclick = async () => {
    const r = periodRange('month', m.value);
    if (!await ask({ title: `Xóa ảnh của ${r.label.toLowerCase()}?`, text: 'Ảnh của các bất thường đã cải thiện hoặc đã đóng sẽ bị xóa, không lấy lại được. Hãy chắc chắn file .zip đã được lưu cẩn thận.', ok: 'Xóa ảnh', danger: true })) return;
    $('#purge').disabled = true;
    try {
      const rows = await fetchAll(() => sb.from('incidents').select('id, photos(path)').in('status', ['resolved', 'closed']).eq('photos_purged', false)
        .gte('created_at', r.start.toISOString()).lt('created_at', r.end.toISOString()).order('id'));
      const paths = rows.flatMap(i => i.photos.map(p => p.path));
      for (let k = 0; k < paths.length; k += 100) { await q(sb.storage.from(BUCKET).remove(paths.slice(k, k + 100))); log(`Đã xóa ${Math.min(k + 100, paths.length)}/${paths.length} ảnh...`); }
      for (let k = 0; k < rows.length; k += 200) await q(sb.rpc('mark_photos_purged', { p_ids: rows.slice(k, k + 200).map(i => i.id) }));
      toast(`Đã xóa ${paths.length} ảnh của ${rows.length} bất thường`); archive();
    } catch (e) { toast(e.message, true); sync(); }
  };
}
async function exportMonth(value, log) {
  const r = periodRange('month', value);
  log('Đang lấy dữ liệu...');
  const rows = (await fetchAll(() => sb.from('incidents').select(INC_COLS + ', updates(note, status_to, created_at, user:profiles(full_name))')
    .gte('created_at', r.start.toISOString()).lt('created_at', r.end.toISOString()).order('id'))).map(norm);
  const R = await reportData('month', value, 'prev');
  const zip = new JSZip(), folder = zip.folder('anh');
  const detail = [['Mã', 'Thời gian phát hiện', 'Loại', 'Nội dung', 'Mô tả', 'Khu', 'Tòa', 'Tầng', 'Vị trí cụ thể', 'Bộ phận phụ trách', 'Mức độ', 'Trạng thái',
    'Người phát hiện', 'Mã NV', 'Tự cải thiện', 'Người cải thiện', 'Yêu cầu cải thiện', 'Hạn', 'Hoàn thành lúc', 'Quá trình', 'Ảnh trước', 'Ảnh sau']];
  const allPaths = rows.flatMap(i => (i.photos || []).map(p => p.path));
  await signUrls(allPaths);
  let done = 0;
  for (const i of rows) {
    const names = { before: [], after: [] };
    for (const [phase, list] of [['before', i.before], ['after', i.after]]) {
      for (const [k, p] of list.entries()) {
        const fn = `${i.id}-${phase === 'before' ? 'truoc' : 'sau'}-${k + 1}.jpg`;
        try { const res = await fetch(imgUrl(p)); if (res.ok) { folder.file(fn, await res.blob()); names[phase].push(fn); } } catch {}
        log(`Đang tải ảnh ${++done}/${allPaths.length}...`);
      }
    }
    detail.push([i.id, fmtTime(i.created_at), i.category_name || '', i.title, i.description || '', i.zone_name || '', i.building_name || '', i.floor_name || '', i.location_note || '',
      i.department_name || '', SEVERITY[i.severity], STATUS[i.status], i.reporter_name, i.reporter_code || '', i.self_handled ? 'Có' : '', i.assignee_names, i.improve_note || '',
      fmtDate(i.due_date), fmtTime(i.resolved_at),
      (i.updates || []).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).map(u => `${fmtTime(u.created_at)} ${u.user?.full_name || ''}: ${u.note || ''}${u.status_to ? ' [' + STATUS[u.status_to] + ']' : ''}`).join('\n'),
      i.photos_purged ? '(ảnh đã xóa sau lần xuất trước)' : names.before.join(', '), names.after.join(', ')]);
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detail), 'Chi tiết');
  for (const [name, aoa] of summarySheets(R)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  zip.file(`bao-cao-${value}.xlsx`, XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  log('Đang nén file...');
  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bao-cao-bat-thuong-${value}.zip`; a.click();
  log(`Đã tải báo cáo ${r.label}: ${rows.length} bất thường, ${done} ảnh. Hãy lưu file vào nơi an toàn rồi mới bấm Xóa ảnh.`);
}

// ================= Nhân viên =================
async function users() {
  await loadUsers();
  $('#page').innerHTML = `${head('Nhân viên và quyền', `${USERS.filter(u => u.active).length} tài khoản đang hoạt động`, `<div class="search">${ic('search')}<input id="us" placeholder="Tìm mã NV, tên" aria-label="Tìm nhân viên"></div><button class="btn primary" id="add">${ic('user-plus')}Cấp tài khoản</button>`)}
    <div class="panel tw"><table class="tbl"><thead><tr><th>Họ tên</th><th>Mã NV</th><th>Tên đăng nhập</th><th>Số điện thoại</th><th>Bộ phận</th><th>Vai trò</th><th>Quyền</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${USERS.map(u => `<tr><td><div class="row" style="flex-wrap:nowrap">${avatar(u.full_name)}<b>${esc(u.full_name)}</b></div></td><td><span class="code">${esc(u.employee_code || '')}</span></td><td>${esc(u.username)}</td><td class="num">${esc(u.phone || '')}</td><td>${esc(u.department_name || '')}</td>
      <td>${u.role === 'admin' ? 'Quản lý' : 'Nhân viên'}</td><td>${[u.can_report && 'Báo', u.can_handle && 'Cải thiện'].filter(Boolean).join(', ')}</td>
      <td>${u.active ? '<span class="badge st-resolved">Hoạt động</span>' : '<span class="badge st-closed">Đã khóa</span>'}</td>
      <td class="nowrap" style="text-align:right">${u.id !== ME.user.id && u.active ? `<button class="btn small ghost" data-i="${u.id}">${ic('key-round', 's')}Đăng nhập thay</button>` : ''} <button class="btn small" data-e="${u.id}">Sửa</button></td></tr>`).join('')}
    </tbody></table></div>`;
  $('#us').oninput = e => { const s = e.target.value.toLowerCase(); $$('.tbl tbody tr').forEach(tr => tr.hidden = !tr.textContent.toLowerCase().includes(s)); };
  $('#add').onclick = () => userForm();
  $$('[data-e]').forEach(b => b.onclick = () => userForm(USERS.find(u => u.id === b.dataset.e)));
  $$('[data-i]').forEach(b => b.onclick = async () => { try { await impersonate(b.dataset.i); } catch (e) { toast(e.message, true); } });
}
function userForm(u) {
  const d = $('#drawer'); d.hidden = false;
  d.innerHTML = `<div class="dr"><div class="hd"><h2>${u ? 'Sửa tài khoản' : 'Cấp tài khoản mới'}</h2><button type="button" class="btn icon" id="ux" aria-label="Đóng">${ic('x')}</button></div><form id="uf" class="form bd">
    <label class="l">Họ tên <em>*</em></label><input name="full_name" required value="${esc(u?.full_name || '')}">
    <label class="l">Mã nhân viên</label><input name="employee_code" value="${esc(u?.employee_code || '')}" placeholder="vd: NV001 (dùng được để đăng nhập)">
    <label class="l">Tên đăng nhập <em>*</em></label><input name="username" ${u ? 'disabled' : 'required'} value="${esc(u?.username || '')}" placeholder="vd: nguyenvana (chữ không dấu)">
    <label class="l">${u ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu ban đầu <em>*</em>'}</label><input name="password" ${u ? '' : 'required'} placeholder="≥ 6 ký tự, nhân viên sẽ được yêu cầu đổi">
    <label class="l">Số điện thoại</label><input name="phone" value="${esc(u?.phone || '')}">
    <label class="l">Bộ phận</label><select name="department_id">${options(LOC.departments, u?.department_id, 'Không')}</select>
    <label class="l">Vai trò</label><select name="role"><option value="staff">Nhân viên</option><option value="admin" ${u?.role === 'admin' ? 'selected' : ''}>Quản lý</option></select>
    <label class="l">Quyền</label><label class="check"><input type="checkbox" name="can_report" ${!u || u.can_report ? 'checked' : ''}> Được báo bất thường</label>
    <label class="check"><input type="checkbox" name="can_handle" ${!u || u.can_handle ? 'checked' : ''}> Được nhận việc cải thiện (được tag)</label>
    ${u ? `<label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Tài khoản đang hoạt động (bỏ chọn để khóa)</label>` : ''}
    <div class="row" style="margin-top:20px"><button class="btn primary">Lưu</button><button type="button" class="btn ghost" id="cx">Hủy</button></div></form></div>`;
  $('#cx').onclick = $('#ux').onclick = () => d.hidden = true; d.onclick = e => { if (e.target === d) d.hidden = true; };
  $('#uf').onsubmit = async e => {
    e.preventDefault(); const f = e.target; const btn = $('button.primary', f); btn.disabled = true;
    const p = { full_name: f.full_name.value.trim(), employee_code: f.employee_code.value.trim().toUpperCase() || null, phone: f.phone.value.trim() || null,
      department_id: f.department_id.value || null, role: f.role.value, can_report: f.can_report.checked, can_handle: f.can_handle.checked };
    try {
      if (!u) await DB.adminFn({ action: 'create', username: f.username.value, password: f.password.value, ...p });
      else {
        if (u.id === ME.user.id && (p.role !== 'admin' || !f.active.checked)) throw new Error('Không thể tự hạ quyền hoặc khóa chính mình');
        await q(sb.from('profiles').update(p).eq('id', u.id));
        if (f.password.value) await DB.adminFn({ action: 'set_password', user_id: u.id, password: f.password.value });
        if (f.active.checked !== u.active) await DB.adminFn({ action: 'set_active', user_id: u.id, active: f.active.checked });
      }
      toast('Đã lưu'); d.hidden = true; users();
    } catch (err) { toast(err.message, true); btn.disabled = false; }
  };
}

// ================= Vị trí, bộ phận, loại =================
async function loc() {
  await loadLoc();
  const list = (table, items, child) => items.map(x => `<li><div class="n"><span>${esc(x.name)}</span><button class="btn icon small ghost" data-ren="${table}/${x.id}" title="Đổi tên" aria-label="Đổi tên ${esc(x.name)}">${ic('pencil', 's')}</button><button class="btn icon small ghost" data-del="${table}/${x.id}" title="Xóa" aria-label="Xóa ${esc(x.name)}">${ic('trash-2', 's')}</button></div>
    ${child ? `<ul>${child(x)}</ul>` : ''}</li>`).join('');
  const add = (t, text, pk, pv) => `<button class="btn small" data-add="${t}" ${pk ? `data-pk="${pk}" data-pv="${pv}"` : ''}>${ic('plus', 's')}${text}</button>`;
  const floors = b => list('floors', LOC.floors.filter(f => f.building_id === b.id)) + `<li>${add('floors', 'Tầng', 'building_id', b.id)}</li>`;
  const blds = z => list('buildings', LOC.buildings.filter(b => b.zone_id === z.id), floors) + `<li>${add('buildings', 'Tòa', 'zone_id', z.id)}</li>`;
  const box = (title, items, btn, hint) => panel(title, `<ul class="tree">${items}</ul><p class="muted small" style="margin:12px 0 0">${hint}</p>`, btn);
  $('#page').innerHTML = `${head('Vị trí, bộ phận, loại')}<div class="cols">
    ${box('Khu, tòa, tầng', list('zones', LOC.zones, blds), add('zones', 'Thêm khu'), 'Thêm nhiều tầng một lần: nhập 1-10 hoặc B1,B2,Tầng thượng.')}
    <div class="stack">${box('Bộ phận phụ trách', list('departments', LOC.departments), add('departments', 'Thêm bộ phận'), 'Gán nhân viên vào bộ phận ở mục Nhân viên. Khi giao việc mà không chọn ai, cả bộ phận sẽ nhận.')}
    ${box('Loại bất thường', list('categories', LOC.categories), add('categories', 'Thêm loại'), 'Dùng để tổng kết và so sánh theo loại.')}</div></div>`;
  const label = { zones: 'khu', buildings: 'tòa', floors: 'tầng', departments: 'bộ phận', categories: 'loại bất thường' };
  const guard = fn => async () => { try { await fn(); } catch (e) { toast(e.message, true); } };
  $$('[data-add]').forEach(b => b.onclick = guard(async () => {
    const t = b.dataset.add; const v = await ask({ title: 'Thêm ' + label[t], input: true, ok: 'Thêm', placeholder: t === 'floors' ? 'VD: Tầng 1 hoặc 1-10' : 'Tên ' + label[t] }); if (!v) return;
    let names = [v.trim()];
    if (t === 'floors') { const mm = v.match(/^(\d+)\s*-\s*(\d+)$/); names = mm ? Array.from({ length: +mm[2] - +mm[1] + 1 }, (_, k) => 'Tầng ' + (+mm[1] + k)) : v.split(',').map(s => s.trim()).filter(Boolean); }
    await q(sb.from(t).insert(names.map(name => (b.dataset.pk ? { name, [b.dataset.pk]: +b.dataset.pv } : { name }))));
    loc();
  }));
  $$('[data-ren]').forEach(b => b.onclick = guard(async () => {
    const [t, id] = b.dataset.ren.split('/'); const v = await ask({ title: 'Đổi tên ' + label[t], input: true, ok: 'Lưu', value: b.parentElement.querySelector('span').textContent });
    if (v) { await q(sb.from(t).update({ name: v.trim() }).eq('id', id)); loc(); }
  }));
  $$('[data-del]').forEach(b => b.onclick = guard(async () => {
    const [t, id] = b.dataset.del.split('/');
    if (await ask({ title: 'Xóa ' + label[t] + ' này?', text: 'Các mục con cũng bị xóa. Bất thường cũ vẫn giữ nhưng mất tên vị trí hoặc loại này.', ok: 'Xóa', danger: true })) { await q(sb.from(t).delete().eq('id', id)); loc(); }
  }));
}

async function noti() {
  const rows = await DB.notifications();
  $('#page').innerHTML = head('Thông báo', '', `<button class="btn" id="ra">${ic('check')}Đánh dấu đã đọc hết</button>`) +
    `<div class="panel">${rows.map(n => `<a class="noti ${n.read ? '' : 'unread'}" href="#inc/${n.incident_id}"><span class="bx">${ic('bell')}</span><span>${esc(n.message)}<small>${timeAgo(n.created_at)}</small></span></a>`).join('') || blank('bell', 'Chưa có thông báo.')}</div>`;
  $('#ra').onclick = async () => { await DB.readAll(); noti(); badge(); };
}

function access() {
  const url = location.href.replace(/admin\.html.*$/, '').replace(/#.*$/, '');
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  $('#page').innerHTML = `${head('Link cho điện thoại', '', `<button class="btn" onclick="print()">${ic('printer')}In mã QR</button>`)}<div class="panel"><div class="bd qr">
    <img src="${qr.createDataURL(8, 8)}" alt="Mã QR mở app tuần tra"><div><a class="url" href="${esc(url)}" target="_blank">${esc(url)}</a>
    <button class="btn" id="cp">${ic('copy')}Sao chép link</button>
    <ol><li>Nhân viên quét mã bằng camera điện thoại.</li><li>Đăng nhập bằng mã nhân viên hoặc tên đăng nhập.</li><li>Cài app ra màn hình chính theo hướng dẫn trong mục Tài khoản.</li></ol>
    <p class="muted small" style="margin-top:12px">Link cố định, dùng được qua 4G và Wi-Fi.</p></div></div></div>`;
  $('#cp').onclick = () => { navigator.clipboard?.writeText(url); toast('Đã sao chép'); };
}
start();
