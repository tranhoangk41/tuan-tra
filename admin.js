// ====================================================================
//  Giao diện QUẢN LÝ trên máy tính
// ====================================================================
let USERS = [];
async function start() {
  try { await loadMe(); } catch { return; }
  if (ME.user.role !== 'admin' || ME.impersonating) return location.href = 'index.html';
  await Promise.all([loadLoc(), loadUsers()]);
  $('#app').innerHTML = `<aside>
      <div class="brand"><img src="icon.svg" width="32"> ${esc(TT_CONFIG.orgName)}</div>
      <a data-p="dash">📊 Tổng quan</a><a data-p="inc">⚠️ Bất thường</a>
      <a data-p="report">📈 Tổng kết & so sánh</a><a data-p="archive">🗄️ Báo cáo tháng & dọn ảnh</a>
      <a data-p="users">👥 Nhân viên & quyền</a><a data-p="loc">🏢 Vị trí, bộ phận, loại</a>
      <a data-p="noti">🔔 Thông báo <i id="badge"></i></a><a data-p="access">📲 Link cho điện thoại</a>
      <div class="grow"></div>
      <a href="index.html#mobile">📱 Giao diện điện thoại</a>
      <a onclick="logout()">🚪 Đăng xuất (${esc(ME.user.full_name)})</a>
    </aside><section id="page"></section><div id="drawer" hidden></div>`;
  $$('aside a[data-p]').forEach(a => a.onclick = () => location.hash = a.dataset.p);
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
const count = async build => (await build(sb.from('incidents').select('id', { count: 'exact', head: true }))).count || 0;
// Lấy hết dữ liệu (Supabase trả tối đa 1000 dòng mỗi lần)
async function fetchAll(build) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const rows = await q(build().range(i, i + 999));
    out.push(...rows); if (rows.length < 1000) return out;
  }
}

