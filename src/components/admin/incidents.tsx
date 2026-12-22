'use client';
import { Image as ImageIcon, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { db } from '@/lib/db';
import { FILTERS, fmtTime, locText } from '@/lib/format';
import { go, useLoad } from '@/lib/hooks';
import type { Counts, Incident, IncidentFilter } from '@/lib/types';
import { useSession } from '../session';
import { Code, Options, PageHead, Photo, SeverityMark, StatusBadge } from '../ui';
import { DueCell } from './dashboard';
import { IncidentDrawer } from './drawer';

export function Incidents({ openId, status, setStatus }: { openId?: string; status: string; setStatus: (s: string) => void }) {
  const { loc } = useSession();
  const [f, setF] = useState<IncidentFilter>({}), [text, setText] = useState('');
  useEffect(() => { const t = setTimeout(() => setF(x => (x.q || '') === text ? x : { ...x, q: text }), 300); return () => clearTimeout(t); }, [text]);
  const [counts, reloadCounts] = useLoad(db.counts, [], 'counts');
  const [found, reload] = useLoad(() => db.incidents({ ...f, status }), [f, status], 'inc/' + JSON.stringify({ ...f, status }));
  const last = useRef<Incident[] | null>(null); // giữ danh sách cũ trên màn hình trong lúc lọc
  if (found) last.current = found;
  const rows = found ?? last.current;
  const field = (k: keyof IncidentFilter) => ({ value: String(f[k] ?? ''), onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  return <>
    <PageHead title="Bất thường" sub="Bấm vào một dòng để xem ảnh, giao việc và duyệt đóng" />
    <div className="panel">
      <div className="stabs">{Object.entries(FILTERS).map(([k, t]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t}<b>{counts?.[k as keyof Counts] ?? '–'}</b></button>)}</div>
      <div className="filterbar">
        <div className="search"><Search className="ic" /><input value={text} onChange={e => setText(e.target.value)} placeholder="Tìm nội dung, vị trí" aria-label="Tìm" /></div>
        <select aria-label="Loại" {...field('category_id')}><Options list={loc.categories} empty="Mọi loại" /></select>
        <select aria-label="Khu" {...field('zone_id')}><Options list={loc.zones} empty="Mọi khu" /></select>
        <select aria-label="Bộ phận" {...field('department_id')}><Options list={loc.departments} empty="Mọi bộ phận" /></select>
        <label className="d">Từ<input type="date" {...field('from')} /></label><label className="d">Đến<input type="date" {...field('to')} /></label></div>
      <div className="tw"><table className="tbl wide"><thead><tr><th>Mã</th><th>Ảnh</th><th>Nội dung</th><th>Vị trí</th><th>Mức độ</th><th>Trạng thái</th><th>Người phát hiện</th><th>Người cải thiện</th><th>Hạn</th></tr></thead>
        <tbody>{rows?.map(i => <tr key={i.id} data-id={i.id} onClick={() => go('inc/' + i.id)}><td><Code id={i.id} /></td>
          <td><Photo path={i.thumb} className="mini" none={<span className="mini"><ImageIcon className="ic" /></span>} /></td>
          <td><b>{i.title}</b><small>{i.category_name || 'Chưa phân loại'}</small></td><td>{locText(i)}<small>{i.department_name}</small></td><td><SeverityMark s={i.severity} /></td><td><StatusBadge s={i.status} /></td>
          <td>{i.reporter_name}<small className="num">{fmtTime(i.created_at)}</small></td><td>{i.assignee_names || (i.self_handled && i.reporter_name) || <span className="muted">Chưa giao</span>}</td><td><DueCell i={i} /></td></tr>)}
          {!rows?.length && <tr><td colSpan={9} className="none">{rows ? 'Không có bất thường nào khớp bộ lọc' : 'Đang tải...'}</td></tr>}</tbody></table></div></div>
    {openId && <IncidentDrawer key={openId} id={openId} onClose={() => go('inc')} onChanged={() => { reload(); reloadCounts(); }} />}
  </>;
}
