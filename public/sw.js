// Service worker tối giản: cần có để điện thoại cho "cài đặt ứng dụng".
// Luôn lấy bản mới nhất; chỉ dùng bản lưu khi mất mạng. Không đụng tới dữ liệu Supabase hay ảnh.
const CACHE = 'tuantra-next-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
