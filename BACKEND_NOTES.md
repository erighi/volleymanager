# Backend: what was built, what is open

Built (work packages 2 to 7 of BACKEND_HANDOVER.md, client side): Backend.js, EventSync.js, sign-in and settings, spectator link/QR, unsynced indicator, takeover path, schedule through the backend, tests (45 new). The SQL migration (package 1) was already written and is included unchanged under supabase/migrations/.

Verified: migrations 0001 and 0002 apply on a real Postgres 16 and `supabase/tests/run.sh` passes (about 60 permission checks, see below). NOT verified: the real Supabase layers (Auth, Realtime, PostgREST), and the client was exercised against fakes only. Before relying on it, run the migration on a dev project and do one end-to-end pass with three accounts (scorer, coach, admin) and a spectator link.

## Gaps found while wiring

1. **Nothing links a local match to server teams.** `matches.home_team_id/away_team_id` are what let a coach see a match and write coach events, but the app has no server team ids. For now an admin sets them (`Backend.admin.setMatchTeams`). Until then a coach sees no matches and their uploads are blocked with "Your team is not part of this match on the server yet". Needs a decision: admin screen, or map by team name.
2. **A scorer cannot list teams** (`teams_select` allows admin and assigned coaches only), so a scorer cannot pick teams when creating a match. Same decision as 1.
3. **Undo vs append-only.** Undo only removes the event locally; if it was already uploaded it stays in the official log and spectators keep it. EventSync reports this (`status().diverged`, shown on the match screen) but does not fix it. Options: hold uploads a few seconds (hurts the 1 s target), or make undo write a compensating event.
4. **Mail links vs installed PWA.** Sign-in is by emailed code (works across browser/PWA). Magic links are not used.
5. **Replay meta.** Replaying the official stream needs the scorer record meta (`confirmEnd`, `confirmSets`); pulled records get it automatically.
6. Rejected events are never retried automatically (`retryRejected`); there is no screen for it yet, only the status text.
7. `publishInfo` sends team names, shirt numbers, captain/libero marks, rules and match details. Decide whether that is what spectators may see (minors).
8. Not built: admin screens, tournament-level sharing links, Drive-as-backup toggle (Drive is untouched and still works), retention and GDPR UI (the SQL functions exist: `Backend.admin.deleteUser/deleteTeam`).


## 0002: organizers (draft, tested in SQL, client not yet updated)

Model: anyone uses the app locally; only organizers publish online. An organizer is appointed (by the admin or another organizer), becomes active when they accept the current terms (GDPR), and may name a club or association, which requires confirming authority to act for it. Organizers own the tournaments, matches and teams they publish. A scorer is whoever is `matches.scorer_id`; a coach is whoever is in `coach_assignments` for a team. Both are assigned by the organizer by email and need an ordinary account only.

