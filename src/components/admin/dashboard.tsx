'use client';
import { RotateCcw } from 'lucide-react';
import { useEffect } from 'react';
import { db } from '@/lib/db';
import { dueText, fmtDate, isoDay, isOverdue, locText, personName, STATUS } from '@/lib/format';
import { go, useLoad } from '@/lib/hooks';
import { matrix } from '@/lib/report';
import type { Counts, Incident } from '@/lib/types';
import { Code, PageHead, Panel, SeverityMark, Skeleton, StatusBadge } from '../ui';
import { Heat, HeatScale, Legend, PairColumns, Segments } from './charts';
import { IncidentDrawer } from './drawer';

export const DueCell = ({ i }: { i: Incident }) => i.due_date
  ? <><span className={`num ${isOverdue(i) ? 'late' : ''}`}>{fmtDate(i.due_date)}</span>{(i.status === 'new' || i.status === 'in_progress') && <small className={isOverdue(i) ? 'late' : ''}>{dueText(i.due_date)}</small>}</> : <span className="muted">–</span>;

async function load() {
  const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 13);
  const [counts, a, b, found, fixed] = await Promise.all([db.counts(), db.incidents({ status: 'new' }), db.incidents({ status: 'in_progress' }), db.since('created_at', from), db.since('resolved_at', from)]);
  const days = Array.from({ length: 14 }, (_, k) => {
    const d = new Date(from); d.setDate(d.getDate() + k);
    const n = (list: string[]) => list.filter(t => isoDay(new Date(t)) === isoDay(d)).length;
    return { name: `${d.getDate()}/${d.getMonth() + 1}`, a: n(found), b: n(fixed) };
  });
  const open = [...a, ...b].sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999') || y.id - x.id);
  return { counts, open, days, found: found.length, fixed: fixed.length, at: Date.now() };
}

/** Ai đang giữ bao nhiêu việc, phần quá hạn tô đỏ */
function Holders({ open }: { open: Incident[] }) {
  const m = new Map<string, { late: number; rest: number }>();
  for (const i of open) for (const name of i.assignees.length ? i.assignees.map(personName) : ['Chưa giao']) { const o = m.get(name) || { late: 0, rest: 0 }; o[isOverdue(i) ? 'late' : 'rest']++; m.set(name, o); }
  const rows = [...m].map(([name, o]) => ({ name, ...o, total: o.late + o.rest })).sort((x, y) => y.total - x.total).slice(0, 8), max = Math.max(1, ...rows.map(r => r.total));
  if (!rows.length) return <p className="muted">Không có việc tồn.</p>;
  return <>{rows.map(r => <div key={r.name} className="zrow" data-tip={`${r.name}\nQuá hạn: ${r.late}\nCòn trong hạn: ${r.rest}`}><span>{r.name}</span>
    <div className="zb">{r.late > 0 && <i className="over" style={{ width: `${r.late / max * 100}%` }} />}{r.rest > 0 && <i className="cur" style={{ width: `${r.rest / max * 100}%` }} />}</div><b>{r.total}</b></div>)}</>;
}

export function Dashboard({ openId, onStatus }: { openId?: string; onStatus: (s: string) => void }) {
  const [d, reload] = useLoad(load, [], 'dash');
  // Tự cập nhật mỗi 2 phút và khi quay lại trang, không cần bấm Làm mới
  useEffect(() => {
    const f = () => { if (!document.hidden) reload(); }, t = setInterval(f, 120e3);
    document.addEventListener('visibilitychange', f); return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, [reload]);
  if (!d) return <><PageHead title="Tổng quan" /><div className="band"><div className="herowait" /></div><Skeleton rows={6} /></>;
  const { counts: c, open } = d, total = c.new + c.in_progress, at = new Date(d.at);
  const kpis: [keyof Counts, string, string, string][] = [
    ['overdue', 'Quá hạn', c.overdue ? 'Cần xử lý trước' : 'Không có việc trễ hạn', 'late'], ['new', STATUS.new, 'Chưa ai bắt đầu', 'new'], ['in_progress', STATUS.in_progress, 'Đã có người nhận', 'prog'],
    ['resolved', STATUS.resolved, 'Chờ kiểm tra để đóng', 'done'], ['closed', STATUS.closed, 'Hoàn tất', 'closed']];
  return <>
    <PageHead title="Tổng quan" sub={`Tự cập nhật, lần gần nhất ${at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}, ${fmtDate(at)}`}>
      <button className="btn" onClick={reload}><RotateCcw className="ic" />Làm mới</button><button className="btn primary" onClick={() => { onStatus(''); go('inc'); }}>Xem tất cả bất thường</button></PageHead>
    <div className="band"><div className="hero"><div>
      <div className="big"><b>{total}</b><div>việc đang tồn<br /><span className="cmp">{c.overdue ? `${c.overdue} việc đã quá hạn` : 'Tất cả còn trong hạn'}</span></div></div>
      <Segments parts={[['b-late', 'Quá hạn', c.overdue], ['b-rest', 'Còn trong hạn', Math.max(0, total - c.overdue)]]} /></div>
      <div><div className="chead"><b>14 ngày gần nhất</b></div><PairColumns data={d.days} a={['found', `Phát hiện: ${d.found}`]} b={['cur', `Cải thiện xong: ${d.fixed}`]} height={132} every={2} tip="Ngày " /></div></div>
      <div className="kpis">{kpis.map(([k, label, sub, color]) => <button key={k} className={`k-${color} ${k === 'overdue' && c.overdue ? 'hot' : ''}`} onClick={() => { onStatus(k); go('inc'); }}><span>{label}</span><b>{c[k]}</b><small>{sub}</small></button>)}</div></div>
    <div className="dashg">
      <Panel title={`Việc cần xử lý (${total})`} right={<span className="muted small">Gần hạn nhất ở trên</span>} flush><div className="tw"><table className="tbl">
        <thead><tr><th>Mã</th><th>Nội dung</th><th>Người cải thiện</th><th>Hạn</th><th>Trạng thái</th></tr></thead>
        <tbody>{open.slice(0, 12).map(i => <tr key={i.id} data-id={i.id} onClick={() => go('dash/' + i.id)}><td><Code id={i.id} /></td><td><b>{i.title}</b><small>{locText(i)}</small>{(i.severity === 'high' || i.severity === 'urgent') && <SeverityMark s={i.severity} />}</td><td>{i.assignee_names || <span className="muted">Chưa giao</span>}</td><td><DueCell i={i} /></td><td><StatusBadge s={i.status} /></td></tr>)}
          {!open.length && <tr><td colSpan={5} className="none">Không có việc tồn</td></tr>}</tbody></table></div></Panel>
      <div className="stack">
        <Panel title="Điểm nóng việc tồn" right={<HeatScale />}><Heat data={matrix(open, i => i.zone_name || 'Chưa rõ', i => i.category_name || 'Chưa rõ')} unit="việc tồn" /></Panel>
        <Panel title="Ai đang giữ việc" right={<Legend items={[['over', 'Quá hạn'], ['cur', 'Còn trong hạn']]} />}><Holders open={open} /></Panel></div></div>
    {openId && <IncidentDrawer key={openId} id={openId} onClose={() => go('dash')} onChanged={reload} />}
  </>;
}
