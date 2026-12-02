import { MatchController } from '../controllers/MatchController.js';
import { cx, h } from '../core/dom.js';
import { Selection } from '../core/Selection.js';
import { View } from '../core/View.js';
import { Court } from '../components/Court.js';
import { EventLog } from '../components/EventLog.js';
import { Scoreboard } from '../components/Scoreboard.js';
import { StatsTable } from '../components/StatsTable.js';
import { Tabs } from '../components/Tabs.js';
import { Toast } from '../ui/Toast.js';

const TABS = [
  { id: 'court', label: 'Court' },
  { id: 'stats', label: 'Stats' },
  { id: 'log', label: 'Log' },
];

/**
 * Everything the scorer and coach screens have in common. Subclasses fill in
 * the role-specific parts (template-method pattern):
 *
 *   role                   'scorer' | 'coach'
 *   controls()             the panel under the scoreboard
 *   onCourtSelect()        what tapping an on-court player does (or null)
 *   courtFooter(side)      extra content under a team's court
 *   onStartSet()           what "Start next set" does
 */
export class MatchView extends View {
  activeTab = 'court';
  selection = new Selection();

  constructor(ctx, params) {
    super(ctx, params);
    const match = ctx.matches.get(params.id);
    this.controller = match ? new MatchController(match, ctx.matches) : null;
    if (!this.controller) return;

    this.own(this.controller.on('change', () => this.refresh()))
      .own(this.controller.on('error', (message) => Toast.error(message)))
      .own(this.selection.on('change', () => this.refresh()))
      .own(ctx.matches.on('change', ({ external }) => external && this.controller.reload()));
  }

  // ---- hooks ------------------------------------------------------------
  get role() {
    throw new Error('role not implemented');
  }
  controls() {
    return null;
  }
  onCourtSelect() {
    return null;
  }
  courtFooter() {
    return null;
  }
  onStartSet() {
    this.controller.startSet();
  }

  // ---- shared -----------------------------------------------------------
  get match() {
    return this.controller.match;
  }

  get title() {
    return this.controller ? this.match.title : 'Match not found';
  }

  render() {
    if (!this.controller) return this.#notFound();
    return h(
      'div',
      { class: 'flex col' },
      this.#header(),
      h(
        'main',
        { class: 'flex col gap-4 p-4 mx-auto w-full max-w-lg' },
        new Scoreboard(this.match).render(),
        this.#flow(),
        this.controls(),
        new Tabs({
          tabs: TABS,
          active: this.activeTab,
          onChange: (id) => {
            this.activeTab = id;
            this.refresh();
          },
        }).render(),
        this.#panel(),
      ),
    );
  }

  #header() {
    const { id } = this.match;
    const back = this.match.tournamentId ? `#/tournament/${this.match.tournamentId}` : '#/';
    const roleLink = (role, label) =>
      h(
        'a',
        {
          class: cx('btn btn-sm', this.role === role && 'btn-primary'),
          href: `#/match/${id}/${role}`,
          'aria-current': this.role === role ? 'page' : null,
        },
        label,
      );

    return h(
      'header',
      { class: 'sticky-top bg-surface border-b flex items-center gap-3 px-3 py-2' },
      h('a', { class: 'btn btn-ghost btn-sm', href: back, 'aria-label': 'Back' }, '←'),
      h('span', { class: 'grow truncate bold text-sm' }, this.match.title),
      roleLink('scorer', 'Scorer'),
      roleLink('coach', 'Coach'),
    );
  }

  /** Banner for "between sets" and "finished". Null while a set is live. */
  #flow() {
    const { state } = this.match;
    if (state.status === 'live') return null;
    if (state.status === 'finished') {
      const winner = this.match.team(state.winner).name;
      return h(
        'section',
        { class: `card side-${state.winner} border-side flex col items-center gap-2 text-center` },
        h('span', { class: 'text-xs upper text-muted' }, 'Match over'),
        h('span', { class: 'text-xl bold text-side' }, `${winner} win`),
        h('span', { class: 'text-lg tabular' }, `${state.setsWon.home}–${state.setsWon.away}`),
        h('button', { class: 'btn btn-sm', onClick: () => this.controller.undo() }, 'Undo last point'),
      );
    }
    return h(
      'section',
      { class: 'card flex col gap-3 items-center text-center' },
      h('span', { class: 'text-sm text-muted' }, `Set ${state.current.number} complete`),
      h(
        'button',
        { class: 'btn btn-primary btn-lg w-full', onClick: () => this.onStartSet() },
        `Start set ${state.nextSetNumber}`,
      ),
      h('button', { class: 'btn btn-sm btn-ghost', onClick: () => this.controller.undo() }, 'Undo last point'),
    );
  }

  #panel() {
    if (this.activeTab === 'stats') return new StatsTable(this.match).render();
    if (this.activeTab === 'log') return new EventLog(this.match).render();
    return h(
      'div',
      { class: 'grid cols-auto gap-4' },
      ...['home', 'away'].map((side) =>
        new Court({
          match: this.match,
          side,
          selection: this.selection,
          onSelect: this.onCourtSelect(),
          footer: this.courtFooter(side),
          showStats: true,
        }).render(),
      ),
    );
  }

  /** Timeout button shared by both roles. */
  timeoutButton(side, extraClass = '') {
    const { state, config } = this.match;
    const left = config.timeoutsPerSet - (state.current?.timeouts[side] ?? 0);
    return h(
      'button',
      {
        class: cx('btn', extraClass),
        disabled: !state.isLive || left <= 0,
        onClick: () => this.controller.timeout(side),
      },
      `Timeout (${left})`,
    );
  }

  #notFound() {
    return h(
      'main',
      { class: 'flex col gap-4 p-4 items-center text-center' },
      h('h1', {}, 'Match not found'),
      h('a', { class: 'btn btn-primary', href: '#/' }, 'Home'),
    );
  }
}
