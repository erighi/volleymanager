/*
 * Offline-first service worker.
 * VERSION is the app's semantic version and must equal js/version.js and package.json
 * (`npm run bump` changes all three; `npm test` checks them). Changing it changes this file,
 * which is what makes browsers install a new shell. The new worker waits until the user
 * chooses to update (see js/core/Updater.js), so a match in progress is never reloaded.
 */
const VERSION = '0.130.0';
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
  'js/version.js',
  'js/App.js',
  'js/core/image.js',
  'js/core/Component.js',
  'js/core/EventEmitter.js',
  'js/core/Repository.js',
  'js/core/Router.js',
  'js/core/Selection.js',
  'js/core/semver.js',
  'js/core/Settings.js',
  'js/core/DataVersion.js',
  'js/core/Updater.js',
  'js/core/Storage.js',
  'js/core/View.js',
  'js/core/dom.js',
  'js/core/time.js',
  'js/core/uid.js',
  'js/roles/Role.js',
  'js/models/Match.js',
  'js/models/MatchLibrary.js',
  'js/models/rotation.js',
  'js/models/MatchConfig.js',
  'js/models/MatchDetails.js',
  'js/models/MatchState.js',
  'js/models/LibraryPlayer.js',
  'js/models/Player.js',
  'js/models/PlayerLibrary.js',
  'js/models/Ruleset.js',
  'js/models/RulesetLibrary.js',
  'js/models/Team.js',
  'js/models/TeamLibrary.js',
  'js/models/Tournament.js',
  'js/models/constants.js',
  'js/models/presets.js',
  'js/models/errors.js',
  'js/controllers/MatchController.js',
  'js/components/Court.js',
  'js/components/EventLog.js',
  'js/components/MatchClock.js',
  'js/components/SignaturePad.js',
  'js/components/MatchDetailsFields.js',
  'js/components/MatchRosterEditor.js',
  'js/components/MatchupEditor.js',
  'js/components/QrImage.js',
  'js/core/GoogleDrive.js',
  'js/core/Backend.js',
  'js/models/EventSync.js',
  'js/components/CardIcon.js',
  'js/models/OnlineIndex.js',
  'js/models/Retention.js',
  'js/models/RemoteMatches.js',
  'js/views/RemoteMatchView.js',
  'js/models/TeamLink.js',
  'js/views/WatchView.js',
  'vendor/supabase-js-2.119.0.umd.js',
  'js/core/Integrity.js',
  'js/models/ScoutingMode.js',
  'js/models/TacticsBoard.js',
  'js/components/Incidents.js',
  'js/components/SetsRecap.js',
  'js/components/TacticsBoardView.js',
  'js/core/QrCode.js',
  'js/models/Backup.js',
  'js/models/ScheduleSync.js',
  'js/models/CourtPlan.js',
  'js/views/CourtChooseView.js',
  'js/views/CourtView.js',
  'js/views/CourtQrView.js',
  'js/components/MiniCourt.js',
  'js/components/Breadcrumbs.js',
  'js/components/PlannedSubs.js',
  'js/components/PointsSummary.js',
  'js/components/OrganizerFields.js',
  'js/components/Pie.js',
  'js/components/RotationPlanner.js',
  'js/components/ScoutingTable.js',
  'js/components/ScoreSheet.js',
  'js/components/SetReview.js',
  'js/components/Scoreboard.js',
  'js/components/Segmented.js',
  'js/components/TeamListEditor.js',
  'js/components/TeamRosterEditor.js',
  'js/components/Tabs.js',
  'js/components/UpdateNotice.js',
  'js/ui/Modal.js',
  'js/ui/Toast.js',
  'js/ui/MatchRosterDialog.js',
  'js/ui/TimeoutTimer.js',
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
  'js/views/PlayersView.js',
  'js/views/ScoreSheetView.js',
  'js/views/SettingsView.js',
  'js/views/SpectatorHomeView.js',
  'js/views/SpectatorMatchView.js',
  'js/views/TeamFormView.js',
  'js/views/TeamsView.js',
  'js/views/TournamentView.js',
  'js/views/formKit.js',
];

// No skipWaiting() here: an updated worker installs, then waits for the page to ask (below).
self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's HTTP cache, so a new version never precaches old files.
  const fresh = ASSETS.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(fresh)));
});

self.addEventListener('message', (event) => {
  const { type } = event.data ?? {};
  if (type === 'skipWaiting') self.skipWaiting();
  // The page asks which version this worker is; the answer comes back on the port it sends.
  if (type === 'version') event.ports[0]?.postMessage({ version: VERSION });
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
