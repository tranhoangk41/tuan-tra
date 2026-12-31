'use client';
// Báo bất thường: 1 Chụp ảnh → 2 Thông tin → 3 Cải thiện
import { ArrowRight, Camera, Check, CircleCheck, Image as ImageIcon, Lock, Send, Sparkles, UserPlus, Wrench } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CONFIG } from '@/lib/config';
import { db } from '@/lib/db';
import { code, errText, isoDay, SEVERITY } from '@/lib/format';
import { go } from '@/lib/hooks';
import type { Severity } from '@/lib/types';
import { PhotoButton, Thumbs, UserTagger } from '../incident';
import { toast } from '../overlays';
import { useSession } from '../session';
import { Blank, Options, SeverityMark } from '../ui';

type AiState = { state: 'idle' | 'busy' | 'done' | 'none' | 'fail'; msg?: string };
function AiNote({ state, msg, onRetry }: AiState & { onRetry: () => void }) {
  if (state === 'idle') return null;
  const text = { busy: 'AI đang xem ảnh...', done: 'AI đã điền tên và loại bất thường. Hãy kiểm tra lại, sai thì sửa.', none: 'AI không nhận ra bất thường trong ảnh. Hãy tự điền hoặc chụp rõ hơn.', fail: `${msg}. Hãy tự điền, vẫn gửi được bình thường.` }[state];
  return <div className="note ai" role="status"><Sparkles className="ic" /><div>{text}{state !== 'busy' && <div><button type="button" className="btn small" onClick={onRetry}>Phân tích lại</button></div>}</div></div>;
}

