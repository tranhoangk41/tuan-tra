'use client';
// Thông báo nhanh, hộp thoại hỏi/xác nhận, xem ảnh lớn. Gọi từ bất cứ đâu:
//   toast('Đã lưu')   toast('Lỗi...', true)
//   if (await ask({ title: 'Xóa?', ok: 'Xóa', danger: true })) ...
//   const ten = await askText({ title: 'Thêm khu', ok: 'Thêm' })
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface AskOptions { title: string; text?: string; ok?: string; danger?: boolean; value?: string; placeholder?: string }
interface Dialog extends AskOptions { input: boolean; done: (v: string | null) => void }
interface State { toasts: { id: number; msg: string; bad: boolean }[]; dialog: Dialog | null; photo: string | null }

let state: State = { toasts: [], dialog: null, photo: null };
let notify: ((s: State) => void) | null = null;
const set = (p: Partial<State>) => { state = { ...state, ...p }; notify?.(state); };
let nextId = 1;

export function toast(msg: string, bad = false) {
  const id = nextId++;
  set({ toasts: [{ id, msg, bad }] });
  setTimeout(() => set({ toasts: state.toasts.filter(t => t.id !== id) }), 3500);
}
const open = (o: AskOptions, input: boolean) => new Promise<string | null>(resolve =>
  set({ dialog: { ...o, input, done: v => { set({ dialog: null }); resolve(v); } } }));
export const ask = (o: AskOptions) => open(o, false).then(v => v !== null);
export const askText = (o: AskOptions) => open(o, true).then(v => v?.trim() || null);
export const viewPhoto = (url: string) => set({ photo: url });
/** Đang có hộp thoại hoặc ảnh lớn che màn hình? */
export const overlayOpen = () => !!(state.dialog || state.photo);

export function Overlays() {
  const [s, setS] = useState(state);
  const first = useRef<HTMLButtonElement & HTMLInputElement>(null);
  useEffect(() => { notify = setS; return () => { notify = null; }; }, []);
  useEffect(() => {
    if (!s.dialog && !s.photo) return;
    first.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (state.dialog) state.dialog.done(null); else set({ photo: null }); } };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [s.dialog, s.photo]);
  const d = s.dialog;
  return <>
    {s.photo && <div className="lightbox" onClick={() => set({ photo: null })}><img src={s.photo} alt="" /><button ref={first} className="btn icon" aria-label="Đóng"><X className="ic" /></button></div>}
    {d && <div className="modal" onClick={e => e.target === e.currentTarget && d.done(null)}>
      <form role="dialog" aria-modal="true" aria-label={d.title} onSubmit={e => { e.preventDefault(); d.done(d.input ? String(new FormData(e.currentTarget).get('v') ?? '') : ''); }}>
        <h2>{d.title}</h2>{d.text && <p>{d.text}</p>}
        {d.input && <input ref={first} name="v" defaultValue={d.value} placeholder={d.placeholder} required />}
        <div className="acts"><button ref={d.danger && !d.input ? first : undefined} type="button" className="btn" onClick={() => d.done(null)}>Hủy</button>
          <button ref={!d.danger && !d.input ? first : undefined} className={`btn ${d.danger ? 'danger solid' : 'primary'}`}>{d.ok ?? 'Đồng ý'}</button></div>
      </form></div>}
    {s.toasts.map(t => <div key={t.id} role="status" className={`toast${t.bad ? ' bad' : ''}`}>{t.bad ? <CircleAlert className="ic" /> : <CircleCheck className="ic" />}<span>{t.msg}</span></div>)}
  </>;
}
