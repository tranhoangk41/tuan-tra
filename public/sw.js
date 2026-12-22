// Service worker: cần có để điện thoại cho "cài đặt ứng dụng" và nhận thông báo đẩy.
// - File trong _next/static có tên đổi theo nội dung: đã lưu thì dùng luôn, không tải lại.
// - Trang và các file khác: lấy bản mới nhất; mạng chậm quá 3 giây hoặc mất mạng thì dùng bản lưu.
// Không đụng tới dữ liệu Supabase hay ảnh.
const CACHE = 'tuantra-next-v2', MAX = 90;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const fresh = () => fetch(e.request).then(r => { if (r.status === 200) { const c = r.clone(); e.waitUntil(save(e.request, c)); } return r; });
  if (u.pathname.includes('/_next/static/')) return e.respondWith(caches.match(e.request).then(hit => hit || fresh()));
  const net = fresh();
  e.waitUntil(net.catch(() => {}));
  e.respondWith(Promise.race([net, new Promise((_, no) => setTimeout(no, 3000))]).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || net)));
});
async function save(req, res) {
  const c = await caches.open(CACHE);
  await c.put(req, res);
  const old = (await c.keys()).filter(r => r.url.includes('/_next/static/')); // cũ nhất đứng trước
  await Promise.all(old.slice(0, Math.max(0, old.length - MAX)).map(r => c.delete(r)));
}

// Thông báo đẩy: hiện trên màn hình dù app đang đóng, bấm vào thì mở đúng bất thường đó.
// silent: false để nói rõ là cần tiếng (iPhone có thể tự để im lặng nếu không ghi); vibrate dành cho Android.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { /* không có nội dung */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification('Tuần tra', { body: d.body || 'Có thông báo mới', tag: d.tag, icon: 'icon-192.png', silent: false, vibrate: [200, 100, 200], data: d.url || './#noti' }),
    self.clients.matchAll({ type: 'window' }).then(ws => ws.forEach(w => w.postMessage('noti'))),
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data, self.registration.scope);
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async ws => {
    const w = ws.find(x => new URL(x.url).pathname === url.pathname);
    if (!w) return self.clients.openWindow(url.href);
    await w.focus();
    return w.navigate(url.href);
  }));
});
