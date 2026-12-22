'use client';
// Các biểu đồ, vẽ thẳng bằng HTML/SVG nên không cần thư viện ngoài. Màu lấy từ khối :root trong globals.css.
import { useEffect, useState, type MouseEvent, type TouchEvent } from 'react';
import type { GroupRow, Matrix } from '@/lib/report';

/** Chú thích khi rê chuột: phần tử nào có data-tip thì hiện (dấu xuống dòng \n để tách dòng) */
export function Tooltip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  useEffect(() => {
    const move = (e: globalThis.MouseEvent) => { const el = (e.target as Element).closest?.<HTMLElement>('[data-tip]'); setTip(el ? { text: el.dataset.tip!, x: e.clientX, y: e.clientY } : null); };
    document.addEventListener('mousemove', move); return () => document.removeEventListener('mousemove', move);
  }, []);
  if (!tip) return null;
  return <div className="tip" style={{ left: tip.x + 14, top: tip.y + 14, transform: `translate(${tip.x > innerWidth - 220 ? '-110%' : '0'}, ${tip.y > innerHeight - 110 ? '-130%' : '0'})` }}>{tip.text}</div>;
}
export const Legend = ({ items }: { items: [string, string][] }) => <div className="legend">{items.map(([cls, text]) => <span key={cls}><i className={cls} />{text}</span>)}</div>;

/** Chênh lệch so với kỳ trước. lowerIsBetter: giảm là tốt (màu xanh). points: hai số là tỉ lệ, hiện theo điểm % */
export function Delta({ cur, prev, lowerIsBetter = true, points, short }: { cur: number | null; prev: number | null; lowerIsBetter?: boolean; points?: boolean; short?: boolean }) {
  if (cur == null || prev == null) return null;
  const d = points ? Math.round(cur * 100) - Math.round(prev * 100) : cur - prev;
  if (Math.abs(d) < 1e-9) return <span className="dl eq">{short ? '=' : '= không đổi'}</span>;
  const text = points ? `${Math.abs(d)} điểm${short ? '' : ' %'}` : `${Number.isInteger(d) ? Math.abs(d) : Math.abs(d).toFixed(1)}${prev && !short ? ` (${Math.round(Math.abs(d) / prev * 100)}%)` : ''}`;
  return <span className={`dl ${(lowerIsBetter ? d < 0 : d > 0) ? 'good' : 'bad'}`}>{d > 0 ? '▲' : '▼'} {text}</span>;
}

/** Mốc trên cùng của trục, luôn chia chẵn cho 4 vạch */
const niceMax = (n: number) => { for (let p = 4; ; p *= 10) for (const k of [1, 2, 3, 5, 7.5]) if (k * p >= n && Number.isInteger(k * p / 4)) return k * p; };

