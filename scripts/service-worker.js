// Keeps the app itself on the phone so it opens without internet. The build fills in the two values below.
// It never stores anything of hers: only the app's own files.
const NAME = 'pursey-app-';
const CACHE = NAME + '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Other sites on the same address may keep caches too, so only tidy our own.
      .then((names) => Promise.all(names.filter((n) => n.startsWith(NAME) && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'use-new-version') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const home = self.registration.scope;
  const wanted = request.url.split(/[?#]/)[0] === home ? home + 'index.html' : request;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(wanted)).then((saved) => saved ?? fetch(request)),
  );
});
