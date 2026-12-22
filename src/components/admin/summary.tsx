'use client';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CONFIG, DEMO } from '@/lib/config';
import { errText, fmtDate, isoMonth, SEVERITY } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import { exportSummary, hoursText, pct, periodRange, remarks, reportData, SPANS, type GroupRow, type PeriodType, type ReportData } from '@/lib/report';
import { toast } from '../overlays';
import { useSession } from '../session';
import { PageHead, Panel, Skeleton } from '../ui';
import { CompareLine, Delta, Heat, HeatScale, Legend, PairBars, PairColumns, Segments } from './charts';

const TYPES: [PeriodType, string][] = [['month', 'Tháng'], ['quarter', 'Quý'], ['year', 'Năm']];
const valueOf = (type: PeriodType, d: Date) => type === 'month' ? isoMonth(d) : type === 'quarter' ? `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}` : String(d.getFullYear());

export function Summary() {
  const { loc } = useSession();
  const [p, setP] = useState(() => ({ type: 'month' as PeriodType, value: valueOf('month', new Date()), cmp: 'prev' as 'prev' | 'year' }));
  const [R] = useLoad(() => reportData(loc, p.type, p.value, p.cmp), [p], `report/${p.type}/${p.value}/${p.cmp}`);
  const period = periodRange(p.type, p.value), last = period.end > new Date();
  const move = (n: number) => setP({ ...p, value: valueOf(p.type, periodRange(p.type, p.value, 0, n).start) });
  const excel = () => { if (DEMO) return toast('Bản xem thử: tải file chạy ở bản chính thức'); if (R) exportSummary(R).catch(e => toast(errText(e), true)); };
  return <>
    <PageHead title="Tổng kết và so sánh"><button className="btn" onClick={excel}><Download className="ic" />Xuất Excel</button><button className="btn primary" onClick={() => DEMO ? toast('Bản xem thử: in được ở bản chính thức') : print()}><Printer className="ic" />In / Lưu PDF</button></PageHead>
    <div className="band"><div className="bandbar noprint">
      <div className="dseg" role="group" aria-label="Loại kỳ">{TYPES.map(([k, t]) => <button key={k} className={p.type === k ? 'on' : ''} aria-pressed={p.type === k} onClick={() => setP({ ...p, type: k, value: valueOf(k, new Date()) })}>{t}</button>)}</div>
      <div className="step"><button aria-label="Kỳ trước đó" onClick={() => move(-1)}><ChevronLeft className="ic" /></button><b>{period.label}</b><button aria-label="Kỳ sau" disabled={last} onClick={() => move(1)}><ChevronRight className="ic" /></button></div>
      <div className="dseg" role="group" aria-label="So sánh với"><button className={p.cmp === 'prev' ? 'on' : ''} aria-pressed={p.cmp === 'prev'} onClick={() => setP({ ...p, cmp: 'prev' })}>So kỳ liền trước</button><button className={p.cmp === 'year' ? 'on' : ''} aria-pressed={p.cmp === 'year'} onClick={() => setP({ ...p, cmp: 'year' })}>So cùng kỳ năm trước</button></div></div>
      {R ? <Hero R={R} /> : <div className="herowait" />}</div>
    {R ? <Report R={R} /> : <Skeleton rows={6} />}
  </>;
}

function Hero({ R }: { R: ReportData }) {
  const { A, B } = R;
  return <div className="hero"><div>
    <div className="rhead"><h2>Báo cáo tổng kết bất thường: {R.cur.label.toLowerCase()}</h2><p>{CONFIG.orgName} · So với {R.prev.label.toLowerCase()} · Lập ngày {fmtDate(new Date())}</p></div>
    <div className="big"><b>{A.total}</b><div>bất thường<br /><Delta cur={A.total} prev={R.same ?? B.total} /></div></div>
    <p className="cmp">{R.same != null ? <>Đến cùng thời điểm này, {R.prev.label.toLowerCase()} có {R.same}. Cả kỳ có {B.total}.</> : <>{R.prev.label} có {B.total}.</>}</p></div>
    <div><div className="chead"><b>Số bất thường cộng dồn theo ngày</b><Legend items={[['cur', R.cur.label], ['prev', R.prev.label]]} /></div>
      <CompareLine cur={R.line.cur} prev={R.line.prev} curLabel={R.cur.label} prevLabel={R.prev.label} start={R.cur.start} /></div></div>;
}

