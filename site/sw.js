// Offline support. The app shell and word list are cached on install; pictures
// and audio are cached the first time they're used, and fetched in the
// background once the new version is active.
// Bump VERSION on every deploy so phones pick up the new files. A new version
// takes over at once and the page reloads itself then (update/update.js).
// Account calls (account.waystead.co.uk) are never cached, apart from the
// Waystead voice's MP3s (G8c, the "voice" cache) and the word pictures made on demand (SB11, the "wordpics" cache): see the fetch handler.
// Fonts are not in the shell: each style's fonts are cached the first time
// that style is used (cache-first below).
const VERSION = 'spellbright-2026-12-03a';

const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'css/styles/garden.css',
  'css/styles/paint.css',
  'css/styles/night.css',
  'css/child.css',
  'css/grownups.css',
  'css/adult.css',
  'css/home.css',
  'css/front.css',
  'js/theme-boot.js',
  'js/device.js',
  'js/device-view.js',
  'js/app.js',
  'js/data.js',
  'js/store.js',
  'js/daystyle.js',
  'js/thememenu.js',
  'js/celebrate.js',
  'js/speech.js',
  'js/ui.js',
  'js/flower.js',
  'js/play.js',
  'js/views.js',
  'js/front-views.js',
  'js/front-doc.js',
  'js/words-views.js',
  'js/words-doc.js',
  'js/study-doc.js',
  'js/test-guard.js',
  'js/study-views.js',
  'js/room.js',
  'js/child-doc.js',
  'js/child-views.js',
  'js/week-choice.js',
  'js/who.js',
  'js/word-info.js',
  'js/games-doc.js',
  'js/games-views.js',
  'js/stories.js',
  'js/story-views.js',
  'js/grownups-data.js',
  'js/grownups-doc.js',
  'js/grownups-views.js',
  'js/adult-doc.js',
  'js/adult-chrome.js',
  'js/home-doc.js',
  'js/home-views.js',
  'js/a2hs.js',
  'js/tour.js',
  'js/spell-run.js',
  'js/wordcheck.js',
  'js/progress-doc.js',
  'js/gate.js',
  'js/update/update.js',
  'js/nav/nav.js',
  'js/account/api.js',
  'js/account/boot.js',
  'js/account/chip.js',
  'js/account/config.js',
  'js/account/forget.js',
  'js/account/gate.js',
  'js/account/importer.js',
  'js/account/merge.js',
  'js/account/player.js',
  'js/account/prefs.js',
  'js/account/session.js',
  'js/account/sync.js',
  'js/voice/menu.js',
  'js/voice/server.js',
  'js/voice/voice.js',
  'data/curriculum.json',
  'data/assets.json',
  'data/patterns.json',
  'data/stories.json',
  'manifest.webmanifest',
  'assets/icons/favicon.svg',
  'assets/icons/apple-touch-icon.png',
  'assets/characters/pip-portrait-256.webp',
  'assets/characters/pip-thinking-256.webp',
  'assets/characters/pip-happy-256.webp',
  // SB4-WP1 files
  'js/chapters-doc.js',

  // SB4-WP2 files
  'js/tiles-doc.js',

  // SB4-WP3 files
  'js/setup-doc.js',
  'js/own-doc.js',
  'js/assess-doc.js',

  // SB4-WP4 files
  'js/tray.js',
  'js/sentence.js',
  'css/tray.css',

  // SB4-WP5 files
  'js/assess-views.js',

  // SB4-WP6 files
  'js/setup-views.js',

  // SB4-WP7 files
  'js/own-views.js',
  'js/own-data.js',

  // SB4-WP8 files
  'js/scan-doc.js',
  'js/scan-data.js',
  'js/scan-views.js',

  // SB4-WP11 files
  'js/teach-doc.js',

  // SB5 files (the old teach-views.js is gone: its two routes only redirect)
  'js/role-doc.js',
  'js/info-doc.js',
  'js/set-doc.js',
  'js/nav-doc.js',
  'js/practice-doc.js',
  'js/set-data.js',
  'js/role-data.js',
  'js/sentences-data.js',
  'js/statement-rules.js',
  'js/set-views.js',
  'js/results-views.js',
  'js/lists-doc.js',
  'css/set.css',
  'css/lists.css',
  'css/mix.css',
  'css/device.css',
  // SB6 files (TR-49). data/builder.json loads on demand, like statements.json. js/safe-text.js and js/credits/credits.js are copies
  // made by tools/sync-shared.mjs.
  'js/safe-text.js',
  'js/credits/credits.js',
  'js/sbs-rules.js',
  'js/ladder-doc.js',
  'js/peek-doc.js',
  'js/peek.js',
  'js/tile-keys.js',
  'js/keys-debug.js',
  'js/reset-doc.js',
  'js/rows-doc.js',
  'js/session-doc.js',
  'js/owed-doc.js',
  'js/cards-doc.js',
  'js/sbs-week-doc.js',
  'js/sbs-report-doc.js',
  'js/runs-doc.js',
  'js/sentence-doc.js',
  'js/sbs-views.js',
  'js/builder-views.js',
  'js/pictures-data.js',
  'js/pictures-doc.js',
  'js/pictures-views.js',
  'js/wordpics.js',
  'js/wordpics-doc.js',
  'js/wordpics-boxes.js',
  'js/wordpics-views.js',
  'js/chapter-card.js',
  'css/sbs.css',
  'css/builder.css',
  'css/pictures.css',
  'data/statements.json',
];

// Install the app shell only, so a new version takes over within seconds.
// Pictures and audio are fetched afterwards, in the background (below).
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