Run the checks: `PGHOST=... PGUSER=postgres sh supabase/tests/run.sh` (scratch Postgres; `stubs.sql` stands in for Supabase's auth/realtime schemas).

Client work still to do for 0002 (the current Backend.js targets 0001):
- `profiles.role` is now `user` or `admin`; the app's scorer/coach view is chosen by the person, not by profile. `Backend.role` and the `backend.role !== 'scorer'` check in EventSync must go (the server decides per match).
- `publishInfo` must call `publish_public_info` (the scorer can no longer update `public_info` directly); `Backend.upload` for schedule rows must set `owner`; `Backend.admin.*` direct table writes no longer work (profiles, coach_assignments, event_types): use the new RPCs.
- Add wrappers: appoint_organizer, accept_organizer_terms (needs a terms screen), set_organizer_club, revoke_organizer, assign_scorer_by_email, assign_coach_by_email, add_tournament_organizer.
- ScheduleSync: only organizers push; everyone else pulls what they are assigned.

Decisions and caveats:
- `appoint_organizer`/assign by email tells an organizer whether an email has an account (enumeration). Acceptable for invite-only; revisit if signups open.
- Deleting an organizer account deletes their tournaments (0001 cascade) and leaves their matches and teams ownerless (admin only). Add a transfer function before real customers.
- The terms text itself and a `terms_versions` publishing process are yours to write; `2026-12-draft` is a placeholder.
- Admin writes to profiles / event_types / coach_assignments now happen in the SQL editor (or a future admin app calling functions).

## Local vs online in the app

`js/models/OnlineIndex.js` (key `vk.online`) labels which matches and tournaments are online: received from the server, published, or joined by spectator link. Everything else is local and never leaves the device. Home screens show the two tabs; online cards have no Delete (they are managed online), local cards are unchanged. The online schedule sync only pushes published items (`canPush`).

Open points for the 0002 client update: the label `organizer` vs `shared` is set by who uploaded it, not by server ownership; once `matches.owner` is read from the server, use that. A started match cannot be published (the button is hidden), and there is no "take offline" action yet (`OnlineIndex.forget` exists).

## Personal vs club, and coach teams

- `club` (nullable) on tournaments, matches and teams: null = personal. A trigger only accepts the club registered and confirmed on the organizer's own account; the column is not updatable (the test run found that 0001 allowed updating every column of `tournaments`, including `owner`; 0002 now restricts it to `data` and `updated_at`). A club is identified by name only; two organizers who type the same name are in the same group. Decide later whether clubs need their own table and membership.
- Items keep their club name if the organizer later renames or removes the club.
- Coach team link: `js/models/TeamLink.js` + `CoachView.teamLinkCard()`. Needs the coach's assigned team name (`profile.teamNames`, read from `teams`), available once the match has been opened online. Roster edits on a linked team stay in the coach's record.
- Not built yet: a screen to register or change the club (the functions `accept_organizer_terms` / `set_organizer_club` exist and are tested), and unlinking a team.

## Scope decision: scorer data only

Only the scorer's official record is shared online (it keeps the record of tournaments and matches). A coach's scouting is personal: it is not uploaded, so it also needs no GDPR retention or deletion handling for now. Coaches still read the official stream and see their assigned team. Implemented in two places so one cannot undo the other by mistake: `EventSync` (`coachSharing`, default false) and migration 0002 (execute on `push_coach_events` revoked). To explore later: re-enable both, then decide what a coach may share (own team only, with whom, retention).

## Later: coach data (not built, ideas to explore)

Coach scouting is independent of tournaments: a coach may scout matches nobody manages online, and follows the same players across seasons. A big team may also have dedicated scouts who share data. Sketch:

- Accounts carry capabilities (organizer, coach, ...), not exclusive types; one person can have several. A coach plan could be paid later.
- Coach data lives in a **workspace**. Every coach has a personal one (a private vault: backup and several devices, no sharing); a team creates a shared one. Sharing means membership with a role (for example admin, head coach, scout, viewer). Row-Level Security keys on the workspace, so organizers and scorers never see it.
- Scouting events fit the existing append-only model (author, device, server sequence). Unlike the official record there are several writers, so double counting needs a rule: attribute each event to its scout, and let the workspace choose who covers which match, or keep a session per scout.
- Matches may be linked to an official or a local match, but do not have to be.
- Minors and responsibility: the workspace owner takes on the same terms and retention duties as an organizer.
- A club registered by an organizer is only a label today; decide later whether clubs and workspaces become one organisation entity.

Today none of it is stored: coach sharing is off in the app (`coachSharing`) and in the database (execute on `push_coach_events` revoked).

## Coach and scouting data: direction for later (not built)

Scouting belongs to the coach or the team, not to a tournament: a coach may scout events nobody online manages, follow the same players over seasons, and a big team may have dedicated scouts who share data. Nothing is uploaded today (see the scope decision above).

Shape to aim for:
- Ownership by a **scouting workspace** (a coach's private one, or a team's shared one), not by a match or tournament. Accounts hold capabilities (organizer, coach, scout), not exclusive types.
- Members with roles in a workspace, for example head coach (manages members and sees everything), scout (adds data), analyst (reads). Invitations by email, revocable.
- Each scout writes their own append-only stream, as the scorer does today, and a match's scouting is the union of the streams. No merge conflicts, the author is always known, and two scouts can work on one match live.
- Optional link from scouting to an official match; not required.
- The workspace (the team or club) owns the data, so a departing scout leaves it behind, and the workspace is the party responsible for the rosters it holds (minors): terms, retention and deletion at that level.
- A natural place for a paid plan later.
- First step when explored: a private workspace with backup and use on several devices, before any sharing.

## Plans (direction, not built)

Four plans: **Free** (everything local, export to the user's own Google Drive), **Backup** (single user, online backup), **Coach & Scouts** (team scouting workspace), **Organizer** (tournaments, scorers, scoresheets). Today only the organizer exists, appointed by hand with `organizers.plan = 'test'`.

Suggested shape: the plan is a bundle of features granted to an account (an `entitlements` table: user, feature, until, source), not an exclusive account type, so one person can hold Organizer and Coach & Scouts, a manual grant or trial is the same mechanism as a paid one, and the app and the database ask "may this account do X" instead of "what plan is it". People invited by an organizer to score or coach a match need only an account, not a plan.

Order that costs least: Backup first (a per-user snapshot of the existing export file in private storage, no live sync, reusing Backup/Integrity), then generalise the organizer's manual grant into entitlements, then the scouting workspace.

## Scorer devices do not keep organizer data (0.114.0)

Rule: data belongs to the organizer, so a scorer assigned a match holds it only as long as needed (`js/models/Retention.js`): removed when assigned (not owned), uploaded by this device, nothing pending or refused, the match has ended and the grace period (1 hour, `GRACE_MS`) has passed, and no screen has it open. Also excluded from exports and the Drive backup. This protects the organizer's rosters (minors) from lingering on personal phones; a coach's own scouting and library are theirs and untouched.

Limits, to be honest about: it removes the app's copy, it cannot stop screenshots, printouts, or a device that never reconnects (unsent events are deliberately kept). A device that stays offline keeps its data until it syncs. Removing data when an assignment is revoked is not built (needs the server list on each sync). The assigned scorer can still read the whole tournament record (`tournaments.data`) on the server; restricting it to their own matches is open. Matches watched by spectator link are not purged yet. Coaches read the official record into their device; whether that copy should also expire is undecided.

## Looking at removed matches (0.115.0) and the scoresheet question

The assigned scorer reads a finished match straight from the server (`RemoteMatches`, in-memory library, discarded on reload). Removed matches are tombstoned by id (`vk.purged`) so `ScheduleSync` does not re-pull them. Fixes a flaw in 0.114.0: a refresh would have copied the match back, and it would then never have qualified for removal.

Open, not a technical question: whether a match scoresheet counts as a public document. Not decided here and not legal advice. Points to settle with the federation's regulations or a data-protection adviser: results and standings are commonly published, a full sheet with names, numbers, signatures and sanctions is personal data even when an organizer chooses to publish it; GDPR still applies to published data (legal basis, purpose, retention); minors raise the bar. The app already lets the organizer's scorer choose what spectators see (`publishInfo`); a per-tournament setting (results only, or names and numbers) and a retention period for finished matches would follow from the answer.

## Spectators see numbers only (0.127.0)

What a spectator receives about a match is team names, shirt numbers, libero marks, rules and details, the set scores, timeouts and substitutions; no player names (removed in `EventSync.publishInfo` before upload, and not displayed). This answers the earlier open point about names of minors reaching spectators. The public event types still include `remark` and `sanction` on the server; the spectator board no longer shows them, but they are still delivered to a spectator's device. If they must not leave the server at all, take them out of the public set in the database (`event_types.is_public`).
