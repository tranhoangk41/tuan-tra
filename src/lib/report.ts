// Tính toán cho trang Tổng kết và Báo cáo tháng (không có giao diện ở đây)
import { CONFIG } from './config';
import { INC_COLS, norm } from './db';
import { fmtDate, fmtTime, isOpen, isOverdue, isoDay, SEVERITY, STATUS } from './format';
import { fullUrl, loadUrls } from './photos';
import { fetchAll, sb } from './supabase';
import type { Incident, Locations, Severity, Status } from './types';

export type PeriodType = 'month' | 'quarter' | 'year';
export interface Period { start: Date; end: Date; label: string }
export interface GroupRow { name: string; cur: number; prev: number }

/** value: "2026-12" (tháng), "2026-Q4" (quý), "2026" (năm) */
export function periodRange(type: PeriodType, value: string, shiftYears = 0, shiftPeriods = 0): Period {
  const len = { month: 1, quarter: 3, year: 12 }[type];
  const [y, part] = value.split('-');
  const m0 = type === 'month' ? +part - 1 : type === 'quarter' ? (+part.slice(1) - 1) * 3 : 0;
  const start = new Date(+y + shiftYears, m0 + shiftPeriods * len, 1), end = new Date(start.getFullYear(), start.getMonth() + len, 1);
  const label = type === 'month' ? `Tháng ${start.getMonth() + 1}/${start.getFullYear()}` : type === 'quarter' ? `Quý ${Math.floor(start.getMonth() / 3) + 1}/${start.getFullYear()}` : `Năm ${start.getFullYear()}`;
  return { start, end, label };
}

const FIELDS = 'id,title,status,severity,self_handled,created_at,resolved_at,due_date,category_id,zone_id,building_id,floor_id,department_id,location_note';
const inPeriod = (cols: string, r: Period) => () => sb.from('incidents').select(cols).gte('created_at', r.start.toISOString()).lt('created_at', r.end.toISOString()).order('id');

function summarize(rows: Incident[]) {
  const done = rows.filter(i => !isOpen(i)), withDue = done.filter(i => i.due_date && i.resolved_at);
  const onTime = withDue.filter(i => isoDay(new Date(i.resolved_at!)) <= i.due_date!);
  const hrs = done.filter(i => i.resolved_at && !i.self_handled).map(i => (+new Date(i.resolved_at!) - +new Date(i.created_at)) / 36e5);
  return {
    total: rows.length, done: done.length, self: rows.filter(i => i.self_handled).length, open: rows.length - done.length, overdue: rows.filter(isOverdue).length,
    urgent: rows.filter(i => i.severity === 'urgent' || i.severity === 'high').length,
    doneRate: rows.length ? done.length / rows.length : null, onTimeRate: withDue.length ? onTime.length / withDue.length : null,
    avgHours: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null,
  };
}
function group(cur: Incident[], prev: Incident[], name: (i: Incident) => string): GroupRow[] {
  const m = new Map<string, GroupRow>();
  for (const [rows, k] of [[cur, 'cur'], [prev, 'prev']] as const) for (const i of rows) { const n = name(i), o = m.get(n) || { name: n, cur: 0, prev: 0 }; o[k]++; m.set(n, o); }
  return [...m.values()].sort((a, b) => b.cur - a.cur || b.prev - a.prev);
}

