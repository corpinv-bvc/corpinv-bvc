/*
- Archivo: sw.js
- Version: 2026-12-22 (v1.5.0)
- Cambio clave: Rota CACHE_NAME a v20261222-v230 para sincronizar con
- pbvc-calendar-push-toggle.js v2.3.0, conserva cache: 'no-store' en HTML/JS
- y mantiene push/click handlers intactos.
 */

const CACHE_NAME = 'corpinv-bvc-cache-v20261222-v240';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './bvc-cloud-sync.js',
  './bvc-cierre-detail.js',
  './bvc-sim-vs.js',
  './bvc-ai-agent.js',
  './pbvc-landing-guard.js',
  './pbvc-calendar-push-toggle.js',
  './icon-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE).catch(() => {}))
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
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isDocOrScript =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.html');

  const req = isDocOrScript
    ? new Request(event.request, { cache: 'no-store' })
    : event.request;

  event.respondWith(
    fetch(req)
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone).catch(() => {}));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'PORTAFOLIO.BVC · Recordatorio',
    body: 'Tienes una alerta programada en tu calendario BVC.',
    url: './'
  };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || './icon-192.png',
      badge: data.badge || './icon-192.png',
      tag: data.tag || 'portafoliobvc-alarm',
      renotify: true,
      data: { url: data.url || './' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
