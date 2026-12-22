// ====================================================================
//  Thông báo đẩy về điện thoại (hiện cả khi không mở app)
//  Phần gửi nằm ở supabase/functions/push, phần nhận nằm ở public/sw.js
// ====================================================================
import { BASE, DEMO } from './config';
import { callFn, q, sb } from './supabase';

/** on: đã bật · off: chưa bật · denied: bị chặn trong cài đặt máy · install: iPhone chưa thêm app vào màn hình chính · none: máy không hỗ trợ */
export type PushState = 'on' | 'off' | 'denied' | 'install' | 'none';

// iPad mới tự nhận là máy Mac nên phải xét thêm màn hình cảm ứng
export const isIos = () => /iphone|ipad/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const worker = async () => (await navigator.serviceWorker.getRegistration(`${BASE}/`)) ?? null;
const current = async () => (await worker())?.pushManager.getSubscription() ?? null;

const save = (s: PushSubscription, desk: boolean) => {
  const { p256dh, auth } = s.toJSON().keys!;
  return q(sb.rpc('push_on', { p_endpoint: s.endpoint, p_p256dh: p256dh, p_auth: auth, p_desk: desk }));
};

/** Xem máy này đã bật chưa; nếu đã bật thì ghi lại cho người đang đăng nhập */
export async function pushState(desk: boolean): Promise<PushState> {
  if (DEMO) return 'off';
  if (!supported()) return isIos() && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'none';
  if (Notification.permission === 'denied') return 'denied';
  const s = Notification.permission === 'granted' ? await current() : null;
  if (!s) return 'off';
  await save(s, desk);
  return 'on';
}

/** Phải gọi khi người dùng bấm nút (quy định của iPhone) */
export async function pushOn(desk: boolean): Promise<PushState> {
  const allow = await Notification.requestPermission();
  if (allow !== 'granted') return allow === 'denied' ? 'denied' : 'off';
  const { key } = await callFn<{ key: string }>('push', { action: 'key' });
  await navigator.serviceWorker.register(`${BASE}/sw.js`);
  const reg = await navigator.serviceWorker.ready;
  const s = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await save(s, desk);
  return 'on';
}

/** Đăng xuất: máy này thôi nhận thông báo của người vừa đăng xuất */
export async function pushOff() {
  if (DEMO || !supported()) return;
  const s = await current();
  if (!s) return;
  await sb.rpc('push_off', { p_endpoint: s.endpoint });
  await s.unsubscribe();
}
