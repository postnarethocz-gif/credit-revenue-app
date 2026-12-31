const CACHE_NAME = 'credit-mail-offline-v23-4';
const APP_SHELL = [
  './',
  './index.html',
  './vendor/bootstrap.min.css',
  './vendor/bootstrap-icons.css',
  './vendor/sweetalert2.min.js',
  './vendor/xlsx.full.min.js',
  './vendor/chart.umd.min.js',
  './vendor/bootstrap.bundle.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // แคชทีละไฟล์เพื่อไม่ให้ไฟล์ที่ยังไม่ได้วาง (เช่น ./vendor/) ทำให้ install ล้ม
      await Promise.allSettled(
        APP_SHELL.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // ไม่แคชการเรียก API ไปยัง Google Apps Script
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  // สำหรับหน้าเว็บ (HTML): ลองดึงจากเน็ตก่อน ถ้าออฟไลน์ใช้แคช
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  // สำหรับไฟล์ static / vendor / CDN: Cache First + อัปเดตพื้นหลัง
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