/** Đường cộng dồn: kỳ này (đậm, có nền) chồng lên kỳ trước (nét đứt) */
export function CompareLine({ cur, prev, curLabel, prevLabel, start }: { cur: number[]; prev: number[]; curLabel: string; prevLabel: string; start: Date }) {
  const [at, setAt] = useState<number | null>(null);
  const len = Math.max(cur.length, prev.length, 2), max = niceMax(Math.max(1, cur.at(-1) ?? 0, prev.at(-1) ?? 0));
  const X = (k: number) => k / (len - 1) * 100, Y = (n: number) => 100 - n / max * 100;
  const path = (a: number[]) => a.map((n, k) => `${k ? 'L' : 'M'}${X(k).toFixed(2)} ${Y(n).toFixed(2)}`).join('');
  const day = (k: number) => { const d = new Date(start); d.setDate(d.getDate() + k); return d; };
  const long = len > 40, ticks = long ? Array.from({ length: Math.round(len / 30.4) }, (_, k) => { const d = new Date(start.getFullYear(), start.getMonth() + k, 1); return [Math.round((+d - +start) / 864e5), `${len > 100 ? '' : 'Tháng '}${d.getMonth() + 1}`] as const; })
    : [0, 5, 10, 15, 20, 25, 30].filter(k => k < len).map(k => [k, String(k + 1)] as const);
  const point = (e: MouseEvent | TouchEvent) => { const r = e.currentTarget.getBoundingClientRect(), x = 'touches' in e ? e.touches[0].clientX : e.clientX; setAt(Math.max(0, Math.min(len - 1, Math.round((x - r.left) / r.width * (len - 1))))); };
  const dot = (a: number[], k: number, cls: string) => a[k] != null && <i className={`dot ${cls}`} style={{ left: `${X(k)}%`, top: `${Y(a[k])}%` }} />;
  return <div className="lc" role="img" aria-label={`Số cộng dồn: ${curLabel} ${cur.at(-1) ?? 0}, ${prevLabel} ${prev.at(-1) ?? 0}`}>
    <div className="ly">{[1, .75, .5, .25, 0].map(k => <span key={k} style={{ top: `${100 - k * 100}%` }}>{max * k}</span>)}</div>
    <div className="lp" onMouseMove={point} onMouseLeave={() => setAt(null)} onTouchStart={point} onTouchMove={point} onTouchEnd={() => setAt(null)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>{[0, 25, 50, 75, 100].map(y => <path key={y} className="gl" d={`M0 ${y}H100`} />)}
        {cur.length > 1 && <path className="ar" d={`${path(cur)}L${X(cur.length - 1)} 100L0 100Z`} />}<path className="lprev" d={path(prev)} /><path className="lcur" d={path(cur)} /></svg>
      {at == null ? <>{dot(cur, cur.length - 1, 'c')}</> : <><i className="cross" style={{ left: `${X(at)}%` }} />{dot(prev, at, 'p')}{dot(cur, at, 'c')}
        <div className="lt" style={X(at) > 60 ? { right: `${100 - X(at)}%` } : { left: `${X(at)}%` }}><b>{long ? `Đến ngày ${day(at).getDate()}/${day(at).getMonth() + 1}` : `Đến ngày ${at + 1}`}</b><span>{curLabel}: {cur[at] ?? 'chưa tới'}</span><span>{prevLabel}: {prev[at] ?? prev.at(-1) ?? 0}</span></div></>}
      <div className="lx">{ticks.map(([k, t]) => <span key={k} style={{ left: `${X(k)}%` }}>{t}</span>)}</div></div></div>;
}

/** Kỳ này (đậm) và kỳ trước (nhạt), kèm bảng số */
export function PairBars({ rows, cur, prev }: { rows: GroupRow[]; cur: string; prev: string }) {
  const max = Math.max(1, ...rows.flatMap(r => [r.cur, r.prev]));
  const bar = (n: number, cls: string) => <i className={cls} style={{ width: `${n / max * 100}%`, visibility: n ? undefined : 'hidden' }} />;
  return <>
    <div className="phead"><span /><span /><b title={cur}><i className="cur" />Này</b><span title={prev}><i className="prev" />Trước</span><span>Lệch</span></div>
    {rows.map(r => <div key={r.name} className="pbar" data-tip={`${r.name}\n${cur}: ${r.cur}\n${prev}: ${r.prev}`}><span className="pn">{r.name}</span><div className="pt">{bar(r.cur, 'cur')}{bar(r.prev, 'prev')}</div><b>{r.cur}</b><span className="pv">{r.prev}</span><span><Delta cur={r.cur} prev={r.prev} short /></span></div>)}
    {!rows.length && <p className="muted">Chưa có dữ liệu</p>}</>;
}

/** Cột đôi theo thời gian hoặc theo nhóm. a, b: [lớp màu, tên] của hai cột */
export function PairColumns({ data, a, b, height, every = 1, tip = '', label = x => x }: { data: { name: string; a: number; b: number }[]; a: [string, string]; b: [string, string]; height?: number; every?: number; tip?: string; label?: (name: string) => string }) {
  const max = Math.max(1, ...data.flatMap(d => [d.a, d.b])), many = data.length > 8;
  const col = (n: number, cls: string) => <span className="c1">{!many && <b>{n}</b>}<i className={cls} style={{ height: `${n / max * 100}%` }} /></span>;
  return <><Legend items={[a, b]} /><div className="trend" style={{ height }}>{data.map((d, k) => <div key={d.name} className="tc" data-tip={`${tip}${d.name}\n${a[1]}: ${d.a}\n${b[1]}: ${d.b}`}>
    <div className="bars">{col(d.a, a[0])}{col(d.b, b[0])}</div>{k % every === 0 && <small>{label(d.name)}</small>}</div>)}</div></>;
}

/** Bản đồ nhiệt: ô càng đậm càng nhiều. numbers: hiện số trong ô và cột tổng */
export function Heat({ data, unit = 'bất thường', numbers = true }: { data: Matrix; unit?: string; numbers?: boolean }) {
  const max = Math.max(5, ...data.n.flat()), level = (n: number) => n ? Math.max(1, Math.ceil(n / max * 5)) : 0;
  if (!data.rows.length) return <p className="muted">Chưa có dữ liệu</p>;
  return <div className="tw"><table className={`heat ${numbers ? '' : 'plain'}`}><thead><tr><th />{data.cols.map((c, k) => <th key={c} title={c}>{data.short?.[k] ?? c}</th>)}{numbers && <th>Tổng</th>}</tr></thead>
    <tbody>{data.rows.map((r, y) => <tr key={r}><th title={r}>{r}</th>{data.cols.map((c, x) => <td key={c} className={`h${level(data.n[y][x])}`} data-tip={`${r}, ${c}\n${data.n[y][x]} ${unit}`}>{numbers ? data.n[y][x] || '' : <span className="sr">{data.n[y][x]}</span>}</td>)}
      {numbers && <td className="tot">{data.n[y].reduce((a, b) => a + b, 0)}</td>}</tr>)}</tbody></table></div>;
}
export const HeatScale = () => <span className="hscale">Ít{[1, 2, 3, 4, 5].map(k => <i key={k} className={`h${k}`} />)}Nhiều</span>;

/** Một thanh chia phần, VD tồn = quá hạn + chờ + đang làm. parts: [lớp màu, tên, số] */
export function Segments({ parts, legend = true }: { parts: [string, string, number][]; legend?: boolean }) {
  const total = parts.reduce((a, p) => a + p[2], 0);
  return <><div className="segs">{total ? parts.filter(p => p[2]).map(([cls, text, n]) => <i key={cls} className={cls} style={{ flexGrow: n }} data-tip={`${text}: ${n} (${Math.round(n / total * 100)}%)`} />) : <i className="none0" style={{ flexGrow: 1 }} />}</div>
    {legend && <Legend items={parts.map(([cls, text, n]) => [cls, `${text}: ${n}`])} />}</>;
}
