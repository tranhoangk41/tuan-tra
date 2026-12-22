'use client';
import { Download, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CONFIG, DEMO } from '@/lib/config';
import { errText, fmtDate, isoMonth } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import { exportSummary, hoursText, pct, remarks, reportData, type GroupRow, type PeriodType } from '@/lib/report';
import { toast } from '../overlays';
import { useSession } from '../session';
import { PageHead, Panel } from '../ui';
import { Delta, PairBars, TrendBars } from './charts';

const now = () => { const d = new Date(), y = d.getFullYear(); return { month: isoMonth(d), quarter: `${y}-Q${Math.floor(d.getMonth() / 3) + 1}`, year: String(y) }; };

export function Summary() {
  const { loc } = useSession();
  const [p, setP] = useState(() => ({ type: 'month' as PeriodType, value: now().month, cmp: 'prev' as 'prev' | 'year' }));
  const [R] = useLoad(() => reportData(loc, p.type, p.value, p.cmp), [p]);
  const y = new Date().getFullYear(), setValue = (value: string) => value && setP({ ...p, value });
  const years = [y, y - 1, y - 2, y - 3].map(String), quarters = [y, y - 1, y - 2].flatMap(v => [4, 3, 2, 1].map(q => `${v}-Q${q}`));
  const excel = () => { if (DEMO) return toast('Bản xem thử: tải file chạy ở bản chính thức'); if (R) exportSummary(R).catch(e => toast(errText(e), true)); };
  return <>
    <PageHead title="Tổng kết và so sánh"><button className="btn" onClick={excel}><Download className="ic" />Xuất Excel</button><button className="btn primary" onClick={() => DEMO ? toast('Bản xem thử: in được ở bản chính thức') : print()}><Printer className="ic" />In / Lưu PDF</button></PageHead>
    <div className="panel noprint"><div className="filterbar" style={{ border: 0 }}>
      <select aria-label="Loại kỳ" value={p.type} onChange={e => { const type = e.target.value as PeriodType; setP({ ...p, type, value: now()[type] }); }}><option value="month">Theo tháng</option><option value="quarter">Theo quý</option><option value="year">Theo năm</option></select>
      {p.type === 'month' ? <input type="month" aria-label="Tháng" value={p.value} onChange={e => setValue(e.target.value)} />
        : <select aria-label="Kỳ" value={p.value} onChange={e => setValue(e.target.value)}>{(p.type === 'year' ? years : quarters).map(v => <option key={v}>{v}</option>)}</select>}
      <select aria-label="So sánh với" value={p.cmp} onChange={e => setP({ ...p, cmp: e.target.value as 'prev' | 'year' })}><option value="prev">So với kỳ liền trước</option><option value="year">So với cùng kỳ năm trước</option></select></div></div>
    {!R ? <p className="muted">Đang tính...</p> : <Report R={R} />}
  </>;
}
function Report({ R }: { R: Awaited<ReturnType<typeof reportData>> }) {
  const { A, B } = R;
  const kpi = (label: string, a: ReactNode, b: ReactNode, delta?: ReactNode) => <div className="kc"><small>{label}</small><b>{a}</b><div><span>{R.prev.label}: {b}</span>{delta}</div></div>;
  const n = (label: string, k: 'total' | 'done' | 'self' | 'open' | 'urgent', lower = true) => kpi(label, A[k], B[k], <Delta cur={A[k]} prev={B[k]} lowerIsBetter={lower} />);
  const bars = (title: string, rows: GroupRow[]) => <Panel title={title}><PairBars rows={rows} cur={R.cur.label} prev={R.prev.label} /></Panel>;
  return <>
    <div className="rhead"><h2>Báo cáo tổng kết bất thường: {R.cur.label.toLowerCase()}</h2><p className="muted">{CONFIG.orgName} · So sánh với {R.prev.label} · Lập ngày {fmtDate(new Date())}</p></div>
    <div className="kgrid">{n('Tổng số bất thường', 'total')}{n('Đã cải thiện', 'done', false)}{kpi('Tỉ lệ cải thiện', pct(A.doneRate), pct(B.doneRate))}{n('Tự cải thiện tại chỗ', 'self', false)}
      {n('Còn tồn', 'open')}{n('Mức Cao + Khẩn cấp', 'urgent')}{kpi('Đúng hạn', pct(A.onTimeRate), pct(B.onTimeRate))}{kpi('Thời gian cải thiện TB', hoursText(A.avgHours), hoursText(B.avgHours))}</div>
    <Panel title="Nhận xét"><ul className="rm">{remarks(R).map((parts, k) => <li key={k}>{parts.map(([t, bold], x) => bold ? <b key={x}>{t}</b> : t)}</li>)}</ul></Panel>
    <div className="cols">{bars('Theo loại bất thường', R.byCat)}{bars('Theo khu', R.byZone)}{bars('Theo bộ phận phụ trách', R.byDept)}{bars('Theo mức độ', R.bySev)}</div>
    <div className="cols"><Panel title="Số bất thường 12 tháng gần nhất"><TrendBars data={R.trend} /></Panel>
      <Panel title="Điểm lặp lại (cùng loại, cùng vị trí)" flush><div className="tw"><table className="tbl"><thead><tr><th>Số lần</th><th>Loại và vị trí</th><th>Nội dung</th></tr></thead>
        <tbody>{R.repeats.map(r => <tr key={r.category + r.where}><td><b>{r.n}</b></td><td>{r.category}<small>{r.where}</small></td><td>{r.titles}</td></tr>)}{!R.repeats.length && <tr><td colSpan={3} className="none">Không có điểm lặp lại</td></tr>}</tbody></table></div></Panel></div>
  </>;
}
