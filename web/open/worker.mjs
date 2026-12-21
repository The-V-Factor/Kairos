// Only /open/ is controlled. No fetch/upload, global app caching or offline installation.
import { fileKey, openStorage } from '../storage.mjs';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (event.request.method !== 'GET' || url.origin !== scope.origin ||
      !url.pathname.startsWith(scope.pathname) || !/\/Kairos-[A-F\d-]+\.workout$/i.test(url.pathname)) return;
  event.respondWith((async () => {
    const storage = await openStorage();
    try {
      const file = storage.available && await storage.read(fileKey);
      if (file && new URL(file.name, scope).href === url.href) {
        return new Response(file, { headers: {
          'Content-Type': 'application/octet-stream', 'Content-Disposition': `inline; filename="${file.name}"`,
          'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        } });
      }
    } finally { storage.close(); }
    return new Response('训练文件已失效，请返回 Kairos 计划页刷新后重新下载。', {
      status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  })());
});