/** Ô chỉ tiêu: thanh là kỳ này, vạch đứng là mức của kỳ trước */
function Gauge({ label, value, before, a, b, max, children }: { label: string; value: ReactNode; before: ReactNode; a: number | null; b: number | null; max?: number; children?: ReactNode }) {
  const top = max ?? Math.max(1e-9, a ?? 0, b ?? 0) * 1.15, w = (n: number | null) => `${Math.min(100, (n ?? 0) / top * 100)}%`;
  return <div className="kc"><small>{label}</small><b>{value}</b><div className="tk"><i style={{ width: w(a) }} />{b != null && <u style={{ left: w(b) }} />}</div><div className="kf"><span>Kỳ trước: {before}</span>{children}</div></div>;
}

function Report({ R }: { R: ReportData }) {
  const { A, B } = R, cur = R.cur.label, prev = R.prev.label;
  const n = (label: string, k: 'done' | 'self' | 'open' | 'urgent' | 'overdue', lower = true) => <Gauge label={label} value={A[k]} before={B[k]} a={A[k]} b={B[k]}><Delta cur={A[k]} prev={B[k]} lowerIsBetter={lower} /></Gauge>;
  const rate = (label: string, a: number | null, b: number | null) => <Gauge label={label} value={pct(a)} before={pct(b)} a={a} b={b} max={1}><Delta cur={a} prev={b} lowerIsBetter={false} points /></Gauge>;
  const bars = (title: string, rows: GroupRow[]) => <Panel title={title}><PairBars rows={rows} cur={cur} prev={prev} /></Panel>;
  const sev = (k: 'cur' | 'prev') => Object.entries(SEVERITY).map(([s, name]) => [`sv-${s}`, name, R.bySev.find(x => x.name === name)?.[k] ?? 0] as [string, string, number]);
  return <>
    <div className="kgrid">{rate('Tỉ lệ đã cải thiện', A.doneRate, B.doneRate)}{rate('Cải thiện đúng hạn', A.onTimeRate, B.onTimeRate)}
      <Gauge label="Thời gian cải thiện trung bình" value={hoursText(A.avgHours)} before={hoursText(B.avgHours)} a={A.avgHours} b={B.avgHours}>{A.avgHours != null && !!B.avgHours && <span className={`dl ${A.avgHours <= B.avgHours ? 'good' : 'bad'}`}>{A.avgHours <= B.avgHours ? '▼ nhanh hơn' : '▲ chậm hơn'} {Math.round(Math.abs(A.avgHours - B.avgHours) / B.avgHours * 100)}%</span>}</Gauge>
      {n('Còn tồn', 'open')}{n('Đang quá hạn', 'overdue')}{n('Mức cao và khẩn cấp', 'urgent')}{n('Đã cải thiện', 'done', false)}{n('Tự cải thiện tại chỗ', 'self', false)}</div>
    <Panel title="Nhận xét"><ul className="rm">{remarks(R).map((parts, k) => <li key={k}>{parts.map(([t, bold], x) => bold ? <b key={x}>{t}</b> : t)}</li>)}</ul></Panel>
    <div className="cols">{bars('Theo loại bất thường', R.byCat)}{bars('Theo khu', R.byZone)}</div>
    <div className="cols">{bars('Theo bộ phận phụ trách', R.byDept)}<Panel title="Cơ cấu mức độ"><div className="mix"><b>{cur}</b><Segments parts={sev('cur')} /><b>{prev}</b><Segments parts={sev('prev')} /></div></Panel></div>
    <div className="cols"><Panel title="Điểm nóng: khu và loại" right={<HeatScale />}><Heat data={R.heat} /></Panel>
      <Panel title="Thời điểm phát hiện trong tuần" right={<HeatScale />}><Heat data={R.hours} numbers={false} /></Panel></div>
    <div className="cols"><Panel title="12 tháng: phát hiện và cải thiện xong"><PairColumns data={R.trend.map(t => ({ name: t.name, a: t.n, b: t.fixed }))} a={['found', 'Phát hiện']} b={['cur', 'Cải thiện xong']} tip="Tháng " /></Panel>
      <Panel title="Mất bao lâu để cải thiện xong"><PairColumns data={SPANS.map((name, k) => ({ name, a: R.spans.cur[k], b: R.spans.prev[k] }))} a={['cur', cur]} b={['prev', prev]} /></Panel></div>
    <div className="one"><Panel title="Điểm lặp lại (cùng loại, cùng vị trí)" flush><div className="tw"><table className="tbl"><thead><tr><th>Số lần</th><th>Loại và vị trí</th><th>Nội dung</th></tr></thead>
        <tbody>{R.repeats.map(r => <tr key={r.category + r.where}><td><b>{r.n}</b></td><td>{r.category}<small>{r.where}</small></td><td>{r.titles}</td></tr>)}{!R.repeats.length && <tr><td colSpan={3} className="none">Không có điểm lặp lại</td></tr>}</tbody></table></div></Panel></div>
  </>;
}
