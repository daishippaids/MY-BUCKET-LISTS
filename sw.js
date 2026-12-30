/* Lets the installed app open quickly and without a connection.
   Only the app itself is stored. Google sign-in and Google Drive requests are never touched. */
const CACHE = 'mbl-app-v1';
const FILES = ['/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];
const STYLE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('mbl-app-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function store(key, response) {
  if (response.ok) await (await caches.open(CACHE)).put(key, response);
}

/* Newest page first, so updates arrive on their own. The stored copy is for no or very slow internet. */
async function page(event, isApp) {
  const network = fetch(event.request);
  if (isApp) event.waitUntil(network.then(r => store('/', r.clone())).catch(() => {}));
  const saved = await caches.match('/');
  if (!saved) return network;
  const slow = new Promise(resolve => setTimeout(resolve, 5000, saved));
  return Promise.race([network, slow]).catch(() => saved);
}

/* Stored copy first, refreshed in the background */
async function asset(event) {
  const network = fetch(event.request);
  const refresh = network.then(r => store(event.request, r.clone()));
  event.waitUntil(refresh.catch(() => {}));
  return (await caches.match(event.request)) || network;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const own = url.origin === self.location.origin;
  if (request.mode === 'navigate') {
    if (own) event.respondWith(page(event, url.pathname === '/' || url.pathname === '/index.html'));
  } else if (STYLE_HOSTS.includes(url.hostname) || (own && FILES.includes(url.pathname))) {
    event.respondWith(asset(event));
  }
});
