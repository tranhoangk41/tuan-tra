'use client';
import { useEffect, useState } from 'react';
import type { GroupRow } from '@/lib/report';

/** Chú thích khi rê chuột: phần tử nào có data-tip thì hiện (dấu xuống dòng \n để tách dòng) */
export function Tooltip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  useEffect(() => {
    const move = (e: MouseEvent) => { const el = (e.target as Element).closest?.<HTMLElement>('[data-tip]'); setTip(el ? { text: el.dataset.tip!, x: e.clientX, y: e.clientY } : null); };
    document.addEventListener('mousemove', move); return () => document.removeEventListener('mousemove', move);
  }, []);
  if (!tip) return null;
  return <div className="tip" style={{ left: tip.x + 14, top: tip.y + 14, transform: `translate(${tip.x > innerWidth - 220 ? '-110%' : '0'}, ${tip.y > innerHeight - 110 ? '-130%' : '0'})` }}>{tip.text}</div>;
}
export const Legend = ({ items }: { items: [string, string][] }) => <div className="legend">{items.map(([cls, text]) => <span key={cls}><i className={cls} />{text}</span>)}</div>;

/** Chênh lệch so với kỳ trước. lowerIsBetter: giảm là tốt (màu xanh) */
export function Delta({ cur, prev, lowerIsBetter = true }: { cur: number | null; prev: number | null; lowerIsBetter?: boolean }) {
  if (cur == null || prev == null) return null;
  const d = cur - prev;
  if (Math.abs(d) < 1e-9) return <span className="dl eq">= không đổi</span>;
  return <span className={`dl ${(lowerIsBetter ? d < 0 : d > 0) ? 'good' : 'bad'}`}>{d > 0 ? '▲ +' : '▼ '}{Number.isInteger(d) ? d : d.toFixed(1)}{prev ? ` (${d > 0 ? '+' : ''}${Math.round(d / prev * 100)}%)` : ''}</span>;
}
/** Kỳ này (đậm) và kỳ trước (nhạt), kèm bảng số */
export function PairBars({ rows, cur, prev }: { rows: GroupRow[]; cur: string; prev: string }) {
  const max = Math.max(1, ...rows.flatMap(r => [r.cur, r.prev]));
  const bar = (n: number, cls: string) => <i className={cls} style={{ width: `${n / max * 100}%`, visibility: n ? undefined : 'hidden' }} />;
  return <><Legend items={[['cur', cur], ['prev', prev]]} />
    <div className="phead"><span /><span /><b>Kỳ này</b><span>Kỳ trước</span><span>Chênh lệch</span></div>
    {rows.map(r => <div key={r.name} className="pbar" data-tip={`${r.name}\nKỳ này: ${r.cur}\nKỳ trước: ${r.prev}`}><span className="pn">{r.name}</span><div className="pt">{bar(r.cur, 'cur')}{bar(r.prev, 'prev')}</div><b>{r.cur}</b><span className="pv">{r.prev}</span><span><Delta cur={r.cur} prev={r.prev} /></span></div>)}
    {!rows.length && <p className="muted">Chưa có dữ liệu</p>}</>;
}
export function TrendBars({ data }: { data: { name: string; n: number }[] }) {
  const max = Math.max(1, ...data.map(x => x.n));
  return <div className="trend">{data.map((x, k) => <div key={x.name} className="tc" data-tip={`Tháng ${x.name}: ${x.n} bất thường`}>
    <span className="tv">{k === data.length - 1 || (x.n > 0 && x.n === max) ? x.n : ''}</span><div className="bars"><i className="cur" style={{ height: `${x.n / max * 100}%` }} /></div><small>{x.name}</small></div>)}</div>;
}
export function DayBars({ days }: { days: { label: string; found: number; fixed: number }[] }) {
  const max = Math.max(1, ...days.flatMap(d => [d.found, d.fixed]));
  return <div className="trend" style={{ height: 150, gap: 2 }}>{days.map((d, k) => <div key={d.label} className="tc" data-tip={`Ngày ${d.label}\nPhát hiện: ${d.found}\nĐã cải thiện: ${d.fixed}`}>
    <div className="bars" style={{ height: '100%' }}><i className="found" style={{ height: `${d.found / max * 100}%`, maxWidth: 10 }} /><i className="cur" style={{ height: `${d.fixed / max * 100}%`, maxWidth: 10 }} /></div>{k % 3 === 1 && <small>{d.label}</small>}</div>)}</div>;
}
