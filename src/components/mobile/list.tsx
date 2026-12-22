'use client';
import { Image as ImageIcon, Inbox } from 'lucide-react';
import { useState } from 'react';
import { db } from '@/lib/db';
import { FILTERS, isOverdue, locText, timeAgo } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import { thumbUrl } from '@/lib/photos';
import type { Counts, Incident } from '@/lib/types';
import { Blank, Code, SeverityMark, StatusBadge } from '../ui';

const SUMMARY: [keyof Counts, string][] = [['new', 'Chờ cải thiện'], ['in_progress', 'Đang cải thiện'], ['overdue', 'Quá hạn']];

export function IncidentList({ mine, status, setStatus }: { mine?: boolean; status: string; setStatus: (s: string) => void }) {
  const [who, setWho] = useState<'assigned' | 'reported'>('assigned');
  const filter = `${status}/${who}`;
  const [res] = useLoad(async () => ({ filter, rows: await db.incidents({ status, mine: mine ? who : undefined, limit: 100 }) }), [filter, mine]);
  const [counts] = useLoad(async () => mine ? null : db.counts(), [mine]);
  const rows = res?.filter === filter ? res.rows : null;
  return <>
    {!mine && <div className="sum">{SUMMARY.map(([k, t]) => <button key={k} className={k === 'overdue' && counts?.overdue ? 'hot' : ''} onClick={() => setStatus(k)}><b>{counts?.[k] ?? '–'}</b><span>{t}</span></button>)}</div>}
    <div className="stabs">{Object.entries(FILTERS).map(([k, t]) => <button key={k} className={status === k ? 'on' : ''} ref={el => { if (el && status === k) el.parentElement!.scrollLeft = el.offsetLeft - 60; }} onClick={() => setStatus(k)}>{t}</button>)}</div>
    {mine && <div className="mseg"><div className="seg2"><button className={who === 'assigned' ? 'on' : ''} onClick={() => setWho('assigned')}>Được giao cho tôi</button><button className={who === 'reported' ? 'on' : ''} onClick={() => setWho('reported')}>Tôi phát hiện</button></div></div>}
    {!rows ? <p className="muted pad">Đang tải...</p>
      : rows.length ? <div className="list">{rows.map(i => <Card key={i.id} i={i} />)}</div>
      : <Blank icon={Inbox}>{mine ? 'Không có việc nào ở mục này.' : 'Chưa có bất thường nào ở mục này.'}</Blank>}
  </>;
}
function Card({ i }: { i: Incident }) {
  const thumb = thumbUrl(i.thumb);
  return <a className="card" href={`#i/${i.id}`}>
    {thumb ? <img src={thumb} alt="" loading="lazy" /> : <div className="noimg"><ImageIcon className="ic" /></div>}
    <div className="ci"><div className="meta"><Code id={i.id} /><span>{timeAgo(i.created_at)}</span></div><h4>{i.title}</h4><div className="loc">{locText(i) || 'Chưa rõ vị trí'}</div>
      <div className="row"><StatusBadge s={i.status} />{(i.severity === 'high' || i.severity === 'urgent') && <SeverityMark s={i.severity} />}{isOverdue(i) && <span className="late">Quá hạn</span>}</div></div></a>;
}
