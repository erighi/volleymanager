# Volley Keeper

Offline-first PWA for scoring volleyball matches, coaching from the bench and running round-robin tournaments. Vanilla JS (ES modules), no build step, no dependencies.

## Run

```bash
npm run serve        # http://localhost:8080  (any static server works)
npm test             # rules engine + tournament tests (node:test)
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
```

Shared code lives in base classes; each role overrides only what differs (template-method pattern):

| Base class | Hooks | Scorer | Coach |
| --- | --- | --- | --- |
| `HomeView` | `canCreateMatch`, `canCreateTournament`, `canDeleteMatch`, `openLabel` | `ScorerHomeView` | `CoachHomeView` |
| `MatchView` | `controls()`, `onCourtSelect()`, `courtFooter(side)`, `onStartSet()` | `ScorerView` | `CoachView` |

Roles are registered in `App.js` (`ROLE_VIEWS`). To change what a role can see or do, override a hook in its subclass; to add a hook, add a default to the base class.

Open the same match as scorer on one tab and coach on another (same browser) and the coach tab updates live as points are entered.

## Architecture

```
js/
  roles/        Role (id, label, colours, path helpers): SCORER, COACH
  core/         EventEmitter, JsonStore, Repository, Router, Component, View, Selection, dom helpers
  models/       Player, Team, MatchConfig, Match, MatchState, Tournament   (pure, no DOM)
  controllers/  MatchController     (command in -> validate -> persist -> emit change)
  components/   Scoreboard, Court, StatsTable, EventLog, Tabs             (render-only)
  ui/           Modal, Toast, dialogs
  views/        RoleSelect, HomeView -> Scorer/CoachHomeView, MatchView -> ScorerView/CoachView,
                NewMatch, NewTournament, Tournament (shared, role-aware links)
  App.js        composition root (services, routes, view swapping)
```

**Event sourcing.** A `Match` is its teams, its rules and an append-only list of events (`startSet`, `point`, `timeout`, `sub`, `note`). `MatchState` replays them to derive scores, rotations, stats and the log. Undo is "drop the last event, replay". Illegal events throw `DomainError` before anything changes, and the controller shows the message as a toast.

**Rules implemented.** Rally scoring, side-out rotation, 25 points win-by-2 (15 in the deciding set), best of 1/3/5, 2 timeouts and 6 subs per set, first serve alternating between sets, FIVB table points (3/2/1/0) with set-ratio and point-ratio tie-breaks.

**Data** is stored in `localStorage` under `vk.matches` and `vk.tournaments`.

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

Playoff brackets, libero and detailed rotation-fault checks, cloud sync between devices, CSV export. The event list makes the last two straightforward.
