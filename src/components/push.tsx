'use client';
import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEMO } from '@/lib/config';
import { errText } from '@/lib/format';
import { isIos, pushOn, pushState, type PushState } from '@/lib/push';
import { toast } from './overlays';
import { useSession } from './session';

const HELP: Record<Exclude<PushState, 'on' | 'off'>, string> = {
  install: 'iPhone chỉ nhận thông báo khi app nằm ở màn hình chính. Mở trang này bằng Safari, bấm nút Chia sẻ (ô vuông có mũi tên), chọn "Thêm vào MH chính", rồi mở app từ biểu tượng vừa thêm và bấm "Bật thông báo". Cần iOS 16.4 trở lên.',
  denied: 'Thông báo đang bị chặn trên máy này. Vào Cài đặt của máy, mở mục Thông báo, chọn app Tuần tra (hoặc Chrome) và cho phép, rồi mở lại app.',
  none: 'Trình duyệt này không nhận được thông báo. Hãy mở bằng Chrome (Android) hoặc Safari (iPhone).',
};

/** Ô nhắc bật thông báo. always: hiện cả khi đã bật (trang Tài khoản). */
export function PushCard({ desk = false, always = false }: { desk?: boolean; always?: boolean }) {
  const { me: { impersonating } } = useSession();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!impersonating) pushState(desk).then(setState).catch(() => setState('off')); }, [desk, impersonating]);
  // Đang đăng nhập thay: không đụng tới, kẻo máy quản lý nhận thông báo của nhân viên
  if (impersonating || !state || (state === 'on' && !always)) return null;
  const turnOn = async () => {
    if (DEMO) return toast('Bản xem thử: thông báo chạy ở bản chính thức');
    setBusy(true);
    try { const s = await pushOn(desk); setState(s); if (s === 'on') toast('Đã bật thông báo trên máy này'); } catch (e) { toast(errText(e), true); }
    setBusy(false);
  };
  return <div className="note push"><BellRing className="ic" /><div>
    <b>{state === 'on' ? 'Đã bật thông báo trên máy này' : 'Bật thông báo để biết ngay khi được giao việc'}</b><br />
    {state === 'on' ? 'Có việc mới, máy sẽ báo dù không mở app.' : state === 'off' ? 'Máy sẽ báo dù không mở app.' : state === 'denied' && !desk && isIos() ? HELP.denied.replace(' (hoặc Chrome)', '') : HELP[state]}
    {state === 'off' && <div><button className="btn primary small" disabled={busy} onClick={turnOn}>{busy ? 'Đang bật...' : 'Bật thông báo'}</button></div>}</div></div>;
}