// A page that finds this worker waiting asks it to take over (update/update.js):
// WebKit has not always honoured skipWaiting() during install.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('spellbright-') && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
  // Media for offline use, after the switch-over. A failure here only means
  // that file is fetched the first time it's used instead.
  prefetchMedia();
});

async function prefetchMedia() {
  try {
    const cache = await caches.open(VERSION);
    const res = await cache.match('data/assets.json');
    const a = res ? await res.json() : {};
    const v = a.audioVersion ? '?v=' + a.audioVersion : '';
    const media = [
      ...(a.audioWords || []).map((w) => 'assets/audio/words/' + w + '.mp3' + v),
      ...(a.audioLetters || []).map((L) => 'assets/audio/letters/' + L + '.mp3' + v),
      ...(a.images || []).map((f) => 'assets/images/' + f),
    ];
    for (const url of media) {
      if (await cache.match(url)) continue;
      try { await cache.add(url); } catch (e) { /* next visit fills it */ }
    }
  } catch (e) { /* ignore */ }
}

// G8c: the Waystead voice's recordings (GET <account>/api/voice/<voiceId>/<word>,
// MP3): their own runtime cache, "voice", shared by both games, cache-first,
// at most 1,500 files (the oldest go first). Only a 200 audio answer is kept;
// a 401, 404, 429 or 503 never is. Never in the shell, and kept across
// VERSION changes (only "<game>-…" caches are deleted). Every other account
// call goes to the network and is never cached.
const VOICE_CACHE = 'voice';
const VOICE_MAX = 1500;
const VOICE_ORIGINS = ['https://account.waystead.co.uk', 'http://localhost:3000'];
const VOICE_PATH = /^\/api\/voice\/en-GB-[A-Za-z0-9-]{1,40}\/[a-z]{2,20}$/;
// SB12 (D50): the account's Cantonese recordings of a card (GET <account>/api/wordpics/voice/<word>?part=means|say&v=<cardv>, 200 audio/mpeg) go in this same
// "voice" cache under the same rules (cache-first, a 200 audio answer only, at most 1,500 in all): a recording is saved for good under its version in the address
// (a new card text is a new address), so it never goes stale. Only that path: the lookup and the ask (GET/POST /api/wordpics) are never cached.
const CANTONESE_PATH = /^\/api\/wordpics\/voice\/[a-z]{2,24}$/;
const CANTONESE_QUERY = /^\?part=(means|say)&v=[0-9a-f]{8}$/;
const isVoiceRequest = (url) => VOICE_ORIGINS.includes(url.origin) && (VOICE_PATH.test(url.pathname) || (CANTONESE_PATH.test(url.pathname) && CANTONESE_QUERY.test(url.search)));

async function voiceRecording(req) {
  const cache = await caches.open(VOICE_CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200 && /^audio\//.test(res.headers.get('content-type') || '')) {
    await cache.put(req.url, res.clone());
    const keys = await cache.keys(); // oldest first
    for (let i = 0; i < keys.length - VOICE_MAX; i++) await cache.delete(keys[i]);
  }
  return res;
}

// SB11: the pictures the account makes on demand (GET <account>/api/wordpics/image/<word>?v=<v>, 200 image/webp): their own runtime cache,
// "wordpics", the same way as the voice: cache-first, at most 1,500 (the oldest go first), only a 200 image/webp answer is kept (a 401, 404 or an
// opaque answer never is), never in the shell and kept across VERSION changes. The address holds v, so a new picture is a new entry.
// The lookup (GET /api/wordpics?words=) and the ask (POST) are never cached: they go to the network like every other account call.
const WP_CACHE = 'wordpics';
const WP_MAX = 1500;
const WP_PATH = /^\/api\/wordpics\/image\/[a-z]{2,24}$/;
const isWordPicRequest = (url) => VOICE_ORIGINS.includes(url.origin) && WP_PATH.test(url.pathname);

async function wordPicture(req) {
  const cache = await caches.open(WP_CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200 && /^image\/webp\b/.test(res.headers.get('content-type') || '')) {
    try { // a full disk or a refused write never costs the picture itself
      await cache.put(req.url, res.clone());
      const keys = await cache.keys(); // oldest first
      for (let i = 0; i < keys.length - WP_MAX; i++) await cache.delete(keys[i]);
    } catch (e) { /* the picture is still returned */ }
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // G8c: a Waystead voice recording: the "voice" cache (above).
  if (isVoiceRequest(url)) { event.respondWith(voiceRecording(req)); return; }
  // SB11: a word picture the account made: the "wordpics" cache (above).
  if (isWordPicRequest(url)) { event.respondWith(wordPicture(req)); return; }
  // Otherwise never the Waystead account (its API, its avatars): those go to the network,
  // and only the browser's own cache may keep a picture. Nor any /api path here.
  // SB15: nor the home page's own files (/home-assets/: the one manifest and its icons): they change with the home page, not with this game.
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/home-assets/')) return;

  // Pages: network first so a new deploy shows straight away; cache when offline.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  // Everything else: cache first, then network (and keep a copy). SB10: this is how a meaning card (data/cards/<word>.json and its
  // assets/cards/<word>.svg) is kept: when it is first used, never in the shell (hundreds of small files). A 404 is not kept (res.ok).
  event.respondWith((async () => {
    // Only this version's cache: an older one may still hold old files.
    const hit = await (await caches.open(VERSION)).match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic' && !req.headers.has('range')) {
      const cache = await caches.open(VERSION);
      cache.put(req, res.clone());
    }
    return res;
  })());
});
