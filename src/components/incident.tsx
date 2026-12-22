'use client';
// Các phần dùng chung cho điện thoại và trang quản lý: ảnh, thông tin, quá trình, khung "Cải thiện"
import { Archive, Camera, Check, CircleCheck, Image as ImageIcon, MessageSquare, RotateCcw, Search, Send, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { db } from '@/lib/db';
import { errText, fmtDate, fmtTime, isOpen, isOverdue, locText, STATUS } from '@/lib/format';
import { compress, fullUrl, thumbUrl } from '@/lib/photos';
import type { Incident, Status, User } from '@/lib/types';
import { ask, toast, viewPhoto } from './overlays';
import { useSession } from './session';
import { Avatar, SeverityMark, StatusBadge } from './ui';

// ---------- Chọn ảnh ----------
export async function readPhotos(input: HTMLInputElement, have: File[]): Promise<File[]> {
  const picked = [...(input.files ?? [])].slice(0, Math.max(0, 10 - have.length));
  input.value = '';
  return [...have, ...await Promise.all(picked.map(f => compress(f)))];
}
export function PhotoButton({ files, onChange, camera, className = 'btn', children }: { files: File[]; onChange: (f: File[]) => void; camera?: boolean; className?: string; children: ReactNode }) {
  return <label className={className}><input type="file" accept="image/*" hidden {...(camera ? { capture: 'environment' as const } : { multiple: true })}
    onChange={async e => onChange(await readPhotos(e.currentTarget, files))} />{children}</label>;
}
function Thumb({ file, n, onRemove }: { file: File; n: number; onRemove: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return <div className="thumb">{url && <img src={url} alt={`Ảnh ${n}`} />}<button type="button" aria-label={`Bỏ ảnh ${n}`} onClick={onRemove}><X className="ic" /></button></div>;
}
export const Thumbs = ({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) =>
  <div className="photos-row">{files.map((f, k) => <Thumb key={`${f.lastModified}-${f.size}-${k}`} file={f} n={k + 1} onRemove={() => onChange(files.filter((_, x) => x !== k))} />)}</div>;
const PhotoPicker = ({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) =>
  <div className="pp"><Thumbs files={files} onChange={onChange} /><div className="row">
    <PhotoButton files={files} onChange={onChange} camera><Camera className="ic" />Chụp ảnh</PhotoButton>
    <PhotoButton files={files} onChange={onChange}><ImageIcon className="ic" />Thư viện</PhotoButton></div></div>;

// ---------- Chọn người (@tag) ----------
export function UserTagger({ users, value, onChange }: { users: User[]; value: string[]; onChange: (ids: string[]) => void }) {
  const [text, setText] = useState('');
  const s = text.toLowerCase();
  const shown = users.filter(u => u.can_handle && u.active && (value.includes(u.id) || [u.full_name, u.department_name, u.employee_code].some(x => (x || '').toLowerCase().includes(s))));
  return <div className="tagger"><div className="search"><Search className="ic" /><input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} placeholder="Tìm tên, mã NV hoặc bộ phận" aria-label="Tìm người" /></div>
    <div className="tag-list">{shown.map(u => {
      const on = value.includes(u.id);
      return <button key={u.id} type="button" className={`person ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onChange(on ? value.filter(x => x !== u.id) : [...value, u.id])}>
        <Avatar name={u.full_name} /><span>{u.full_name}<small>{[u.employee_code, u.department_name].filter(Boolean).join(' · ')}</small></span><span className="tick"><Check className="ic" /></span></button>;
    })}{!shown.length && <p className="muted pad small">Không tìm thấy ai</p>}</div></div>;
}

// ---------- Xem chi tiết ----------
const Shots = ({ paths, small }: { paths: string[]; small?: boolean }) => <div className={`shots ${small ? 'sm' : ''}`}>
  {paths.map((p, k) => <button key={p + k} type="button" className="shot" onClick={() => viewPhoto(fullUrl(p))}><img src={small ? thumbUrl(p) : fullUrl(p)} alt="Ảnh bất thường" loading="lazy" /></button>)}</div>;
export function BeforeAfter({ i }: { i: Incident }) {
  if (i.photos_purged) return <div className="note"><Archive className="ic" /><span>Ảnh của bất thường này đã được lưu vào file báo cáo tháng và xóa khỏi hệ thống.</span></div>;
  const side = (title: string, list: string[], none: string) => <div><h4>{title}<span>{list.length ? `${list.length} ảnh` : ''}</span></h4>
    {list.length ? <Shots paths={list} /> : <div className="empty"><ImageIcon className="ic" />{none}</div>}</div>;
  return <div className="ba">{side('Trước', i.before, 'Không có ảnh')}{side('Sau cải thiện', i.after, 'Chưa có ảnh')}</div>;
}
/** Thanh 4 trạng thái: việc đang ở đâu trong quy trình */
export function FlowBar({ status }: { status: Status }) {
  const keys = Object.keys(STATUS) as Status[], at = keys.indexOf(status);
  return <ol className="flow">{keys.map((k, n) => <li key={k} className={n < at ? 'past' : n === at ? 'now' : ''}>{STATUS[k]}</li>)}</ol>;
}
const Row = ({ label, children }: { label: string; children: ReactNode }) => children ? <div><dt>{label}</dt><dd>{children}</dd></div> : null;
export const InfoBox = ({ i }: { i: Incident }) => <dl className="info">
  <Row label="Vị trí">{locText(i) || 'Chưa rõ'}</Row>
  <Row label="Loại">{i.category_name}</Row>
  <Row label="Mức độ"><SeverityMark s={i.severity} /></Row>
  <Row label="Bộ phận">{i.department_name || 'Chưa rõ'}</Row>
  <Row label="Người phát hiện">{i.reporter_name}{i.reporter_code && ` (${i.reporter_code})`}<br /><small className="muted">{fmtTime(i.created_at)}</small></Row>
  <Row label="Người cải thiện">{i.assignee_names || (i.self_handled ? i.reporter_name : 'Chưa giao')}</Row>
  <Row label="Yêu cầu">{i.improve_note}</Row>
  <Row label="Hạn">{i.due_date && <span className={isOverdue(i) ? 'late' : ''}>{fmtDate(i.due_date)}{isOverdue(i) && ' · Quá hạn'}</span>}</Row>
</dl>;
export const Timeline = ({ i }: { i: Incident }) => <>{i.updates.map(u => <div key={u.id} className="tl">
  <div className="tl-head"><b>{u.full_name}</b>{u.status_to && <StatusBadge s={u.status_to} />}</div>
  <small className="muted">{u.employee_code && `${u.employee_code} · `}{fmtTime(u.created_at)}</small>
  {u.note && <p>{u.note}</p>}{u.photos.length > 0 && <Shots paths={u.photos} small />}</div>)}</>;

// ---------- Khung "Cải thiện" ----------
export function ActionForm({ i, onDone }: { i: Incident; onDone: () => void }) {
  const { me: { user }, users } = useSession();
  const [files, setFiles] = useState<File[]>([]), [note, setNote] = useState(''), [tags, setTags] = useState<string[]>([]), [busy, setBusy] = useState<string | null>(null);
  const canFix = user.role === 'admin' || i.assignees.some(a => a.id === user.id) || i.reporter_id === user.id || user.can_handle;
  const canClose = user.role === 'admin' || i.reporter_id === user.id;

  const send = async (status: Status | '') => {
    if (status === 'resolved' && !files.length && !await ask({ title: 'Chưa có ảnh sau cải thiện', text: 'Nên chụp ảnh sau để người phát hiện kiểm tra. Anh/chị vẫn muốn gửi?', ok: 'Vẫn gửi' })) return;
    setBusy(status);
    try { await db.addUpdate(i.id, note, status, tags, files); toast('Đã cập nhật'); setFiles([]); setNote(''); setTags([]); onDone(); }
    catch (e) { toast(errText(e), true); }
    setBusy(null);
  };
  const action = (status: Status | '', cls: string, content: ReactNode) =>
    <button type="button" className={`btn big ${cls}`} disabled={busy !== null} onClick={() => send(status)}>{busy === status ? 'Đang gửi...' : content}</button>;
  const box = (title: string, placeholder: string, actions: ReactNode) => <form className="form actbox" onSubmit={e => e.preventDefault()}><h3>{title}</h3><PhotoPicker files={files} onChange={setFiles} />
    <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder={placeholder} aria-label={placeholder} />{actions}</form>;

  if (isOpen(i) && canFix) return box('Cải thiện', 'Đã làm gì để cải thiện, tiến độ đến đâu', <>
    {action('resolved', 'primary', <><CircleCheck className="ic" />Đã cải thiện xong</>)}
    {action('in_progress', '', <><MessageSquare className="ic" />Cập nhật tiến độ</>)}
    <details><summary>Giao thêm người cải thiện</summary><UserTagger users={users.filter(u => !i.assignees.some(a => a.id === u.id))} value={tags} onChange={setTags} />{action('', '', <><UserPlus className="ic" />Giao việc</>)}</details></>);
  if (i.status === 'resolved' && canClose) return box('Kiểm tra kết quả cải thiện', 'Nhận xét (nếu có)', <>
    {action('closed', 'primary', <><CircleCheck className="ic" />Đạt, đóng lại</>)}{action('in_progress', 'danger', <><RotateCcw className="ic" />Chưa đạt, cải thiện lại</>)}</>);
  if (i.status === 'closed' && canClose) return box('Mở lại', 'Lý do mở lại', action('in_progress', '', <><RotateCcw className="ic" />Mở lại để cải thiện</>));
  return box('Bình luận', 'Ghi chú', action('', '', <><Send className="ic" />Gửi</>));
}
