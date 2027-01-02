/* 推敲ノートをサーバーに置いてアプリとして使うとき（PWA）の、オフライン用の控え。
   suinote.html をファイルとして直接開く使い方では、このファイルは要らない。

   しくみ：
   - 下の FILES を端末に控えておき、次からは控えをすぐ返す（通信がなくても開ける）。
   - 返したあと、裏でサーバーの版を確かめ、変わっていれば控えを差し替える。
     開いている画面は差し替えず、新しい版は次に開いたときから使われる。
   - 扱うのは、このファイルと同じ場所にあるものだけ。ほかの場所とは通信しない。

   suinote.html を更新しても、このファイルを書き換える必要はない（版の番号は持たない）。
   書き換えるのは、控えるファイルを増やす・減らすときだけ。 */
const CACHE = 'suinote';
const FILES = ['suinote.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
const APP = 'suinote.html';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const keyOf = url => { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; };

async function refresh(cache, key, old) {   // サーバーの版を確かめ、変わっていれば控えを差し替える
  const res = await fetch(key, { cache: 'no-cache' });
  if (!res.ok) return res;
  const same = old && await old.text() === await res.clone().text();
  if (same) return res;
  await cache.put(key, res.clone());
  if (old && key.endsWith('/' + APP)) {   // 本体が新しくなったことを、開いている画面に知らせる
    for (const c of await self.clients.matchAll()) c.postMessage('suinote:updated');
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const key = keyOf(req.url);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    if (!hit) return fetch(req);   // 控えていないもの（自己テストなど）は、そのままサーバーから
    // 比べるための写しは、控えを返す前に取っておく（返したあとの中身は読めない）。通信できなければ、控えのまま使う
    e.waitUntil(refresh(cache, key, hit.clone()).catch(() => {}));
    return hit;
  })());
});
