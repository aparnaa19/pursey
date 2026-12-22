// Keeps the app itself on the phone so it opens without internet. The build fills in the two values below.
// It never stores anything of hers: only the app's own files.
const NAME = 'pursey-app-';
const CACHE = NAME + '519165474027';
const FILES = ["apple-touch-icon.png","assets/baloo-2-latin-ext-wght-normal-Dz43yst_.woff2","assets/baloo-2-latin-wght-normal-B_TVFhwJ.woff2","assets/index-BUqntUDQ.js","assets/index-DAen3X25.css","assets/nunito-latin-ext-wght-normal-CXYtwYOx.woff2","assets/nunito-latin-wght-normal-BzFMHfZw.woff2","assets/pdf-Dkmw_G0e.js","assets/pdf.worker.min-B5Yc7dP4.mjs","assets/pdf.worker.min-KjUCs6t_.js","assets/quicksand-latin-ext-wght-normal-CrJ75Ewg.woff2","assets/quicksand-latin-wght-normal-Buj9m_3d.woff2","icon-192.png","icon-512.png","icon-maskable.png","index.html","manifest.webmanifest","privacy.html"];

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
