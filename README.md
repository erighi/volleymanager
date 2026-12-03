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

Open the same match as scorer on one tab and coach on another (same browser) and the coach tab updates live as points are entered.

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
| Match time limit (min) | `timeLimitMin` | none (clock starts at the first point) |
| Timeouts per team per set | `timeoutsPerSet` | unlimited |
| Substitutions per team per set | `subsPerSet` | unlimited |
| 5 player rule, MVP | `fivePlayerRule`, `mvp` | stored only, behaviour defined later |

Included rulesets:

- **FIVB official** (locked): best of 5, 25, tie-break 15, win by 2, 2 timeouts, 6 subs.
- **Open match** (locked): no limits. The scorer uses End set and End match.
- **SADVA** and **HVA** (editable templates, seeded once, restorable from Settings). SADVA is 21 capped to 23 with a 50 minute limit as specified. Its other values (best of 3, tie-break 15 capped to 17, 2 timeouts, 6 subs) and every HVA value are placeholders: check them against the competition rules.

The time limit currently shows a countdown and a "Time up" warning. It does not end anything by itself; what should happen at time up is still to be defined.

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

Playoff brackets, libero and detailed rotation-fault checks, cloud sync between devices, CSV export, behaviour for the 5 player rule and MVP, and what happens when the time limit runs out.