export function Report({ initial, onSent }: { initial: File[]; onSent: () => void }) {
  const { me: { user }, loc, users } = useSession();
  const [step, setStep] = useState(initial.length ? 2 : 1);
  const [before, setBefore] = useState(initial), [after, setAfter] = useState<File[]>([]);
  const [zone, setZone] = useState(''), [building, setBuilding] = useState('');
  const [mode, setMode] = useState<'self' | 'assign' | null>(null), [tags, setTags] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [ai, setAi] = useState<AiState>({ state: 'idle' }), turn = useRef(0), filled = useRef<Record<string, string>>({});
  /** Điền giúp một ô, nhưng không đè lên chữ người dùng đã tự nhập */
  const fill = (name: string, value: string) => {
    const el = form.current?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
    if (!el || (el.value && el.value !== filled.current[name])) return;
    el.value = value; filled.current[name] = el.value;
  };
  const stopAi = () => { turn.current++; setAi({ state: 'idle' }); };
  const analyze = async (files: File[]) => {
    const n = ++turn.current;
    setAi({ state: 'busy' });
    try {
      const r = await db.analyze(files);
      if (n !== turn.current) return; // đã đổi ảnh hoặc sang bước sau
      fill('title', r.title); fill('category_id', String(r.category_id ?? ''));
      setAi({ state: r.title || r.category_id ? 'done' : 'none' });
    } catch (e) { if (n === turn.current) setAi({ state: 'fail', msg: errText(e) }); }
  };
  // Có ảnh đầu tiên thì phân tích ngay; bỏ hết ảnh thì xóa phần AI đã điền
  const hasPhoto = before.length > 0;
  useEffect(() => {
    if (!CONFIG.aiAnalyze) return;
    if (hasPhoto) analyze(before);
    else { stopAi(); fill('title', ''); fill('category_id', ''); }
  }, [hasPhoto]);
  if (!user.can_report && user.role !== 'admin') return <Blank icon={Lock}>Tài khoản chưa được cấp quyền báo bất thường. Liên hệ quản lý.</Blank>;

  const show = (n: number) => { setStep(n); window.scrollTo(0, 0); };
  const takeBefore = (f: File[]) => { setBefore(f); show(f.length ? 2 : 1); };
  const next = () => {
    const f = new FormData(form.current!), focus = (name: string) => (form.current!.elements.namedItem(name) as HTMLElement).focus();
    if (!String(f.get('title')).trim()) { toast('Hãy ghi bất thường là gì', true); return focus('title'); }
    if (!zone) { toast('Hãy chọn vị trí (khu)', true); return focus('zone_id'); }
    if (ai.state === 'busy') stopAi(); // đã tự điền xong, không để AI đổi sau lưng
    show(3);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 2) return next();
    if (step !== 3 || !mode) return;
    if (mode === 'self' && !after.length) return toast('Hãy chụp ảnh sau khi cải thiện', true);
    setBusy(true);
    const data = { ...Object.fromEntries(new FormData(form.current!)), self_handled: mode === 'self', assignees: mode === 'assign' ? tags : [] };
    try { const id = await db.createIncident(data, before, mode === 'self' ? after : []); toast('Đã gửi ' + code(id)); onSent(); go('i/' + id); }
    catch (err) { toast(errText(err), true); setBusy(false); }
  };
  const choice = (m: 'self' | 'assign', Icon: typeof Wrench, title: string, sub: string) => <button type="button" className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>
    <span className="bx"><Icon className="ic" /></span><span><b>{title}</b><small>{sub}</small></span><span className="rd" /></button>;

  return <>
    <div className="steps">{['Chụp ảnh', 'Thông tin', 'Cải thiện'].map((t, k) => <button key={t} type="button" className={k + 1 < step ? 'done' : k + 1 === step ? 'on' : ''} onClick={() => k + 1 < step && show(k + 1)}><b>{k + 1 < step ? <Check className="ic" /> : k + 1}</b>{t}</button>)}</div>
    <form id="nf" ref={form} className="form" noValidate onSubmit={submit}>
      <section hidden={step !== 1}>
        <PhotoButton files={before} onChange={takeBefore} camera className="finder"><Camera className="ic" /><b>Chụp ảnh bất thường</b><small>Chụp rõ vị trí và chi tiết cần cải thiện</small></PhotoButton>
        <PhotoButton files={before} onChange={takeBefore} className="btn big"><ImageIcon className="ic" />Chọn ảnh có sẵn</PhotoButton>
      </section>
      <section hidden={step !== 2}>
        <div style={{ margin: '6px 0 12px' }}><Thumbs files={before} onChange={f => f.length ? setBefore(f) : takeBefore(f)} /></div>
        <PhotoButton files={before} onChange={setBefore} camera className="btn small"><Camera className="ic s" />Chụp thêm</PhotoButton>
        {CONFIG.aiAnalyze && <AiNote {...ai} onRetry={() => analyze(before)} />}
        <label className="l" htmlFor="n1">Bất thường là gì? <em>*</em></label><input id="n1" name="title" placeholder="VD: Rò rỉ nước, cửa thoát hiểm bị khóa" />
        <label className="l" htmlFor="n2">Loại bất thường</label><select id="n2" name="category_id"><Options list={loc.categories} empty="Chọn loại" /></select>
        <label className="l">Vị trí <em>*</em></label>
        <div className="grid3">
          <select name="zone_id" aria-label="Khu" value={zone} onChange={e => { setZone(e.target.value); setBuilding(''); }}><Options list={loc.zones} empty="Khu" /></select>
          <select name="building_id" aria-label="Tòa" value={building} onChange={e => setBuilding(e.target.value)}><Options list={loc.buildings.filter(b => String(b.zone_id) === zone)} empty="Tòa" /></select>
          <select name="floor_id" aria-label="Tầng" key={building}><Options list={loc.floors.filter(f => String(f.building_id) === building)} empty="Tầng" /></select></div>
        <input name="location_note" placeholder="Vị trí cụ thể (phòng, hành lang)" aria-label="Vị trí cụ thể" />
        <label className="l">Mức độ</label>
        <div className="sevpick">{(Object.keys(SEVERITY) as Severity[]).map(k => <label key={k}><input type="radio" name="severity" value={k} defaultChecked={k === 'normal'} /><SeverityMark s={k} /></label>)}</div>
        <label className="l" htmlFor="n3">Bộ phận phụ trách</label><select id="n3" name="department_id"><Options list={loc.departments} empty="Chọn bộ phận" /></select>
        <label className="l" htmlFor="n4">Mô tả thêm</label><textarea id="n4" name="description" rows={2} />
        <button type="button" className="btn primary big" onClick={next}>Tiếp tục<ArrowRight className="ic" /></button>
      </section>
      <section hidden={step !== 3}>
        <div className="choice">{choice('self', Wrench, 'Tôi tự cải thiện ngay', 'Chụp ảnh sau khi cải thiện xong')}{choice('assign', UserPlus, 'Giao người khác cải thiện', 'Gắn tên người hoặc bộ phận phụ trách')}</div>
        <div hidden={mode !== 'self'}>
          <label className="l">Ảnh sau cải thiện <em>*</em></label><div style={{ margin: '6px 0 12px' }}><Thumbs files={after} onChange={setAfter} /></div>
          <PhotoButton files={after} onChange={setAfter} camera className="btn big"><Camera className="ic" />Chụp ảnh sau cải thiện</PhotoButton>
          <label className="l" htmlFor="n5">Đã cải thiện như thế nào?</label><textarea id="n5" name="handle_note" rows={2} placeholder="VD: Đã mở khóa cửa, báo bảo vệ" />
        </div>
        <div hidden={mode !== 'assign'}>
          <label className="l" htmlFor="n6">Yêu cầu cải thiện</label><textarea id="n6" name="improve_note" rows={2} placeholder="VD: Thay ống nước, sửa khóa cửa" />
          <label className="l" htmlFor="n7" style={{ marginTop: 6 }}>Hạn hoàn thành</label><input id="n7" type="date" name="due_date" min={isoDay()} />
          <label className="l">Giao cho</label><UserTagger users={users.filter(u => u.id !== user.id)} value={tags} onChange={setTags} />
          <p className="muted small" style={{ marginTop: 8 }}>Không chọn ai thì cả bộ phận phụ trách sẽ nhận việc.</p>
        </div>
        {mode && <button className="btn primary big" id="send" disabled={busy}>{busy ? 'Đang gửi ảnh...' : mode === 'self' ? <><CircleCheck className="ic" />Gửi: đã cải thiện xong</> : <><Send className="ic" />Gửi yêu cầu cải thiện</>}</button>}
      </section>
    </form></>;
}
