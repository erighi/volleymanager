/**
 * A way of using the app. Each role owns a URL space (`/scorer/...`,
 * `/coach/...`), so links, deep links and reloads always stay in the same
 * role. Roles carry only identity and wording; behaviour lives in the views
 * registered for them in App.js.
 */
export class Role {
  constructor({ id, label, icon, tagline, summary, canManageTeams = false, placeholder = false, follows = null, scoresheet = false }) {
    this.id = id;
    this.label = label;
    this.icon = icon;
    this.tagline = tagline; // one line under the home title
    this.summary = summary; // what the role is for, shown on the picker
    this.canManageTeams = canManageTeams; // owns the team library (create, edit, delete)
    this.placeholder = placeholder; // announced on the picker, not built yet
    this.scoresheet = scoresheet; // the official scoresheet (landscape, printable): 'always', 'finished' (once the match is over) or false
    this.follows = follows; // a read-only role: shows another role's record and changes nothing
  }

  /** Router path: role.path('match', id) -> '/scorer/match/<id>'. */
  path(...segments) {
    return `/${[this.id, ...segments].filter(Boolean).join('/')}`;
  }

  /** Anchor href for the same path. */
  href(...segments) {
    return `#${this.path(...segments)}`;
  }
}

export const SCORER = new Role({
  id: 'scorer',
  label: 'Scorer',
  icon: '📋',
  tagline: 'Record the official match events as they happen.',
  summary: 'Courtside. Enter points, timeouts and substitutions for the match roster. Keeps the official record.',
  scoresheet: 'always',
});

export const COACH = new Role({
  id: 'coach',
  label: 'Coach',
  icon: '🎯',
  tagline: 'Manage your players and teams, scout and run your sets from the bench.',
  summary: 'From the bench. The only view that keeps track of players and teams: scout, plan lineups and substitutions.',
  canManageTeams: true,
  scoresheet: 'finished', // reads the scorer's official record, once the match is over
});

/** Watches the scorer's official record, read-only. Today it reads the scorer's record on this device; live sync will feed the same record. */
export const SPECTATOR = new Role({
  id: 'spectator',
  label: 'Spectator',
  icon: '👀',
  tagline: "Follow the scorer's match live. Nothing to enter.",
  summary: 'From the stands. A read-only board of the scorer: score, courts, phases and log.',
  follows: SCORER,
});

/** The roles that record data (each has its own record per match). */
export const ROLES = Object.freeze([SCORER, COACH]);

/** Every role on the picker, placeholders last. */
export const PICKER_ROLES = Object.freeze([...ROLES, SPECTATOR]);
