# Volley Keeper

Offline-first PWA for scoring volleyball matches, coaching from the bench and running round-robin tournaments. Vanilla JS (ES modules), no build step, no dependencies.

## Run

```bash
npm run serve        # http://localhost:8080  (any static server works)
npm test             # rules engine, rulesets, settings, tournaments (node:test)
npm run check:css    # CSS contract + service-worker asset list
```

Service workers need `https://` or `localhost`. To install on a phone, host the folder on any static HTTPS host (GitHub Pages, Netlify, ...) and use "Add to Home Screen".

## Two roles

**Who keeps track of players:** only the coach. The coach manages players and teams (the team library) and scouts players. The scorer never sees the library: it works from the roster of the match it is scoring, and records only the match events (points as a side, timeouts, substitutions, sets).

The app opens on a picker: **Scorer** or **Coach**. Each role has its own URL space, so links, reloads and deep links never cross over, and there is no role toggle inside a match.

```
#/                         role picker (every launch)
#/scorer                   scorer home         #/coach                   coach home
#/scorer/new-match         ...                 #/coach/new-match         ...
#/scorer/tournament/:id    ...                 #/coach/tournament/:id    ...
#/scorer/match/:id         ScorerView          #/coach/match/:id         CoachView
#/scorer/settings          SettingsView        #/coach/settings          SettingsView
#/scorer/settings/ruleset/new|:id              #/coach/settings/ruleset/new|:id
```

Shared code lives in base classes; each role overrides only what differs (template-method pattern):

| Base class | Hooks | Scorer | Coach |
| --- | --- | --- | --- |
| `HomeView` | `canCreateMatch`, `canCreateTournament`, `canDeleteMatch`, `openLabel` | `ScorerHomeView` | `CoachHomeView` |
| `MatchView` | `controls()`, `onCourtSelect()`, `courtFooter(side)`, `onStartSet()` | `ScorerView` | `CoachView` |

Roles are registered in `App.js` (`ROLE_VIEWS`). To change what a role can see or do, override a hook in its subclass; to add a hook, add a default to the base class.

## Data: shared setup, private records

The two roles work separately and never need a connection (many venues have none).

| Storage key | Holds | Who reads it |
| --- | --- | --- |
| `vk.matches` | match **info**: teams, rosters, ruleset snapshot, tournament link | both roles |
| `vk.records.scorer` | official events: points, timeouts, substitutions, notes | scorer |
| `vk.records.coach` | the coach's own tally, scouting marks, planned subs, notes, "scouting for" team | coach |

Each role's home, standings and cards come from its own record. Deleting a match removes the info and both records. Data saved by older versions is migrated into the scorer record. A match's info is the natural unit to share between devices later (file export/import or live sync); neither is built yet.

