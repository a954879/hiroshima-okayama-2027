/* 廣島・岡山旅遊手冊 v6.5 離線快取。請與 index.html 放在同一個資料夾。 */
const CACHE = 'hiroshima-2027-v65';
const PAGE = new URL('./', self.location).href;
const ASSETS = [
  'https://cdn.tailwindcss.com/',
  'https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js',
];
// 能確認下載成功就用一般模式；網站不允許時才退回無法檢查內容的模式
const grab = async (u) => {
  let r;
  try { r = await fetch(u, { mode: 'cors', credentials: 'omit' }); } catch (e) { return fetch(u, { mode: 'no-cors' }); }
  if (!r.ok) throw new Error(u + ' ' + r.status);
  return r;
};
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.add(new Request(PAGE, { cache: 'reload' }));
    // 個別下載，其中一個失敗不影響其他；失敗的會在下次開啟時補存
    await Promise.allSettled(ASSETS.map(async (u) => c.put(u, await grab(u))));
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('hiroshima-2027-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // 頁面：有網路就拿最新版，4 秒沒回應或離線才用手機裡的版本
  if (request.mode === 'navigate') {
    if (!request.url.startsWith(PAGE)) return;
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(request).then(async (r) => {
        if (r.ok) await cache.put(PAGE, r.clone());
        return r;
      });
      e.waitUntil(net.catch(() => {}));
      const saved = await cache.match(PAGE);
      if (!saved) return net;
      const timer = new Promise((res) => setTimeout(() => res(saved), 4000));
      return Promise.race([net.then((r) => (r.ok ? r : saved)).catch(() => saved), timer]);
    })());
    return;
  }

  // 外部程式庫與字型：先用手機裡的版本
  if (ASSETS.includes(url.href) || FONT_HOSTS.includes(url.hostname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(request, { ignoreVary: true });
      if (saved) {
        // 無法檢查內容的檔案每次在背景更新，避免一直用到壞掉的版本
        if (saved.type === 'opaque') e.waitUntil(grab(url.href).then((r) => cache.put(url.href, r)).catch(() => {}));
        return saved;
      }
      const r = ASSETS.includes(url.href) ? await grab(url.href) : await fetch(request);
      if (r.ok || r.type === 'opaque') await cache.put(request, r.clone());
      return r;
    })());
  }
});
