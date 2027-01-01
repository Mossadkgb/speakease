/* SpeakEase service worker: keeps the app shell available offline.
   Change VERSION when you add, rename or remove files. */
const VERSION = 'speakease-v2';

const SHELL = [
  './',
  './index.html',
  './style.css',
  './levels.js',
  './app.js',
  './manifest.json',
  './icon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names
          .filter((name) => name.startsWith('speakease-') && name !== VERSION)
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Gemini calls and anything else off this site go straight to the network, never to the cache.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(newestOrSaved(request));
});

/* Use the newest file when the network is quick, otherwise the saved copy.
   All files follow the same rule, so the page and its script always match. */
async function newestOrSaved(request) {
  const cache = await caches.open(VERSION);
  const saved = await cache.match(
    request.mode === 'navigate' ? './index.html' : request,
    { ignoreSearch: true }
  );

  const fresh = fetch(request).then((response) => {
    if (response.ok) {
      cache.put(request.mode === 'navigate' ? './index.html' : request, response.clone());
    }
    return response;
  });
  if (!saved) return fresh;

  const tooSlow = new Promise((resolve) => setTimeout(resolve, 3000, saved));
  const newest = fresh
    .then((response) => (response.ok ? response : saved))
    .catch(() => saved);
  return Promise.race([newest, tooSlow]);
}
