'use client';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CONFIG, DEMO } from '@/lib/config';
import { errText, fmtDate, isoMonth, SEVERITY } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import { exportSummary, hoursText, pct, periodRange, remarks, reportData, SPANS, topRows, type GroupRow, type PeriodType, type ReportData } from '@/lib/report';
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
  return <div className="onepage">
    <PageHead title="Tổng kết">
      <div className="dseg" role="group" aria-label="Loại kỳ">{TYPES.map(([k, t]) => <button key={k} className={p.type === k ? 'on' : ''} aria-pressed={p.type === k} onClick={() => setP({ ...p, type: k, value: valueOf(k, new Date()) })}>{t}</button>)}</div>
      <div className="step"><button aria-label="Kỳ trước đó" onClick={() => move(-1)}><ChevronLeft className="ic" /></button><b>{period.label}</b><button aria-label="Kỳ sau" disabled={last} onClick={() => move(1)}><ChevronRight className="ic" /></button></div>
      <div className="dseg" role="group" aria-label="So sánh với"><button className={p.cmp === 'prev' ? 'on' : ''} aria-pressed={p.cmp === 'prev'} onClick={() => setP({ ...p, cmp: 'prev' })}>So kỳ trước</button><button className={p.cmp === 'year' ? 'on' : ''} aria-pressed={p.cmp === 'year'} onClick={() => setP({ ...p, cmp: 'year' })}>So năm trước</button></div>
      <span className="grow" /><button className="btn" onClick={excel}><Download className="ic" />Excel</button><button className="btn primary" onClick={() => DEMO ? toast('Bản xem thử: in được ở bản chính thức') : print()}><Printer className="ic" />In 1 trang</button></PageHead>
    <div className="band">{R ? <Hero R={R} /> : <div className="herowait" />}</div>
    {R ? <Report R={R} /> : <Skeleton rows={6} />}
  </div>;
}

function Hero({ R }: { R: ReportData }) {
  const { A, B } = R, prev = R.prev.label.toLowerCase();
  return <div className="hero"><div>
    <div className="rhead"><h2>Báo cáo tổng kết {R.cur.label.toLowerCase()}</h2><p>{CONFIG.orgName} · Lập ngày {fmtDate(new Date())}</p></div>
    <div className="big"><b>{A.total}</b><div>bất thường<br /><Delta cur={A.total} prev={R.same ?? B.total} /></div></div>
    <p className="cmp">{R.same != null ? <>Cùng thời điểm {prev}: {R.same}. Kỳ này chưa hết, các biểu đồ bên dưới so với cả {prev} ({B.total}).</> : <>{R.prev.label}: {B.total}.</>}</p></div>
    <div className="hl"><div className="chead"><b>Cộng dồn theo ngày</b><Legend items={[['cur', R.cur.label], ['prev', R.prev.label]]} /></div>
      <CompareLine cur={R.line.cur} prev={R.line.prev} curLabel={R.cur.label} prevLabel={R.prev.label} start={R.cur.start} /></div>
    <div><div className="chead"><b>Nhận xét</b></div><ul className="rm">{remarks(R).map((parts, k) => <li key={k}>{parts.map(([t, bold], x) => bold ? <b key={x}>{t}</b> : t)}</li>)}</ul></div></div>;
}

/** Ô chỉ tiêu: thanh là kỳ này, vạch đứng là mức của kỳ trước */
function Gauge({ label, value, before, a, b, max, children }: { label: string; value: ReactNode; before: ReactNode; a: number | null; b: number | null; max?: number; children?: ReactNode }) {
  const top = max ?? Math.max(1e-9, a ?? 0, b ?? 0) * 1.15, w = (n: number | null) => `${Math.min(100, (n ?? 0) / top * 100)}%`;
  return <div className="kc"><small>{label}</small><div className="kf"><b>{value}</b>{children}</div><div className="tk"><i style={{ width: w(a) }} />{b != null && <u style={{ left: w(b) }} />}</div><small>Kỳ trước: {before}</small></div>;
}

function Report({ R }: { R: ReportData }) {
  const { A, B } = R, cur = R.cur.label, prev = R.prev.label;
  const n = (label: string, k: 'done' | 'self' | 'open' | 'urgent' | 'overdue', lower = true) => <Gauge label={label} value={A[k]} before={B[k]} a={A[k]} b={B[k]}><Delta cur={A[k]} prev={B[k]} lowerIsBetter={lower} short /></Gauge>;
  const rate = (label: string, a: number | null, b: number | null) => <Gauge label={label} value={pct(a)} before={pct(b)} a={a} b={b} max={1}><Delta cur={a} prev={b} lowerIsBetter={false} points short /></Gauge>;
  const bars = (title: string, rows: GroupRow[]) => <Panel title={title}><PairBars rows={topRows(rows)} cur={cur} prev={prev} /></Panel>;
  const sev = (k: 'cur' | 'prev') => Object.entries(SEVERITY).map(([s, name]) => [`sv-${s}`, name, R.bySev.find(x => x.name === name)?.[k] ?? 0] as [string, string, number]);
  return <>
    <div className="kgrid">{rate('Đã cải thiện', A.doneRate, B.doneRate)}{rate('Đúng hạn', A.onTimeRate, B.onTimeRate)}
      <Gauge label="Thời gian trung bình" value={hoursText(A.avgHours)} before={hoursText(B.avgHours)} a={A.avgHours} b={B.avgHours}>{A.avgHours != null && !!B.avgHours && <span className={`dl ${A.avgHours <= B.avgHours ? 'good' : 'bad'}`}>{A.avgHours <= B.avgHours ? '▼' : '▲'} {Math.round(Math.abs(A.avgHours - B.avgHours) / B.avgHours * 100)}%</span>}</Gauge>
      {n('Số việc đã xong', 'done', false)}{n('Tự cải thiện', 'self', false)}{n('Còn tồn', 'open')}{n('Đang quá hạn', 'overdue')}{n('Cao và khẩn cấp', 'urgent')}</div>
    <div className="rgrid">
      {bars('Theo loại', R.byCat)}{bars('Theo khu', R.byZone)}{bars('Theo bộ phận', R.byDept)}
      <Panel title="Mức độ"><div className="mix"><b>{cur}</b><Segments parts={sev('cur')} legend={false} /><b>{prev}</b><Segments parts={sev('prev')} legend={false} />
        <div className="mixl">{sev('cur').map(([cls, name, x], k) => <span key={cls}><i className={cls} />{name}<b>{x}</b><small>trước {sev('prev')[k][2]}</small></span>)}</div></div></Panel>
      <Panel title="Điểm nóng: khu và loại" right={<HeatScale />}><Heat data={R.heat} /></Panel>
      <Panel title="Giờ hay phát hiện" right={<HeatScale />}><Heat data={R.hours} numbers={false} /></Panel>
      <Panel title="12 tháng gần nhất"><PairColumns data={R.trend.map(t => ({ name: t.name, a: t.n, b: t.fixed }))} label={x => x.split('/')[0]} a={['found', 'Phát hiện']} b={['cur', 'Cải thiện xong']} tip="Tháng " /></Panel>
      <Panel title="Thời gian cải thiện"><PairColumns data={SPANS.map((name, k) => ({ name, a: R.spans.cur[k], b: R.spans.prev[k] }))} a={['cur', 'Kỳ này']} b={['prev', 'Kỳ trước']} /></Panel></div>
  </>;
}
