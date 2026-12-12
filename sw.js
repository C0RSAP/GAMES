const CACHE_NAME = 'arcada-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './billiards-3d.html',
  './css/style.css',
  './icon.png',
  './icon.svg',
  './manifest.webmanifest',
  './js/engine.js',
  './js/catalog-art.js',
  './js/main.js',
  './js/pool-page.js',
  './js/airhockey.js',
  './js/battleship.js',
  './js/billiards.js',
  './js/billiards-3d.js',
  './js/checkers.js',
  './js/chess.js',
  './js/duel.js',
  './js/flappy.js',
  './js/hangman.js',
  './js/mines.js',
  './js/pacman.js',
  './js/pong.js',
  './js/race.js',
  './js/slots.js',
  './js/sumo.js',
  './js/tictactoe.js',
  './js/wordle.js',
  './words/loader.js',
  './words/words5.js',
  './words/words6.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(CORE_ASSETS.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  // Network-first: свежие деплои с GitHub Pages видны сразу, офлайн работает из кэша.
  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      })
  );
});
