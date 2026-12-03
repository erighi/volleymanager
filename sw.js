/*
 * Offline-first service worker.
 * Bump VERSION when any asset changes so clients pick up the new shell.
 */
const VERSION = 'v3';
const CACHE = `volley-keeper-${VERSION}`;

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/tokens.css',
  'css/base.css',
  'css/components.css',
  'css/atoms.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/main.js',
  'js/App.js',
  'js/core/Component.js',
  'js/core/EventEmitter.js',
  'js/core/Repository.js',
  'js/core/Router.js',
  'js/core/Selection.js',
  'js/core/Settings.js',
  'js/core/Storage.js',
  'js/core/View.js',
  'js/core/dom.js',
  'js/core/uid.js',
  'js/roles/Role.js',
  'js/models/Match.js',
  'js/models/MatchConfig.js',
  'js/models/MatchState.js',
  'js/models/Player.js',
  'js/models/Ruleset.js',
  'js/models/RulesetLibrary.js',
  'js/models/Team.js',
  'js/models/Tournament.js',
  'js/models/constants.js',
  'js/models/presets.js',
  'js/models/errors.js',
  'js/controllers/MatchController.js',
  'js/components/Court.js',
  'js/components/EventLog.js',
  'js/components/MatchClock.js',
  'js/components/Scoreboard.js',
  'js/components/Segmented.js',
  'js/components/StatsTable.js',
  'js/components/Tabs.js',
  'js/ui/Modal.js',
  'js/ui/Toast.js',
  'js/ui/dialogs.js',
  'js/views/CoachHomeView.js',
  'js/views/CoachView.js',
  'js/views/HomeView.js',
  'js/views/MatchView.js',
  'js/views/NewMatchView.js',
  'js/views/NewTournamentView.js',
  'js/views/RoleSelectView.js',
  'js/views/RulesetFormView.js',
  'js/views/ScorerHomeView.js',
  'js/views/ScorerView.js',
  'js/views/SettingsView.js',
  'js/views/TournamentView.js',
  'js/views/formKit.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Cache first, falling back to the network; page navigations fall back to the shell.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).catch(() =>
          request.mode === 'navigate' ? caches.match('index.html') : Response.error(),
        ),
    ),
  );
});
