'use client';
import { RotateCcw } from 'lucide-react';
import { db } from '@/lib/db';
import { fmtDate, isoDay, isOverdue, locText, STATUS } from '@/lib/format';
import { go, useLoad } from '@/lib/hooks';
import type { Counts, Incident } from '@/lib/types';
import { Code, PageHead, Panel, StatusBadge } from '../ui';
import { DayBars, Legend } from './charts';
import { IncidentDrawer } from './drawer';

export const DueCell = ({ i }: { i: Incident }) => i.due_date
  ? <><span className={`num ${isOverdue(i) ? 'late' : ''}`}>{fmtDate(i.due_date)}</span>{isOverdue(i) && <small className="late">Quá hạn</small>}</> : <span className="muted">–</span>;

async function load() {
  const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 13);
  const [counts, a, b, found, fixed] = await Promise.all([db.counts(), db.incidents({ status: 'new' }), db.incidents({ status: 'in_progress' }), db.since('created_at', from), db.since('resolved_at', from)]);
  const days = Array.from({ length: 14 }, (_, k) => {
    const d = new Date(from); d.setDate(d.getDate() + k);
    const n = (list: string[]) => list.filter(t => isoDay(new Date(t)) === isoDay(d)).length;
    return { label: `${d.getDate()}/${d.getMonth() + 1}`, found: n(found), fixed: n(fixed) };
  });
  const open = [...a, ...b].sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999') || y.id - x.id);
  return { counts, open, days, found: found.length, fixed: fixed.length, at: new Date() };
}

/** Việc tồn gom theo khu hoặc theo loại, phần quá hạn tô đỏ */
function OpenBars({ open, by }: { open: Incident[]; by: 'zone_name' | 'category_name' }) {
  const m = new Map<string, { late: number; rest: number }>();
  for (const i of open) { const k = i[by] || 'Chưa rõ', o = m.get(k) || { late: 0, rest: 0 }; o[isOverdue(i) ? 'late' : 'rest']++; m.set(k, o); }
  const rows = [...m].map(([name, o]) => ({ name, ...o, total: o.late + o.rest })).sort((x, y) => y.total - x.total).slice(0, 8), max = Math.max(1, ...rows.map(r => r.total));
  if (!rows.length) return <p className="muted">Không có việc tồn.</p>;
  return <>{rows.map(r => <div key={r.name} className="zrow" data-tip={`${r.name}\nQuá hạn: ${r.late}\nCòn trong hạn: ${r.rest}`}><span>{r.name}</span>
    <div className="zb">{r.late > 0 && <i className="over" style={{ width: `${r.late / max * 100}%` }} />}{r.rest > 0 && <i className="cur" style={{ width: `${r.rest / max * 100}%` }} />}</div><b>{r.total}</b></div>)}</>;
}

export function Dashboard({ openId, onStatus }: { openId?: string; onStatus: (s: string) => void }) {
  const [d, reload] = useLoad(load, []);
  if (!d) return <><PageHead title="Tổng quan" /><p className="muted">Đang tải...</p></>;
  const { counts: c, open } = d;
  const kpis: [keyof Counts, string, string, string][] = [
    ['overdue', 'Quá hạn', c.overdue ? 'Cần xử lý trước' : 'Không có việc trễ hạn', 'new'], ['new', STATUS.new, 'Chưa ai bắt đầu', 'new'], ['in_progress', STATUS.in_progress, 'Đã có người nhận', 'prog'],
    ['resolved', STATUS.resolved, 'Chờ kiểm tra để đóng', 'done'], ['closed', STATUS.closed, 'Hoàn tất', 'closed']];
  const legend = <Legend items={[['over', 'Quá hạn'], ['cur', 'Còn trong hạn']]} />;
  return <>
    <PageHead title="Tổng quan" sub={`Cập nhật lúc ${d.at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, ${fmtDate(d.at)}`}>
      <button className="btn" onClick={reload}><RotateCcw className="ic" />Làm mới</button><button className="btn primary" onClick={() => { onStatus(''); go('inc'); }}>Xem tất cả bất thường</button></PageHead>
    <div className="kpis">{kpis.map(([k, label, sub, color]) => <button key={k} className={k === 'overdue' && c.overdue ? 'hot' : ''} style={{ ['--k' as string]: `var(--${color})` }} onClick={() => { onStatus(k); go('inc'); }}><span>{label}</span><b>{c[k]}</b><small>{sub}</small></button>)}</div>
    <div className="dashg">
      <Panel title={`Việc đang tồn (${c.new + c.in_progress})`} right={<span className="muted small">Gần hạn nhất ở trên</span>} flush><div className="tw"><table className="tbl">
        <thead><tr><th>Mã</th><th>Nội dung</th><th>Người cải thiện</th><th>Hạn</th><th>Trạng thái</th></tr></thead>
        <tbody>{open.slice(0, 12).map(i => <tr key={i.id} data-id={i.id} onClick={() => go('dash/' + i.id)}><td><Code id={i.id} /></td><td><b>{i.title}</b><small>{locText(i)}</small></td><td>{i.assignee_names || <span className="muted">Chưa giao</span>}</td><td><DueCell i={i} /></td><td><StatusBadge s={i.status} /></td></tr>)}
          {!open.length && <tr><td colSpan={5} className="none">Không có việc tồn</td></tr>}</tbody></table></div></Panel>
      <div className="stack">
        <Panel title="14 ngày gần nhất"><div style={{ marginBottom: 8 }}><Legend items={[['found', `Phát hiện (${d.found})`], ['cur', `Đã cải thiện (${d.fixed})`]]} /></div><DayBars days={d.days} /></Panel>
        <Panel title="Việc tồn theo khu" right={legend}><OpenBars open={open} by="zone_name" /></Panel>
        <Panel title="Việc tồn theo loại" right={legend}><OpenBars open={open} by="category_name" /></Panel></div></div>
    {openId && <IncidentDrawer key={openId} id={openId} onClose={() => go('dash')} onChanged={reload} />}
  </>;
}
