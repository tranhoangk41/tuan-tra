'use client';
import { Image as ImageIcon, Inbox } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { db } from '@/lib/db';
import { dueText, FILTERS, isOpen, isOverdue, locText, STATUS, timeAgo } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import type { Counts, Incident, Status } from '@/lib/types';
import { Segments } from '../admin/charts';
import { Blank, Code, Photo, SeverityMark, Skeleton, StatusBadge } from '../ui';

const SUMMARY: [keyof Counts, string][] = [['overdue', 'Quá hạn'], ['new', STATUS.new], ['in_progress', STATUS.in_progress]];
const STEPS = Object.keys(STATUS) as Status[];

export function IncidentList({ mine, status, setStatus, children }: { mine?: boolean; children?: ReactNode; status: string; setStatus: (s: string) => void }) {
  const [who, setWho] = useState<'assigned' | 'reported'>('assigned');
  const filter = `${status}/${who}`;
  // "@": hai danh sách mặc định được giữ trên máy để mở app là thấy ngay
  const [rows] = useLoad(() => db.incidents({ status, mine: mine ? who : undefined, limit: 100 }), [filter, mine], `${filter === '/assigned' ? '@' : ''}${mine ? 'mine' : 'home'}/${filter}`);
  const [counts] = useLoad(async () => mine ? null : db.counts(), [mine], mine ? 'none' : '@counts');
  const total = counts ? counts.new + counts.in_progress : null;
  return <>
    {!mine && <div className="sum"><div className="big"><b>{total ?? '–'}</b><div>việc đang tồn<br /><small>{counts?.overdue ? `${counts.overdue} việc đã quá hạn` : 'Không có việc trễ hạn'}</small></div></div>
      <Segments legend={false} parts={[['b-late', 'Quá hạn', counts?.overdue ?? 0], ['b-rest', 'Còn trong hạn', Math.max(0, (total ?? 0) - (counts?.overdue ?? 0))]]} />
      <div className="sumb">{SUMMARY.map(([k, t]) => <button key={k} className={k === 'overdue' && counts?.overdue ? 'hot' : ''} onClick={() => setStatus(k)}><b>{counts?.[k] ?? '–'}</b><span>{t}</span></button>)}</div></div>}
    {children}
    <div className="stabs">{Object.entries(FILTERS).map(([k, t]) => <button key={k} className={status === k ? 'on' : ''} ref={el => { if (el && status === k) el.parentElement!.scrollLeft = el.offsetLeft - 60; }} onClick={() => setStatus(k)}>{t}</button>)}</div>
    {mine && <div className="mseg"><div className="seg2"><button className={who === 'assigned' ? 'on' : ''} onClick={() => setWho('assigned')}>Được giao cho tôi</button><button className={who === 'reported' ? 'on' : ''} onClick={() => setWho('reported')}>Tôi phát hiện</button></div></div>}
    {!rows ? <Skeleton rows={5} />
      : rows.length ? <div className="list cards">{rows.map(i => <Card key={i.id} i={i} />)}</div>
      : <Blank icon={Inbox}>{mine ? 'Không có việc nào ở mục này.' : 'Chưa có bất thường nào ở mục này.'}</Blank>}
  </>;
}
function Card({ i }: { i: Incident }) {
  const at = STEPS.indexOf(i.status);
  return <a className="card" href={`#i/${i.id}`}>
    <Photo path={i.thumb} className="cimg" none={<div className="cimg"><ImageIcon className="ic" /></div>} />
    <div className="ci"><div className="meta"><Code id={i.id} /><span>{timeAgo(i.created_at)}</span></div><h4>{i.title}</h4><div className="loc">{locText(i) || 'Chưa rõ vị trí'}</div>
      <div className="row"><StatusBadge s={i.status} />{(i.severity === 'high' || i.severity === 'urgent') && <SeverityMark s={i.severity} />}{isOpen(i) && i.due_date && <span className={isOverdue(i) ? 'late' : 'muted'}>{dueText(i.due_date)}</span>}</div>
      <span className="pips" aria-hidden>{STEPS.map((s, k) => <i key={s} className={k <= at ? `p-${i.status}` : ''} />)}</span></div></a>;
}