// ================= Tổng quan =================
async function dash() {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [n, p, r, c, overdue, thisMonth, open] = await Promise.all([
    count(x => x.eq('status', 'new')), count(x => x.eq('status', 'in_progress')),
    count(x => x.eq('status', 'resolved')), count(x => x.eq('status', 'closed')),
    count(x => x.in('status', ['new', 'in_progress']).lt('due_date', today())),
    count(x => x.gte('created_at', monthStart)),
    DB.incidents({ limit: 300 }).then(rows => rows.filter(i => i.status === 'new' || i.status === 'in_progress')),
  ]);
  open.sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  $('#page').innerHTML = `<h1>Tổng quan</h1>
    <div class="kpis">
      <div class="kpi st-new"><b>${n}</b>${STATUS.new}</div><div class="kpi st-in_progress"><b>${p}</b>${STATUS.in_progress}</div>
      <div class="kpi st-resolved"><b>${r}</b>${STATUS.resolved}</div><div class="kpi st-closed"><b>${c}</b>${STATUS.closed}</div>
      <div class="kpi warn"><b>${overdue}</b>Quá hạn chưa cải thiện</div></div>
    <p class="muted">Tháng này đã phát hiện <b>${thisMonth}</b> bất thường. Xem chi tiết và so sánh ở <a href="#report"><b>Tổng kết & so sánh</b></a>.</p>
    <div class="panel"><h3>Việc đang tồn (${open.length})</h3>
      <table class="tbl"><thead><tr><th>#</th><th>Nội dung</th><th>Vị trí</th><th>Người cải thiện</th><th>Hạn</th><th>Trạng thái</th></tr></thead><tbody>
      ${open.slice(0, 30).map(i => `<tr data-id="${i.id}"><td>${i.id}</td><td><b>${esc(i.title)}</b></td><td>${esc(locText(i))}</td><td>${esc(i.assignee_names)}</td>
        <td>${fmtDate(i.due_date)} ${isOverdue(i) ? '<span class="badge st-new">Quá hạn</span>' : ''}</td><td>${statusBadge(i.status)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Không có việc tồn 👍</td></tr>'}
      </tbody></table></div>`;
  $('#page tbody').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = 'inc/' + tr.dataset.id; };
}

// ================= Danh sách bất thường =================
async function inc(openId) {
  $('#page').innerHTML = `<div class="row"><h1>Bất thường</h1></div>
    <form id="ff" class="filterbar">
      <input name="q" placeholder="Tìm nội dung, vị trí...">
      <select name="status"><option value="">Mọi trạng thái</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select name="category_id">${options(LOC.categories, null, 'Mọi loại')}</select>
      <select name="zone_id">${options(LOC.zones, null, 'Mọi khu')}</select>
      <select name="department_id">${options(LOC.departments, null, 'Mọi bộ phận')}</select>
      <input type="date" name="from" title="Từ ngày"><input type="date" name="to" title="Đến ngày"></form>
    <table class="tbl"><thead><tr><th>#</th><th>Ảnh</th><th>Nội dung</th><th>Loại</th><th>Vị trí</th><th>Bộ phận</th><th>Mức độ</th><th>Trạng thái</th><th>Người phát hiện</th><th>Người cải thiện</th><th>Hạn</th><th>Thời gian</th></tr></thead><tbody id="tb"></tbody></table>`;
  const f = $('#ff');
  let timer;
  const load = async () => {
    const rows = await DB.incidents(Object.fromEntries(new FormData(f)));
    $('#tb').innerHTML = rows.map(i => `<tr data-id="${i.id}"><td>${i.id}</td><td>${i.thumb && imgUrl(i.thumb) ? `<img src="${imgUrl(i.thumb)}" class="mini">` : ''}</td>
      <td><b>${esc(i.title)}</b></td><td>${esc(i.category_name || '')}</td><td>${esc(locText(i))}</td><td>${esc(i.department_name || '')}</td><td>${sevBadge(i.severity) || 'Bình thường'}</td>
      <td>${statusBadge(i.status)}</td><td>${esc(i.reporter_name)}${i.reporter_code ? `<br><small class="muted">${esc(i.reporter_code)}</small>` : ''}</td><td>${esc(i.assignee_names)}</td>
      <td>${fmtDate(i.due_date)} ${isOverdue(i) ? '<span class="badge st-new">Quá hạn</span>' : ''}</td><td>${fmtTime(i.created_at)}</td></tr>`).join('') || '<tr><td colspan="12" class="muted">Không có bất thường nào</td></tr>';
  };
  f.oninput = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(e => toast(e.message, true)), 300); };
  f.onsubmit = e => e.preventDefault();
  $('#tb').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) openIncident(tr.dataset.id, load); };
  await load();
  if (openId) openIncident(openId, load);
}
async function openIncident(id, reload) {
  const i = await DB.incident(id); badge();
  const d = $('#drawer'); d.hidden = false;
  d.innerHTML = `<div class="dr"><div class="row"><h2>#${i.id} ${esc(i.title)}</h2><div class="grow"></div><button class="btn ghost" id="x">✕</button></div>
    <div>${statusBadge(i.status)} ${sevBadge(i.severity)}</div>${beforeAfter(i)}
    ${i.description ? `<p>${esc(i.description)}</p>` : ''}${infoBox(i)}
    <div id="act"></div><h3>Quá trình</h3>${timeline(i)}
    <p><button type="button" class="btn danger small" id="del">Xóa hẳn bất thường này</button></p></div>`;
  const close = () => { d.hidden = true; history.replaceState(null, '', '#inc'); };
  $('#x').onclick = close; d.onclick = e => e.target === d && close();
  $('#act').appendChild(actionForm(i, USERS, () => { openIncident(id, reload); reload(); }));
  $('#del').onclick = async () => {
    if (!confirm('Xóa hẳn bất thường này (cả dữ liệu và ảnh)? Thao tác không hoàn tác được.')) return;
    const paths = (i.photos || []).map(p => p.path);
    if (paths.length) await q(sb.storage.from(BUCKET).remove(paths));
    await q(sb.from('incidents').delete().eq('id', id)); close(); reload();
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
  return rows.map(r => `<div class="pbar" title="${esc(r.name)}: kỳ này ${r.cur}, kỳ trước ${r.prev}">
      <span class="pn">${esc(r.name)}</span>
      <div class="pt"><i class="cur" style="width:${r.cur / max * 100}%"></i><i class="prev" style="width:${r.prev / max * 100}%"></i></div>
      <b>${r.cur}</b><span class="pv">${r.prev}</span><span>${delta(r.cur, r.prev)}</span></div>`).join('') || '<p class="muted">Chưa có dữ liệu</p>';
}
function trendBars(t) {
  const max = Math.max(1, ...t.map(x => x.n));
  return `<div class="trend">${t.map((x, k) => `<div class="tc" title="Tháng ${x.name}: ${x.n} bất thường"><span class="tv">${k === t.length - 1 || x.n === max ? x.n : ''}</span><i style="height:${x.n / max * 100}%"></i><small>${x.name}</small></div>`).join('')}</div>`;
}
async function report() {
  const y = new Date().getFullYear();
  const qNow = `${y}-Q${Math.floor(new Date().getMonth() / 3) + 1}`;
  $('#page').innerHTML = `<div class="row noprint"><h1>Tổng kết & so sánh bất thường</h1><div class="grow"></div>
      <button class="btn" id="xls">⬇️ Xuất Excel</button><button class="btn primary" onclick="print()">🖨️ In / Lưu PDF</button></div>
    <form id="rf" class="filterbar noprint">
      <select name="type"><option value="month">Theo tháng</option><option value="quarter">Theo quý</option><option value="year">Theo năm</option></select>
      <span id="pv"></span>
      <select name="cmp"><option value="prev">So với kỳ liền trước</option><option value="year">So với cùng kỳ năm trước</option></select></form>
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
    const kpi = (label, a, b, fmt = x => x, lower = true) => `<div class="kc"><small>${label}</small><b>${fmt(a)}</b><span class="muted small">${R.prev.label}: ${fmt(b)}</span>${typeof a === 'number' ? delta(a, b, lower) : ''}</div>`;
    const table = (title, rows) => `<div class="panel"><h3>${title}</h3>
      <div class="legend"><span><i class="cur"></i>${R.cur.label}</span><span><i class="prev"></i>${R.prev.label}</span></div>
      <div class="phead"><span></span><span></span><b>Kỳ này</b><span>Kỳ trước</span><span>Chênh lệch</span></div>${pairBars(rows)}</div>`;
    $('#rp').className = '';
    $('#rp').innerHTML = `<div class="rhead"><h2>BÁO CÁO TỔNG KẾT BẤT THƯỜNG – ${esc(R.cur.label.toUpperCase())}</h2>
        <p class="muted">${esc(TT_CONFIG.orgName)} · So sánh với ${esc(R.prev.label)} · Lập ngày ${fmtDate(new Date())}</p></div>
      <div class="kgrid">
        ${kpi('Tổng số bất thường', A.total, B.total)}
        ${kpi('Đã cải thiện', A.done, B.done, x => x, false)}
        ${kpi('Tỉ lệ cải thiện', A.doneRate, B.doneRate, pct, false).replace(/<span class="dl.*$/, '')}
        ${kpi('Tự cải thiện tại chỗ', A.self, B.self, x => x, false)}
        ${kpi('Còn tồn', A.open, B.open)}
        ${kpi('Mức Cao + Khẩn cấp', A.urgent, B.urgent)}
        ${kpi('Đúng hạn', A.onTimeRate, B.onTimeRate, pct, false).replace(/<span class="dl.*$/, '')}
        ${kpi('Thời gian cải thiện TB', A.avgHours, B.avgHours, hoursTxt)}
      </div>
      <div class="panel"><h3>Nhận xét</h3><ul>${remarks(R).map(x => `<li>${x}</li>`).join('')}</ul></div>
      <div class="cols">${table('Theo loại bất thường', R.byCat)}${table('Theo khu', R.byZone)}${table('Theo bộ phận phụ trách', R.byDept)}${table('Theo mức độ', R.bySev)}</div>
      <div class="cols">
        <div class="panel"><h3>Số bất thường 12 tháng gần nhất</h3>${trendBars(R.trend)}</div>
        <div class="panel"><h3>Điểm bất thường lặp lại (cùng loại, cùng vị trí)</h3>
          <table class="tbl"><thead><tr><th>Số lần</th><th>Loại</th><th>Vị trí</th><th>Nội dung</th></tr></thead><tbody>
          ${R.repeats.map(r => `<tr><td><b>${r.n}</b></td><td>${esc(r.category)}</td><td>${esc(r.where)}</td><td>${esc(r.titles)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Không có điểm lặp lại</td></tr>'}
          </tbody></table></div></div>`;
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
  $('#page').innerHTML = `<h1>Báo cáo tháng & dọn ảnh</h1>
    <div class="panel"><h3>Dung lượng ảnh đang dùng</h3>
      <div class="meter"><i style="width:${Math.min(100, usage.mb / LIMIT * 100)}%" class="${usage.mb > LIMIT * 0.8 ? 'hot' : ''}"></i></div>
      <p><b>${usage.mb} MB</b> / ${LIMIT} MB miễn phí · ${usage.files} ảnh</p></div>
    <div class="panel"><h3>Mỗi tháng làm 2 bước</h3>
      <div class="filterbar"><label>Tháng: <input type="month" id="m" value="${lastVal}" style="width:auto"></label></div>
      <p><button class="btn primary" id="exp">① Tải báo cáo tháng (.zip: Excel + toàn bộ ảnh)</button></p>
      <p><button class="btn danger" id="purge" disabled>② Xóa ảnh của tháng này khỏi hệ thống</button></p>
      <p class="muted small">Chỉ xóa <b>ảnh</b> của các bất thường <b>đã cải thiện / đã đóng</b>. Dữ liệu bất thường, quá trình xử lý và thống kê vẫn giữ nguyên.
        Ảnh của việc còn đang tồn được giữ lại để tiếp tục cải thiện. Nút ② chỉ bật sau khi đã tải xong file ① của đúng tháng đó.</p>
      <div id="log" class="muted small"></div></div>`;
  const m = $('#m'), log = t => $('#log').innerHTML = t;
  const sync = () => $('#purge').disabled = !EXPORTED.has(m.value);
  m.onchange = sync; sync();
  $('#exp').onclick = async () => { $('#exp').disabled = true; try { await exportMonth(m.value, log); EXPORTED.add(m.value); sync(); } catch (e) { toast(e.message, true); } $('#exp').disabled = false; };
  $('#purge').onclick = async () => {
    const r = periodRange('month', m.value);
    if (!confirm(`Xóa ảnh các bất thường đã cải thiện/đã đóng của ${r.label}? Hãy chắc chắn file .zip đã được lưu cẩn thận. Không hoàn tác được.`)) return;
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
  log(`✅ Đã tải file báo cáo ${r.label}: ${rows.length} bất thường, ${done} ảnh. Hãy lưu file vào nơi an toàn (Google Drive, USB...) rồi mới bấm ②.`);
}

// ================= Nhân viên =================
async function users() {
  await loadUsers();
  $('#page').innerHTML = `<div class="row"><h1>Nhân viên & quyền</h1><div class="grow"></div><input id="us" placeholder="🔍 Tìm mã NV, tên..." style="width:220px;margin:0"><button class="btn primary" id="add">＋ Cấp tài khoản mới</button></div>
    <table class="tbl"><thead><tr><th>Mã NV</th><th>Họ tên</th><th>Tên đăng nhập</th><th>SĐT</th><th>Bộ phận</th><th>Vai trò</th><th>Quyền</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${USERS.map(u => `<tr><td>${esc(u.employee_code || '')}</td><td><b>${esc(u.full_name)}</b></td><td>${esc(u.username)}</td><td>${esc(u.phone || '')}</td><td>${esc(u.department_name || '')}</td>
      <td>${u.role === 'admin' ? 'Quản lý' : 'Nhân viên'}</td><td>${[u.can_report && 'Báo', u.can_handle && 'Cải thiện'].filter(Boolean).join(', ')}</td>
      <td>${u.active ? '✅ Hoạt động' : '🔒 Đã khóa'}</td>
      <td class="nowrap"><button class="btn small" data-e="${u.id}">Sửa</button> ${u.id !== ME.user.id && u.active ? `<button class="btn small ghost" data-i="${u.id}">🔑 Đăng nhập thay</button>` : ''}</td></tr>`).join('')}
    </tbody></table>`;
  $('#us').oninput = e => { const s = e.target.value.toLowerCase(); $$('.tbl tbody tr').forEach(tr => tr.hidden = !tr.textContent.toLowerCase().includes(s)); };
  $('#add').onclick = () => userForm();
  $$('[data-e]').forEach(b => b.onclick = () => userForm(USERS.find(u => u.id === b.dataset.e)));
  $$('[data-i]').forEach(b => b.onclick = async () => { try { await impersonate(b.dataset.i); } catch (e) { toast(e.message, true); } });
}
function userForm(u) {
  const d = $('#drawer'); d.hidden = false;
  d.innerHTML = `<div class="dr"><h2>${u ? 'Sửa tài khoản' : 'Cấp tài khoản mới'}</h2><form id="uf" class="form">
    <label>Họ tên *</label><input name="full_name" required value="${esc(u?.full_name || '')}">
    <label>Mã nhân viên</label><input name="employee_code" value="${esc(u?.employee_code || '')}" placeholder="vd: NV001 (dùng được để đăng nhập)">
    <label>Tên đăng nhập *</label><input name="username" ${u ? 'disabled' : 'required'} value="${esc(u?.username || '')}" placeholder="vd: nguyenvana (chữ không dấu)">
    <label>${u ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu ban đầu *'}</label><input name="password" ${u ? '' : 'required'} placeholder="≥ 6 ký tự, nhân viên sẽ được yêu cầu đổi">
    <label>Số điện thoại</label><input name="phone" value="${esc(u?.phone || '')}">
    <label>Bộ phận</label><select name="department_id">${options(LOC.departments, u?.department_id, '-- Không --')}</select>
    <label>Vai trò</label><select name="role"><option value="staff">Nhân viên</option><option value="admin" ${u?.role === 'admin' ? 'selected' : ''}>Quản lý</option></select>
    <label class="check"><input type="checkbox" name="can_report" ${!u || u.can_report ? 'checked' : ''}> Được báo bất thường</label>
    <label class="check"><input type="checkbox" name="can_handle" ${!u || u.can_handle ? 'checked' : ''}> Được nhận việc cải thiện (được tag)</label>
    ${u ? `<label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Tài khoản đang hoạt động (bỏ chọn để khóa)</label>` : ''}
    <div class="row"><button class="btn primary">Lưu</button><button type="button" class="btn ghost" id="cx">Hủy</button></div></form></div>`;
  $('#cx').onclick = () => d.hidden = true;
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
  const list = (table, items, child) => items.map(x => `<li><span>${esc(x.name)}</span><button class="btn small ghost" data-ren="${table}/${x.id}">Sửa</button><button class="btn small ghost" data-del="${table}/${x.id}">Xóa</button>
    ${child ? `<ul>${child(x)}</ul>` : ''}</li>`).join('');
  const floors = b => list('floors', LOC.floors.filter(f => f.building_id === b.id)) + `<li><button class="btn small" data-add="floors" data-pk="building_id" data-pv="${b.id}">＋ Tầng</button></li>`;
  const blds = z => list('buildings', LOC.buildings.filter(b => b.zone_id === z.id), floors) + `<li><button class="btn small" data-add="buildings" data-pk="zone_id" data-pv="${z.id}">＋ Tòa</button></li>`;
  $('#page').innerHTML = `<h1>Vị trí, bộ phận, loại bất thường</h1><div class="cols">
    <div class="panel"><h3>Khu › Tòa › Tầng</h3><ul class="tree">${list('zones', LOC.zones, blds)}</ul><button class="btn primary" data-add="zones">＋ Thêm khu</button>
      <p class="muted small">Mẹo: thêm nhiều tầng một lần bằng cách nhập "1-10" hoặc "B1,B2,Tầng thượng".</p></div>
    <div><div class="panel"><h3>Bộ phận phụ trách</h3><ul class="tree">${list('departments', LOC.departments)}</ul><button class="btn primary" data-add="departments">＋ Thêm bộ phận</button>
      <p class="muted small">Gán nhân viên vào bộ phận ở mục "Nhân viên". Khi giao việc mà không tag ai, cả bộ phận sẽ nhận.</p></div>
    <div class="panel" style="margin-top:16px"><h3>Loại bất thường</h3><ul class="tree">${list('categories', LOC.categories)}</ul><button class="btn primary" data-add="categories">＋ Thêm loại</button>
      <p class="muted small">Dùng để tổng kết và so sánh theo loại.</p></div></div></div>`;
  const label = { zones: 'khu', buildings: 'tòa', floors: 'tầng', departments: 'bộ phận', categories: 'loại bất thường' };
  const guard = fn => async () => { try { await fn(); } catch (e) { toast(e.message, true); } };
  $$('[data-add]').forEach(b => b.onclick = guard(async () => {
    const t = b.dataset.add; const v = prompt('Tên ' + label[t] + ' mới:'); if (!v) return;
    let names = [v.trim()];
    if (t === 'floors') { const mm = v.match(/^(\d+)\s*-\s*(\d+)$/); names = mm ? Array.from({ length: +mm[2] - +mm[1] + 1 }, (_, k) => 'Tầng ' + (+mm[1] + k)) : v.split(',').map(s => s.trim()).filter(Boolean); }
    await q(sb.from(t).insert(names.map(name => (b.dataset.pk ? { name, [b.dataset.pk]: +b.dataset.pv } : { name }))));
    loc();
  }));
  $$('[data-ren]').forEach(b => b.onclick = guard(async () => {
    const [t, id] = b.dataset.ren.split('/'); const v = prompt('Tên mới:', b.parentElement.querySelector('span').textContent);
    if (v) { await q(sb.from(t).update({ name: v.trim() }).eq('id', id)); loc(); }
  }));
  $$('[data-del]').forEach(b => b.onclick = guard(async () => {
    const [t, id] = b.dataset.del.split('/');
    if (confirm('Xóa mục này (kèm các mục con)? Bất thường cũ vẫn giữ nhưng mất tên vị trí/loại này.')) { await q(sb.from(t).delete().eq('id', id)); loc(); }
  }));
}

async function noti() {
  const rows = await DB.notifications();
  $('#page').innerHTML = `<div class="row"><h1>Thông báo</h1><div class="grow"></div><button class="btn" id="ra">Đánh dấu đã đọc hết</button></div>` +
    (rows.map(n => `<a class="noti ${n.read ? '' : 'unread'}" href="#inc/${n.incident_id}">${esc(n.message)} <small class="muted">· ${timeAgo(n.created_at)}</small></a>`).join('') || '<p class="muted">Chưa có thông báo.</p>');
  $('#ra').onclick = async () => { await DB.readAll(); noti(); badge(); };
}

function access() {
  const url = location.href.replace(/admin\.html.*$/, '').replace(/#.*$/, '');
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  $('#page').innerHTML = `<h1>Link cho điện thoại</h1><div class="panel qr" style="max-width:420px">
    <img src="${qr.createDataURL(8, 8)}"><div><a href="${esc(url)}" target="_blank"><b>${esc(url)}</b></a></div>
    <button class="btn small" id="cp">Sao chép link</button>
    <p class="muted small">Link cố định, dùng được mọi nơi (4G, Wi-Fi). Nhân viên quét mã, đăng nhập rồi cài app ra màn hình chính. In mã này dán ở phòng bảo vệ cho tiện.</p></div>`;
  $('#cp').onclick = () => { navigator.clipboard?.writeText(url); toast('Đã sao chép'); };
}
start();
