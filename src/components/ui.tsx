'use client';
import type { LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { code, initials, SEVERITY, STATUS } from '@/lib/format';
import { fullUrl, refreshUrl, thumbUrl, useUrls } from '@/lib/photos';
import type { Named, Severity, Status } from '@/lib/types';

export const StatusBadge = ({ s }: { s: Status }) => <span className={`badge st-${s}`}>{STATUS[s]}</span>;
export const SeverityMark = ({ s }: { s: Severity }) => <span className={`sev sev-${s}`}><span className="lv"><i /><i /><i /><i /></span>{SEVERITY[s]}</span>;
export const Code = ({ id }: { id: number }) => <span className="code">{code(id)}</span>;
export const Avatar = ({ name }: { name?: string }) => <span className="ava">{initials(name)}</span>;
export const Blank = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => <div className="blank"><Icon className="ic" />{children}</div>;
export const Options = ({ list, empty }: { list: Named[]; empty: string }) => <><option value="">{empty}</option>{list.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</>;

/** Ảnh trong kho: hiện khung chờ tới khi có link; link cũ hết hạn thì tự lấy lại một lần */
export function Photo({ path, full, alt = '', className = '', none = null }: { path?: string; full?: boolean; alt?: string; className?: string; none?: ReactNode }) {
  useUrls();
  const [tried, setTried] = useState(false);
  if (!path) return none;
  const url = full ? fullUrl(path) : thumbUrl(path);
  if (!url) return <span className={`wait ${className}`} />;
  return <img src={url} alt={alt} className={className} loading="lazy" decoding="async" onError={() => { if (!tried) { setTried(true); refreshUrl(path).catch(() => {}); } }} />;
}
/** Khung chờ khi dữ liệu chưa về */
export const Skeleton = ({ rows = 4 }: { rows?: number }) => <div className="skel" role="status" aria-label="Đang tải">{Array.from({ length: rows }, (_, k) => <i key={k} />)}</div>;

/** Đầu trang quản lý: tên trang, mô tả ngắn, các nút bên phải */
export const PageHead = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) =>
  <div className="phead0 noprint"><div className="grow"><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>{children}</div>;
export const Panel = ({ title, right, flush, children }: { title: string; right?: ReactNode; flush?: boolean; children: ReactNode }) =>
  <div className="panel"><div className="hd"><h3>{title}</h3>{right}</div>{flush ? children : <div className="bd">{children}</div>}</div>;
