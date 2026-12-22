// Service worker: cần có để điện thoại cho "cài đặt ứng dụng" và nhận thông báo đẩy.
// Luôn lấy bản mới nhất; chỉ dùng bản lưu khi mất mạng. Không đụng tới dữ liệu Supabase hay ảnh.
const CACHE = 'tuantra-next-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});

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
