/*
- Archivo: sw.js
- Version: 2026-12-31 (v2.0.0)
- Cambio clave:
  1) Rota CACHE_NAME a v20261228-v253 para alinear con pbvc-calendar-push-toggle.js v2.5.3
     e index.html v1.9.7.
  2) Evita TypeError en movil al clonar Request con mode: 'navigate' usando
     fetch(url, { cache: 'no-store' }) directo.
  3) Pre-cache tolerante a fallos individuales (Promise.allSettled) para que ningun
     archivo ausente frene la instalacion del Service Worker en telefono.
  4) Mantiene handlers push/notificationclick blindados con fallbacks seguros.
 */

const CACHE_NAME = 'corpinv-bvc-cache-v20261231-v200';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './bvc-cloud-sync.js',
  './bvc-cierre-detail.js',
  './bvc-sim-vs.js',
  './bvc-ai-agent.js',
  './bvc-quick-search.js',
  './pbvc-landing-guard.js',
  './pbvc-calendar-push-toggle.js',
  './bvc-ui-premium.css',
  './favicon.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        ASSETS_TO_CACHE.map((asset) =>
          cache.add(new Request(asset, { cache: 'reload' })).catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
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

  const fetchPromise = isDocOrScript
    ? fetch(event.request.url, { cache: 'no-store', credentials: 'same-origin' })
    : fetch(event.request);

  event.respondWith(
    fetchPromise
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME)
            .then((cache) => cache.put(event.request, clone).catch(() => {}))
            .catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'PORTAFOLIO.BVC · Recordatorio',
    body: 'Tienes una alerta programada en tu calendario BVC.',
    url: './'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        data = Object.assign(data, parsed);
      }
    }
  } catch (e) {
    try {
      if (event.data) data.body = event.data.text() || data.body;
    } catch (_) {}
  }

  const title = data.title || 'PORTAFOLIO.BVC · Recordatorio';
  const body = data.body || 'Tienes una alerta programada en tu calendario BVC.';
  const url = data.url || './';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: data.icon || './icon-192.png',
      badge: data.badge || './icon-192.png',
      tag: data.tag || 'portafoliobvc-alarm',
      renotify: true,
      data: { url }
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