### Scorer
Records the official events: **+1 for a team** (nothing about who scored or how: that is the coach's business), timeouts, substitutions, notes, manual end set / end match for open rules. Tabs: Court (read-only lineups, server, sides) and Log.

### Spectator
A read-only board of the scorer's match: scoreboard, both courts as they stand on the floor, the phase breadcrumbs (tap a finished one to review it) and the log. It has no records of its own: `Role.follows` points it at the scorer, so it reads the scorer's record and updates by itself when that record changes (another tab on the same device today). When live sync exists it only has to deliver the scorer's events into that record.

## Players and teams (coach)

The coach keeps a **player library** (`vk.players`) of people, independent of any team, and **teams** (`vk.teams`) that list players from it with a shirt number per team. A player can be in several teams. `TeamLibrary` resolves a saved team into a `Team` with the players' current names, so a rename shows everywhere; deleting a player removes them from every roster. Matches and tournaments copy a team (`Team.snapshot()`), keeping the player ids, and are never changed by later edits. Older saves with inline players are migrated on first load.

There are no user profiles yet, so teams are not assigned to coaches: the library is the device's coach library. When creating a match the coach picks one of the existing teams or creates a new one (saved to the library). The scorer's roster is deliberately small: shirt number, name, libero (at most two) and one captain (not a libero), as on a score sheet. L and C are marked on the court and in the substitution pickers.

In a match the coach manages only their own team's roster (new-match form: "Your team is" home or away; the opponent is a name with shirts 1-12). The scorer enters both rosters.

Every player on a coach roster has a position (S setter, O opposite, H outside hitter, M middle, L libero, at most two) and the team has one captain. They live with the team (a player may hold a different position in each team) and are copied into the match roster.

## Coach

The coach also records how points were won or lost by the scouted team (attack, ace, block, errors) and which of their players did it. The scorer never does: its points are just the team that scored. In the event record the coach's point carries `reason` and `playerId`.

For now the coach scouts their own team only: the opponent is hidden except for the score tally. `CoachView.scoutedSides()` decides which teams are scouted, so scouting both or the opponent can be added later.
Owns the **team library** (`#/coach/teams`, key `vk.teams`): create, rename and delete teams, add, edit and remove players (shirt number 1-99 plus optional name, at least 6 players, unique numbers and team names). The library is the coach's own: the scorer never sees it (`Role.canManageTeams` decides who gets the routes and the pickers).

**Match teams are separate from library teams.** Picking a saved team when creating a match or tournament makes a *snapshot*: a new team id, the same player ids, and `sourceId` pointing back at the library team. The match roster is then its own list, so it can differ from the saved team (a player absent, a different shirt number) and editing either never changes the other. The scorer's teams come from the match itself (typed when creating it, or, in phase 2, received from the coach).

### Phase 2 (planned): sharing between roles and devices
The unit that will be shared is the match or tournament **info** (`vk.matches`, `vk.tournaments`), which already carries both teams, their match rosters and the ruleset snapshot. The library and each role's record stay private. `sourceId` and stable player ids let the coach's scouting be tied to a library player across matches without the scorer needing the library.

- **Scouting**: grade serve, receive, attack and block 0-3 (Error / Poor / Good / Perfect) on any player of either team; notes can be tagged to a player; the Scouting tab summarises per player.
- **Interactive board**: the Court tab is the coach's workspace, not a live display. Your team's court is tappable (grade, substitute, plan), the opponent is a compact rotation line, and the top of the screen is a one-line status. The full scoreboard (`MatchView.scoreboard()`) is the spectator's live view, kept for a spectator role later.
- **Set management**: lineup and first serve chosen before each set; rotation planner (all 6 rotations, both teams, follows side-outs and substitutions); planned substitutions queue (make or cancel); between-set review with the coach's own tally and marks.
- Not built: libero, quick +/- player marks, player positions, reordering players.

## Settings and rulesets

Settings are common to both roles (reached from each home screen).

**Appearance.** Theme is System / Bright / Dark. View type is Standard / Compact (a placeholder for the view types to come). Both are saved and applied before first paint. Colour tokens use `light-dark()`, so a theme is just a `color-scheme`.

**Rulesets.** A ruleset is a named set of rules. Picking one when you create a match or tournament *copies* its rules into that match, so editing or deleting a ruleset never changes a match that already exists.

| Rule | Field | Blank means |
| --- | --- | --- |
| Number of sets (best of N) | `bestOf` | open, any number of sets |
| Points to win a set | `setPoints` | open: the scorer ends sets by hand |
| Capped points to win | `setCap` | no cap (21 capped to 23: reaching 23 wins outright) |
| Tie-break points | `tieBreakPoints` | same as points to win |
| Tie-break cap | `tieBreakCap` | no cap |
| Match time limit (min) | `timeLimitMin` | none (clock starts at the first whistle) |
| Timeouts per team per set | `timeoutsPerSet` | unlimited |
| Substitutions per team per set | `subsPerSet` | unlimited |
| 5 player rule, MVP | `fivePlayerRule`, `mvp` | stored only, behaviour defined later |

Included rulesets:

- **FIVB official** (locked): best of 5, 25, tie-break 15, win by 2, 2 timeouts, 6 subs.
- **Open match** (locked): no limits. The scorer uses End set and End match.
- **SADVA** and **HVA** (editable templates, seeded once, restorable from Settings). SADVA is 21 capped to 23 with a 50 minute limit as specified. Its other values (best of 3, tie-break 15 capped to 17, 2 timeouts, 6 subs) and every HVA value are placeholders: check them against the competition rules.

The time limit currently shows a countdown and a "Time up" warning. It does not end anything by itself; what should happen at time up is still to be defined.

## Versioning and update check

The app uses [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`. The current version is `0.11.0` (0.x: the app is still taking shape).

| Bump | When | Example |
| --- | --- | --- |
| patch | fixes, wording, styling; nothing changes for saved data | 0.11.0 → 0.11.1 |
| minor | new features; data saved by the previous version still reads fine | 0.11.0 → 0.12.0 |
| major | changes that can break saved data or workflows | 0.11.0 → 1.0.0 |

**One number, three files.** `js/version.js` (what the page reports), `sw.js` (the service worker and its cache name `volley-keeper-<version>`) and `package.json`. `npm run bump -- patch|minor|major|x.y.z` changes all three; `npm run check:version` and `npm test` fail if they disagree. Bump the version with every change that ships: the changed `sw.js` is what makes browsers download the new app.

**What the running app checks** (`js/core/Updater.js`, `DataVersion.js`, `semver.js`):
- *Which version am I?* Role picker footer and Settings → About show it.
- *Is there a newer one?* The service worker answers "which version are you?"; the page compares with its own. A new version downloads in the background and **waits**: a notice bar and Settings offer "Update", and updating reloads the app. It never reloads by itself, so a match in progress is safe (and matches are saved after every action anyway). "Check for updates" asks now; it also re-checks when the app comes back to the foreground after 30 minutes. Offline, it says it could not check.
- *Is this page out of step with its cache?* If the installed shell is a different version from the page, the notice offers "Reload".
- *Is the saved data from a newer app?* `vk.version` records the newest version that wrote this device's data. If the running app is older than that (an old cached copy, a rollback), a red notice warns before an older app misreads the data. The stored version never moves backwards.

## Match details

Every match carries, as shared info (`details` in `vk.matches`, never in a role record): **date and time** (stored as local text, so it never shifts with time zones), **venue**, **referee** name and **referee team**. They are set on the new-match form and can be fixed from the Edit button on the match screen, by either role. A tournament has an optional venue that its matches inherit. Matches saved before this existed open with empty details.

## Match phases (breadcrumbs)

A match moves through a fixed sequence, derived from its events (`MatchState.phase`, `phasePlan()`):

Shown to the scorer and the coach as **breadcrumbs** under the header; the trail fills in as the match advances and only phases reached are listed (an unplayed deciding set never appears).

`toss` → `lineup` → `whistle` → `set 1` → `lineup` → `whistle` → `set 2` → … → (`toss` → `lineup` → `whistle` → deciding set) → `end`

- **Toss** (`toss` event `{ winner, serving, left }`): the winner picks one thing (to serve, to receive, or a side of the court) and the other team picks the other. The outcome fixes who serves first and which team starts on the left. Needed before set 1 and again before the deciding set (the last set of a best-of format), so the first serve and the sides then come from the new toss, not from alternating.
- **Lineup** (`lineup` event): the starting six per team. Confirming it does not start the set. Sets in between need only the lineup, and the first serve alternates.
- **Whistle** (`startSet` event): the match and every set start at the referee's first whistle. The set records its start time, and the match clock starts at the first whistle.
- **Set**: points, timeouts and substitutions, as before. **End**: the match is won (or ended by hand under open rules).
- A new match has no events and waits at the toss; there is no scoreboard or court until set 1 starts. Each role walks through the phases in its own record. Undo steps back through them.
- The match screen shows the sequence as steps (done, current, upcoming; steps that an early win made unnecessary are struck out). Open rules have one toss at the start and no deciding set, so the sequence only shows the sets played plus the next one.
- Records saved by earlier versions, which started set 1 with an explicit first server, still replay.

## Court sides

On the scorer's screen the scoreboard, the +1 buttons and the two courts all follow the real sides: the team on the left court is on the left everywhere, and they all swap together.

`MatchState.leftSide` / `rightSide` say which team is on which side of the court. Set 1 follows the toss; every later set starts on the opposite sides (so the screen swaps as soon as a set ends); a deciding set follows its own toss and the teams change sides when the first team reaches 8 points (`SIDE_SWITCH_POINTS`), announced by a toast and a log line. The scorer view lays out the scoreboard, the +1 buttons and the courts left to right accordingly, tags each court "Left court" / "Right court", and each team keeps its colour (home blue, away orange). The coach view keeps its own fixed order (your team first); it records the toss and sides in the coach's own record but does not swap its layout. Records from before sides existed replay with home on the left.

## Creating a tournament

The form collects three things: the **teams** (a list, at least 2, unique names), the **matches** and the **ruleset**.
- *Round robin* (default): every team plays every other once. The generated rounds are previewed live as teams change.
- *Choose matches*: an editable list of home/away pairs, pre-filled from the round robin. Remove, add or change any pairing; rematches are allowed. Teams are tracked by a stable key, so renaming a team keeps its matches.
Custom tournaments list their matches without round headings. Matches cannot be edited after creation yet.

## Architecture

```
js/
  roles/        Role (id, label, colours, path helpers): SCORER, COACH
  core/         EventEmitter, JsonStore, Repository, Router, Component, View, Selection, Settings, dom helpers
  models/       Player, Team, MatchConfig, Match, MatchState, Tournament,
                Ruleset, RulesetLibrary, presets                            (pure, no DOM)
  controllers/  MatchController     (command in -> validate -> persist -> emit change)
  components/   Scoreboard, MatchClock, Court, StatsTable, EventLog, Tabs, Segmented  (render-only)
  ui/           Modal, Toast, dialogs
  views/        RoleSelect, HomeView -> Scorer/CoachHomeView, MatchView -> ScorerView/CoachView,
                NewMatch, NewTournament, Tournament, SettingsView, RulesetFormView (shared, role-aware links)
  App.js        composition root (services, routes, view swapping)
```

**Event sourcing.** A `Match` is its teams, its rules and an append-only list of events (`startSet`, `point`, `timeout`, `sub`, `note`, `endSet`, `endMatch`). `MatchState` replays them to derive scores, rotations, stats and the log. Undo is "drop the last event, replay". Illegal events throw `DomainError` before anything changes, and the controller shows the message as a toast.

**Rules implemented.** Rally scoring, side-out rotation, configurable points, win-by-2 and caps (including a separate tie-break set), configurable sets, timeouts and subs (or unlimited), match clock, first serve alternating between sets, manual set and match endings for open rules, FIVB table points (3/2/1/0) with set-ratio and point-ratio tie-breaks.

**Data** is stored in `localStorage`: `vk.matches`, `vk.tournaments`, `vk.rulesets`, `vk.settings`.

## Atomic CSS

```
css/tokens.css      custom properties only (colours, 4px spacing scale, type scale, radii)
css/base.css        reset + element defaults, no classes
css/components.css  only what atoms can't do: state, pseudo-elements, animation
css/atoms.css       one class = one idea: flex, gap-3, p-4, text-sm, bg-surface, text-side ...
```

Rules of thumb:

- Layout, spacing, type and colour go in markup as atoms. Components are for `:active`, `:disabled`, `[aria-selected]`, `::after`, animation.
- Scales come from tokens, so `gap-3` always means `--s-3`. Change the token, change the app.
- Team colour is one variable. `side-home` / `side-away` set `--side` on a subtree and `text-side`, `bg-side`, `btn-side` follow it, so one component serves both teams.
- Atoms load last so they can override a component.
- `npm run check:css` fails on a class used in JS but not defined, a class defined but never used, or a source file missing from the service-worker precache list.

## Extending

- New atom: add one line to `atoms.css`, use it, run `check:css`.
- New screen: subclass `View`, register it in `App.#registerRoutes`. Role-scoped routes get `{ role }` in `params`, so use `this.role.href(...)` for links.
- New scoring event: add a case to `MatchState.apply`, a command on `MatchController`, a test.
- New asset: add it to `ASSETS` in `sw.js` and bump `VERSION`.

## Not included yet

Playoff brackets, libero and detailed rotation-fault checks, live sync and file sharing between devices, CSV export, behaviour for the 5 player rule and MVP, and what happens when the time limit runs out.


## Live sync (Supabase, optional)

Offline-first stays the rule: scoring never waits for the network. With a Supabase project the same events are also shared.

Setup, once:

1. Create a project in an EU region. In the SQL editor run `supabase/migrations/0001_init.sql`.
2. Authentication: enable Email and turn **off** "Allow new users to sign up" (accounts are invited). In the *Magic Link* and *Confirm signup* email templates include `{{ .Token }}` so the email carries a 6 digit code; the app signs in with that code (a link opened in a mail app cannot reach an installed PWA).
3. Create the owner's account (Authentication > Users > Invite), then run the commented seed at the end of the migration to make that user `admin`.
4. As admin, create profiles for the other users (`scorer` or `coach`), teams, and coach assignments (`Backend.admin.*`, or the table editor). Give each match its two team ids (`matches.home_team_id`, `away_team_id`) so coaches can see it.
5. In the app: Settings > Live sync: paste the project URL and the **anon** key (never the service_role key; the app refuses it).

Code map: `js/core/Backend.js` (client, auth, RPC wrappers, schedule in the Drive shape), `js/models/EventSync.js` (outbox, upload, catch-up, live, spectator), `js/views/WatchView.js` (spectator link). Tests: `tests/backend.test.js`, `tests/eventsync.test.js` run against fakes of the client and of the server rules.


### Sign-in email shows a link (and the link ends on a 404)

The email is whatever the Supabase email template says. The default templates contain a link to the project's *Site URL*, which is not this app, so it lands on a 404 page. The app needs the code instead:

1. Dashboard > Authentication > Emails > Templates > **Magic link**: put `{{ .Token }}` in the body, for example `<p>Your code: {{ .Token }}</p>`. Do the same for **Confirm sign up**. Remove the `{{ .ConfirmationURL }}` link if you do not want one.
2. Create the user with Authentication > Users > Add user > Create new user and tick auto confirm: a confirmed user gets the Magic link template, an unconfirmed one gets the Confirm sign up (or Invite) template.
3. Optional: Authentication > URL Configuration > Site URL = the address where the app is hosted, so any leftover link at least opens the app.
4. Optional: code length and lifetime are set under Authentication > Sign In / Providers > Email.
5. The built-in mail sender is limited (a few emails per hour); for real use set up your own SMTP under Authentication > Emails > SMTP settings.

### The link still ends on a 404

A 404 means the address in the email is not where the app lives. The link goes to the project's **Site URL** (or the `emailRedirectTo` the app sends, if it is on the allow-list), so:

1. Authentication > URL Configuration > **Site URL**: the exact address you open the app at, including any folder, for example `https://yourname.github.io/volley-keeper/`. A host without the folder is the usual cause of the 404.
2. Same page, **Redirect URLs**: add that same address (and `http://localhost:8080/` or whatever you use for testing). Addresses not on the list are replaced by the Site URL.
3. Since 0.128.0 the app finishes a sign-in when the link lands on it (tokens in the address, `?code=` or `?token_hash=`), then clears the address. A `?code=` link only works in the browser that asked for it; the code typed in the app works anywhere.
4. Still the best route for an installed app: put `{{ .Token }}` in the email templates and type the code.
