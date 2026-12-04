/**
 * A way of using the app. Each role owns a URL space (`/scorer/...`,
 * `/coach/...`), so links, deep links and reloads always stay in the same
 * role. Roles carry only identity and wording; behaviour lives in the views
 * registered for them in App.js.
 */
export class Role {
  constructor({ id, label, icon, tagline, summary, canManageTeams = false, placeholder = false }) {
    this.id = id;
    this.label = label;
    this.icon = icon;
    this.tagline = tagline; // one line under the home title
    this.summary = summary; // what the role is for, shown on the picker
    this.canManageTeams = canManageTeams; // owns the team library (create, edit, delete)
    this.placeholder = placeholder; // announced on the picker, not built yet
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
});

export const COACH = new Role({
  id: 'coach',
  label: 'Coach',
  icon: '🎯',
  tagline: 'Manage your players and teams, scout and run your sets from the bench.',
  summary: 'From the bench. The only view that keeps track of players and teams: scout, plan lineups and substitutions.',
  canManageTeams: true,
});

/** Watches a match live, read-only. A placeholder until live sync exists: it has no records of its own. */
export const SPECTATOR = new Role({
  id: 'spectator',
  label: 'Spectator',
  icon: '👀',
  tagline: 'Follow a match live.',
  summary: 'From the stands. Live scoreboard and courts, nothing to enter. Coming with live sync.',
  placeholder: true,
});

/** The roles that record data (each has its own record per match). */
export const ROLES = Object.freeze([SCORER, COACH]);

/** Every role on the picker, placeholders last. */
export const PICKER_ROLES = Object.freeze([...ROLES, SPECTATOR]);
