/**
 * A way of using the app. Each role owns a URL space (`/scorer/...`,
 * `/coach/...`), so links, deep links and reloads always stay in the same
 * role. Roles carry only identity and wording; behaviour lives in the views
 * registered for them in App.js.
 */
export class Role {
  constructor({ id, label, icon, tagline, summary }) {
    this.id = id;
    this.label = label;
    this.icon = icon;
    this.tagline = tagline; // one line under the home title
    this.summary = summary; // what the role is for, shown on the picker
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
  tagline: 'Record every point, timeout and stat as it happens.',
  summary: 'Courtside. Enter points, credit players, keep the official record.',
});

export const COACH = new Role({
  id: 'coach',
  label: 'Coach',
  icon: '🎯',
  tagline: 'Follow the match and manage your team from the bench.',
  summary: 'From the bench. Follow the match, make substitutions, set lineups.',
});

export const ROLES = Object.freeze([SCORER, COACH]);
