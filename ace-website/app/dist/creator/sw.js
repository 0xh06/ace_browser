const cacheName = 'ace-creator-10';
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const page = await fetch('/creator/');
      if (!page.ok) throw Error();
      const html = await page.clone().text();
      await cache.addAll([
        '/ace.svg',
        '/ace.png',
        '/creator/manifest.webmanifest',
        '/creator/sdk.js',
        ...new Set([...html.matchAll(/(?:src|href)="(\/_astro\/[^"]+)"/g)].map((x) => x[1])),
      ]);
      await cache.put('/creator/', page);
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== location.origin ||
    !/^\/(?:creator\/|_astro\/|ace\.)/.test(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request).catch(() => caches.open(cacheName).then((c) => c.match(event.request))),
  );
});
