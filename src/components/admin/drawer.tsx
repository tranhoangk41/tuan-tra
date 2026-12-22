'use client';
import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { db } from '@/lib/db';
import { code, errText } from '@/lib/format';
import { useLoad } from '@/lib/hooks';
import { removePhotos } from '@/lib/photos';
import { ActionForm, BeforeAfter, FlowBar, InfoBox, Timeline } from '../incident';
import { ask, overlayOpen, toast } from '../overlays';
import { useSession } from '../session';

/** Ngăn kéo bên phải. Đóng bằng nút X, bấm ra ngoài hoặc phím Esc */
export function Drawer({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !overlayOpen()) close.current(); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, []);
  return <div id="drawer" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="dr" role="dialog" aria-modal="true">
    <div className="hd"><h2>{title}</h2><button type="button" className="btn icon" onClick={onClose} aria-label="Đóng"><X className="ic" /></button></div><div className="bd">{children}</div></div></div>;
}

/** Chi tiết một bất thường; onChanged chạy khi có thay đổi để trang phía sau tải lại */
export function IncidentDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { reloadUnread } = useSession();
  const [i, reload] = useLoad(async () => { const x = await db.incident(id); reloadUnread(); return x; }, [id], 'i/' + id);
  const remove = async () => {
    if (!i || !await ask({ title: 'Xóa hẳn bất thường này?', text: 'Cả dữ liệu và ảnh sẽ bị xóa, không lấy lại được.', ok: 'Xóa hẳn', danger: true })) return;
    try { await removePhotos(i.photos.map(p => p.path)); await db.deleteIncident(i.id); toast('Đã xóa'); onClose(); onChanged(); }
    catch (e) { toast(errText(e), true); }
  };
  return <Drawer title={<><span className="code">{code(id)}</span>{i?.title ?? 'Đang tải...'}</>} onClose={onClose}>
    {i && <><FlowBar status={i.status} /><BeforeAfter i={i} />{i.description && <p className="desc">{i.description}</p>}<InfoBox i={i} />
      <ActionForm key={i.status} i={i} onDone={() => { reload(); onChanged(); }} /><h3 className="sect">Quá trình</h3><Timeline i={i} />
      <button type="button" className="btn ghost danger small" onClick={remove}><Trash2 className="ic s" />Xóa hẳn bất thường này</button></>}</Drawer>;
}