const DAY = 864e5, HOUR = 36e5;
/** Số cộng dồn theo từng ngày của kỳ; dừng ở hôm nay nếu kỳ chưa hết */
function cumulative(rows: Incident[], p: Period): number[] {
  const days = Math.round((+p.end - +p.start) / DAY), upto = Math.min(days, Math.floor((Date.now() - +p.start) / DAY) + 1), out = new Array<number>(Math.max(0, upto)).fill(0);
  for (const i of rows) { const k = Math.floor((+new Date(i.created_at) - +p.start) / DAY); if (k >= 0 && k < out.length) out[k]++; }
  for (let k = 1; k < out.length; k++) out[k] += out[k - 1];
  return out;
}
export const SPANS = ['< 4 giờ', '4–24 giờ', '1–3 ngày', '> 3 ngày'];
function spans(rows: Incident[]) {
  const out = [0, 0, 0, 0];
  for (const i of rows) if (i.resolved_at && !isOpen(i)) { const h = (+new Date(i.resolved_at) - +new Date(i.created_at)) / HOUR; out[h < 4 ? 0 : h < 24 ? 1 : h < 72 ? 2 : 3]++; }
  return out;
}
export interface Matrix { rows: string[]; cols: string[]; n: number[][]; short?: string[] } // short: tên cột viết gọn
/** Bảng đếm 2 chiều, hàng và cột nhiều nhất đứng trước; nhiều quá thì gộp phần còn lại vào "Khác" */
export function matrix<T>(list: T[], row: (x: T) => string, col: (x: T) => string): Matrix {
  const rank = (f: (x: T) => string) => { const m = new Map<string, number>(); for (const x of list) m.set(f(x), (m.get(f(x)) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  const top = (all: string[], max: number) => all.length > max ? [...all.slice(0, max - 1), 'Khác'] : all;
  const rows = top(rank(row), 7), cols = top(rank(col), 8), at = (list: string[], name: string) => { const k = list.indexOf(name); return k < 0 ? list.length - 1 : k; };
  const n = rows.map(() => cols.map(() => 0));
  for (const x of list) n[at(rows, row(x))][at(cols, col(x))]++;
  return { rows, cols, n };
}
const WEEK = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'], HOURS = Array.from({ length: 8 }, (_, k) => `${k * 3}–${k * 3 + 3}h`);
function byHour(rows: Incident[]): Matrix {
  const n = WEEK.map(() => HOURS.map(() => 0));
  for (const i of rows) { const d = new Date(i.created_at); n[(d.getDay() + 6) % 7][Math.floor(d.getHours() / 3)]++; }
  return { rows: WEEK, cols: HOURS, n, short: HOURS.map((_, k) => `${k * 3}h`) };
}

/** Giữ các nhóm nhiều nhất, gộp phần còn lại, để biểu đồ luôn vừa khung */
export function topRows(rows: GroupRow[], max = 6): GroupRow[] {
  if (rows.length <= max) return rows;
  const rest = rows.slice(max - 1), sum = (k: 'cur' | 'prev') => rest.reduce((a, r) => a + r[k], 0);
  return [...rows.slice(0, max - 1), { name: `${rest.length} nhóm khác`, cur: sum('cur'), prev: sum('prev') }];
}

export async function reportData(loc: Locations, type: PeriodType, value: string, compare: 'prev' | 'year') {
  const cur = periodRange(type, value), prev = compare === 'year' ? periodRange(type, value, -1) : periodRange(type, value, 0, -1);
  const y: Period = { start: new Date(cur.end.getFullYear(), cur.end.getMonth() - 12, 1), end: cur.end, label: '' };
  const [a, b, t, f] = await Promise.all([fetchAll<Incident>(inPeriod(FIELDS, cur)), fetchAll<Incident>(inPeriod(FIELDS, prev)), fetchAll<{ created_at: string }>(inPeriod('id,created_at', y)),
    fetchAll<{ resolved_at: string }>(() => sb.from('incidents').select('id,resolved_at').gte('resolved_at', y.start.toISOString()).lt('resolved_at', y.end.toISOString()).order('id'))]);
  const trend = Array.from({ length: 12 }, (_, k) => {
    const s = new Date(y.start.getFullYear(), y.start.getMonth() + k, 1), e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
    return { name: `${s.getMonth() + 1}/${String(s.getFullYear()).slice(2)}`, n: t.filter(x => new Date(x.created_at) >= s && new Date(x.created_at) < e).length, fixed: f.filter(x => new Date(x.resolved_at) >= s && new Date(x.resolved_at) < e).length };
  });
  const find = (list: { id: number; name: string }[], id: number | null) => list.find(x => x.id === id)?.name;
  const nameOf = (list: { id: number; name: string }[], id: number | null) => id == null ? '(Chưa rõ)' : find(list, id) || '(Đã xóa)';
  const by = (key: 'category_id' | 'zone_id' | 'department_id', list: { id: number; name: string }[]) => group(a, b, i => nameOf(list, i[key]));
  // Bất thường lặp lại: cùng loại + cùng vị trí, từ 2 lần trở lên
  const rep = new Map<string, Incident[]>();
  for (const i of a) { const k = [i.category_id, i.zone_id, i.building_id, i.floor_id].join('|'); rep.set(k, [...(rep.get(k) || []), i]); }
  const repeats = [...rep.values()].filter(x => x.length >= 2).sort((x, z) => z.length - x.length).slice(0, 10).map(x => ({
    n: x.length, category: find(loc.categories, x[0].category_id) || '(Chưa rõ loại)',
    where: [find(loc.zones, x[0].zone_id), find(loc.buildings, x[0].building_id), find(loc.floors, x[0].floor_id)].filter(Boolean).join(' › ') || 'Chưa rõ',
    titles: [...new Set(x.map(i => i.title))].slice(0, 3).join('; '),
  }));
  // Kỳ đang chạy dở: thêm số của kỳ trước tính đến cùng thời điểm, để so cho công bằng
  const running = Date.now() < +cur.end && Date.now() > +cur.start;
  const same = running ? b.filter(i => +new Date(i.created_at) - +prev.start <= Date.now() - +cur.start).length : null;
  return { cur, prev, same, line: { cur: cumulative(a, cur), prev: cumulative(b, prev) }, spans: { cur: spans(a), prev: spans(b) }, hours: byHour(a),
    heat: matrix(a, i => nameOf(loc.zones, i.zone_id), i => nameOf(loc.categories, i.category_id)), A: summarize(a), B: summarize(b), trend, repeats, byCat: by('category_id', loc.categories), byZone: by('zone_id', loc.zones), byDept: by('department_id', loc.departments), bySev: group(a, b, i => SEVERITY[i.severity as Severity]) };
}
export type ReportData = Awaited<ReturnType<typeof reportData>>;

export const pct = (x: number | null) => x == null ? '–' : Math.round(x * 100) + '%';
export const hoursText = (h: number | null) => h == null ? '–' : h < 1 ? Math.round(h * 60) + ' phút' : h < 24 ? h.toFixed(1) + ' giờ' : (h / 24).toFixed(1) + ' ngày';

/** Nhận xét tự động. Mỗi câu là các đoạn [chữ, in đậm?] */
export function remarks(R: ReportData): [string, boolean?][][] {
  const { A, B, cur, prev, byCat, byZone, repeats } = R, out: [string, boolean?][][] = [];
  const same = R.same ?? B.total, d = A.total - same, when = R.same != null ? `cùng thời điểm của ${prev.label.toLowerCase()} (${same} vụ)` : prev.label.toLowerCase();
  out.push([[B.total ? `Tổng số ${d ? `${d > 0 ? 'tăng' : 'giảm'} ${Math.abs(d)} vụ${same ? ` (${Math.round(Math.abs(d) / same * 100)}%)` : ''}` : 'không đổi'} so với ${when}.` : `${prev.label} chưa có dữ liệu để so sánh với ${cur.label.toLowerCase()}.`]]);
  const diff = byCat.map(x => ({ name: x.name, d: x.cur - x.prev })).sort((x, y) => y.d - x.d), up = diff[0], down = diff[diff.length - 1];
  const upText: [string, boolean?][] = up?.d > 0 ? [['Loại tăng nhiều nhất: '], [up.name, true], [` (+${up.d})`]] : [], downText: [string, boolean?][] = down?.d < 0 ? [[up?.d > 0 ? ', giảm nhiều nhất: ' : 'Loại giảm nhiều nhất: '], [down.name, true], [` (${down.d})`]] : [];
  if (upText.length || downText.length) out.push([...upText, ...downText, ['.']]);
  if (byZone[0]?.cur) out.push([['Khu có nhiều bất thường nhất: '], [byZone[0].name, true], [` (${byZone[0].cur} vụ).`]]);
  if (A.doneRate != null) out.push([['Tỉ lệ đã cải thiện: '], [pct(A.doneRate), true], ...(A.onTimeRate != null ? [[', đúng hạn: '], [pct(A.onTimeRate), true]] as [string, boolean?][] : []), ['.']]);
  if (A.open) out.push([['Còn '], [String(A.open), true], [' bất thường chưa cải thiện xong'], ...(A.overdue ? [[', trong đó '], [String(A.overdue), true], [' đã quá hạn']] as [string, boolean?][] : []), ['.']]);
  if (repeats.length) out.push([['Có '], [String(repeats.length), true], [' điểm lặp lại, nhiều nhất: '], [`${repeats[0].category}, ${repeats[0].where}`, true], [` (${repeats[0].n} lần).`]]);
  return out;
}

// ---------- Xuất file ----------
type Sheet = [string, (string | number | null)[][]];
function summarySheets(R: ReportData): Sheet[] {
  const { A, B } = R, g = (title: string, rs: GroupRow[]) => [[title, R.cur.label, R.prev.label, 'Chênh lệch'], ...rs.map(r => [r.name, r.cur, r.prev, r.cur - r.prev])];
  const n = (label: string, k: 'total' | 'done' | 'self' | 'open' | 'overdue' | 'urgent') => [label, A[k], B[k], A[k] - B[k]];
  return [
    ['Tổng kết', [['BÁO CÁO TỔNG KẾT BẤT THƯỜNG', R.cur.label], ['Đơn vị', CONFIG.orgName], ['So sánh với', R.prev.label], [], ['Chỉ tiêu', R.cur.label, R.prev.label, 'Chênh lệch'],
      n('Tổng số bất thường', 'total'), n('Đã cải thiện', 'done'), n('Tự cải thiện tại chỗ', 'self'), n('Còn tồn', 'open'), n('Quá hạn', 'overdue'), n('Mức Cao + Khẩn cấp', 'urgent'),
      ['Tỉ lệ cải thiện', pct(A.doneRate), pct(B.doneRate)], ['Tỉ lệ đúng hạn', pct(A.onTimeRate), pct(B.onTimeRate)], ['Thời gian cải thiện trung bình', hoursText(A.avgHours), hoursText(B.avgHours)],
      [], ['Nhận xét'], ...remarks(R).map(x => [x.map(p => p[0]).join('')])]],
    ['Theo loại', g('Loại', R.byCat)], ['Theo khu', g('Khu', R.byZone)], ['Theo bộ phận', g('Bộ phận', R.byDept)], ['Theo mức độ', g('Mức độ', R.bySev)],
    ['12 tháng', [['Tháng', 'Phát hiện', 'Cải thiện xong'], ...R.trend.map(t => [t.name, t.n, t.fixed])]],
    ['Thời gian xử lý', [['Thời gian', R.cur.label, R.prev.label], ...SPANS.map((s, k) => [s, R.spans.cur[k], R.spans.prev[k]])]],
    ['Khu và loại', [['Khu', ...R.heat.cols], ...R.heat.rows.map((r, k) => [r, ...R.heat.n[k]])]],
    ['Lặp lại', [['Số lần', 'Loại', 'Vị trí', 'Nội dung'], ...R.repeats.map(r => [r.n, r.category, r.where, r.titles])]],
  ];
}
async function workbook(sheets: Sheet[]) {
  const XLSX = await import('xlsx'), wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}
function download(data: BlobPart, name: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([data])); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
}
export const exportSummary = async (R: ReportData) => download(await workbook(summarySheets(R)), `tong-ket-${R.cur.label.replace(/[ /]/g, '-')}.xlsx`);

/** File .zip của một tháng: Excel chi tiết + tổng kết + toàn bộ ảnh. Báo lỗi nếu có ảnh không tải được. */
export async function exportMonth(loc: Locations, value: string, log: (t: string) => void) {
  const r = periodRange('month', value);
  log('Đang lấy dữ liệu...');
  const rows = (await fetchAll(inPeriod(INC_COLS + ', updates(note, status_to, created_at, user:profiles(full_name))', r))).map(norm);
  const R = await reportData(loc, 'month', value, 'prev');
  const JSZip = (await import('jszip')).default, zip = new JSZip(), folder = zip.folder('anh')!;
  const all = rows.flatMap(i => i.photos.map(p => p.path));
  await loadUrls(all);
  let done = 0, failed = 0;
  const detail: Sheet[1] = [['Mã', 'Thời gian phát hiện', 'Loại', 'Nội dung', 'Mô tả', 'Khu', 'Tòa', 'Tầng', 'Vị trí cụ thể', 'Bộ phận phụ trách', 'Mức độ', 'Trạng thái', 'Người phát hiện', 'Mã NV', 'Tự cải thiện', 'Người cải thiện', 'Yêu cầu cải thiện', 'Hạn', 'Hoàn thành lúc', 'Quá trình', 'Ảnh trước', 'Ảnh sau']];
  for (const i of rows) {
    const save = async (paths: string[], kind: string) => {
      const names: string[] = [];
      for (const [k, p] of paths.entries()) {
        const name = `${i.id}-${kind}-${k + 1}.jpg`;
        try { const res = await fetch(fullUrl(p)); if (!res.ok) throw 0; folder.file(name, await res.blob()); names.push(name); } catch { failed++; }
        log(`Đang tải ảnh ${++done}/${all.length}...`);
      }
      return names.join(', ');
    };
    const before = await save(i.before, 'truoc'), after = await save(i.after, 'sau');
    await save(i.photos.filter(p => p.phase === 'progress').map(p => p.path), 'tien-do');
    const steps = (i.updates as any[]).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)).map(u => `${fmtTime(u.created_at)} ${u.user?.full_name || ''}: ${u.note || ''}${u.status_to ? ` [${STATUS[u.status_to as Status]}]` : ''}`).join('\n');
    detail.push([i.id, fmtTime(i.created_at), i.category_name || '', i.title, i.description || '', i.zone_name || '', i.building_name || '', i.floor_name || '', i.location_note || '', i.department_name || '', SEVERITY[i.severity], STATUS[i.status],
      i.reporter_name || '', i.reporter_code || '', i.self_handled ? 'Có' : '', i.assignee_names, i.improve_note || '', fmtDate(i.due_date), fmtTime(i.resolved_at), steps, i.photos_purged ? '(ảnh đã xóa sau lần xuất trước)' : before, after]);
  }
  if (failed) throw new Error(`${failed} ảnh chưa tải được. Kiểm tra mạng rồi bấm Tải báo cáo lại.`);
  zip.file(`bao-cao-${value}.xlsx`, await workbook([['Chi tiết', detail], ...summarySheets(R)]));
  log('Đang nén file...');
  download(await zip.generateAsync({ type: 'blob' }), `bao-cao-bat-thuong-${value}.zip`);
  return { label: r.label, incidents: rows.length, photos: done };
}
/** Các việc đã xong trong tháng còn giữ ảnh */
export const purgeable = (r: Period) => fetchAll<{ id: number; photos: { path: string }[] }>(() => sb.from('incidents').select('id, photos(path)').in('status', ['resolved', 'closed']).eq('photos_purged', false)
  .gte('created_at', r.start.toISOString()).lt('created_at', r.end.toISOString()).order('id'));
