import { MatchController } from '../controllers/MatchController.js';
import { cx, h } from '../core/dom.js';
import { Selection } from '../core/Selection.js';
import { View } from '../core/View.js';
import { Court } from '../components/Court.js';
import { EventLog } from '../components/EventLog.js';
import { Breadcrumbs } from '../components/Breadcrumbs.js';
import { GHOST_ID } from '../models/constants.js';
import { Scoreboard } from '../components/Scoreboard.js';
import { Tabs } from '../components/Tabs.js';
import { EndSetEarlyDialog, FivePlayersDialog, RemarkDialog, RemovePointsDialog, LineupDialog, MatchDetailsDialog, MatchRecapDialog, PhaseReviewDialog, SetRecapDialog, SwitchSidesDialog, TossDialog } from '../ui/dialogs.js';
import { SIDES } from '../models/constants.js';
import { Toast } from '../ui/Toast.js';
import { Modal } from '../ui/Modal.js';
import { QrCode } from '../core/QrCode.js';
import { QrImage } from '../components/QrImage.js';

/**
 * Everything the scorer and coach screens have in common. Subclasses fill in
 * the role-specific parts (template-method pattern):
 *
 *   scoreboard()           the score display at the top (default: the full live scoreboard)
 *   controls()             the panel under the scoreboard
 *   tabs()                 which tabs this role has: [{ id, label }]
 *   panel(tabId)           content of a role-specific tab (null = use the shared one)
 *   onCourtSelect()        what tapping an on-court player does (or null)
 *   sidesOnScreen()        left-to-right order of the teams (default: home, away)
 *   courtSideLabel(side)   "Left court" / "Right court" tag on a court, or null
 *   courtFooter(side)      extra content under a team's court
 *   courtBadge()           (player) => short text shown on a court slot, or null
 */
export class MatchView extends View {
  activeTab = 'court';
  selection = new Selection();

  constructor(ctx, params) {
    super(ctx, params);
    const match = this.matches.get(params.id);
    this.controller = match ? new MatchController(match, this.matches) : null;
    if (!this.controller) return;

    this.swapSeen = this.swapKey();
    this.setsDone = this.finishedSets();
    this.matchOver = this.match.state.status === 'finished';
    this.awaitingEnd = this.match.state.status === 'awaiting_end';
    this.own(this.controller.on('change', () => this.#announceSwap()))
      .own(this.controller.on('error', (message) => Toast.error(message)))
      .own(this.selection.on('change', () => this.refresh()))
      .own(this.matches.on('change', ({ external }) => external && this.controller.reload()));
    // Stay current with the server in the background; a failure never reaches the match screen.
    if (ctx.eventSync) {
      this.own(ctx.eventSync.open(this.role.id, params.id));
      this.own(ctx.eventSync.on('change', () => (this.#updateSyncNote(), this.onSyncChange())));
    }
  }

  // ---- hooks ------------------------------------------------------------
  /** The live scoreboard: what a spectator sees. Roles with a working screen of their own replace it. */
  scoreboard() {
    return new Scoreboard(this.match, this.sidesOnScreen()).render();
  }
  controls() {
    return null;
  }
  tabs() {
    return [
      { id: 'court', label: 'Court' },
      { id: 'log', label: 'Log' },
    ];
  }
  panel() {
    return null;
  }
  courtBadge() {
    return null;
  }
  /** Whether player names appear on the pies and in the reviews. The spectator's board shows numbers only. */
  get showsNames() {
    return true;
  }
  onCourtSelect() {
    return null;
  }
  courtFooter() {
    return null;
  }
  /** Whether this screen can hand out a live spectator link (the scorer's, when signed in to the backend). */
  get canShare() {
    return false;
  }
  /** Make a spectator link for this match and show it with its QR code. */
  async #share() {
    try {
      const token = await this.ctx.eventSync.share(this.match.id);
      const link = `${window.location.origin}${window.location.pathname}#/watch/${token}`;
      const qr = QrCode.fits(link) ? QrCode.encode(link) : null;
      Modal.open('Live link for spectators', () =>
        h(
          'div',
          { class: 'flex col gap-3 items-center text-center' },
          qr ? new QrImage(qr, 'QR code of the live link', { class: 'qr-image' }).render() : null,
          h('input', { class: 'input', readonly: true, value: link, 'aria-label': 'Live link', onFocus: (e) => e.target.select() }),
          h('span', { class: 'text-xs text-muted' }, 'Anyone with this link sees the score, lineups, timeouts, substitutions and cards live. Spectators see the pies with shirt numbers only (no player names), the set scores, timeouts and substitutions. Coach notes and scouting are never shared.'),
        ),
      );
    } catch (error) {
      Toast.error(error.message);
    }
  }

  /** Whether the end of the match brings up the match recap (with notes). Only the scorer's screen does. */
  get hasMatchRecap() {
    return false;
  }
  /** Whether the end of the match brings up the recap even though this screen does not confirm anything (the coach's). */
  get showsEndRecap() {
    return false;
  }
  /** Whether the breadcrumbs carry a Scoresheet link (the scorer's official sheet). */
  get hasScoresheet() {
    const { scoresheet } = this.role;
    return scoresheet === 'always' || (scoresheet === 'finished' && this.match.state.status === 'finished');
  }
  /** The teams whose starting lineup is asked for (default: both). */
  lineupSides() {
    return SIDES;
  }

  sidesOnScreen() {
    return ['home', 'away'];
  }
  courtSideLabel() {
    return null;
  }

  // ---- shared -----------------------------------------------------------
  /** Set number once the teams have changed sides in the live deciding set, else null. */
  swapKey() {
    const set = this.match.state.current;
    return set?.swapped ? set.number : null;
  }

  /** How many sets have been won so far. */
  finishedSets() {
    return this.match.state.sets.filter((set) => set.winner).length;
  }

  /** Tell the user at the moment the teams must change sides (8 points in a deciding set), then redraw. */
  #announceSwap() {
    const key = this.swapKey();
    const justSwapped = Boolean(key && key !== this.swapSeen);
    this.swapSeen = key;
    const done = this.finishedSets();
    const justFinished = done > this.setsDone ? this.match.state.sets.filter((set) => set.winner).at(-1) : null;
    this.setsDone = done;
    const { state } = this.match;
    const over = state.status === 'finished';
    const awaiting = state.status === 'awaiting_end';
    const wasAwaiting = this.awaitingEnd;
    // The recap comes up when a set or the match is decided (to be confirmed), or, for a match that ends by itself, when it ends.
    const justDecided = awaiting && !wasAwaiting;
    const justOver = over && !this.matchOver && !wasAwaiting;
    this.matchOver = over;
    this.awaitingEnd = awaiting;
    this.refresh();
    if (justSwapped) SwitchSidesDialog.open(this.match);
    const controller = this.readOnly ? null : this.controller; // remarks can be added in the recaps
    if (this.hasMatchRecap && (justDecided || justOver)) {
      // The deciding set gets one recap of the whole match instead of two stacked popups.
      if (state.decided?.kind === 'set') SetRecapDialog.open(this.match, state.decided.set, { controller: this.controller });
      else MatchRecapDialog.open(this.controller);
    } else if (this.showsEndRecap && justOver && !this.readOnly) MatchRecapDialog.open(this.controller);
    else if (justFinished && !awaiting && !wasAwaiting) SetRecapDialog.open(this.match, justFinished.number, { controller });
  }

  /** A read-only role (the spectator) can look at everything and change nothing. */
  get readOnly() {
    return Boolean(this.role.follows);
  }

  get match() {
    return this.controller.match;
  }

  get title() {
    return this.controller ? this.match.title : 'Match not found';
  }

  render() {
    if (!this.controller) return this.#notFound();
    // Before the first set there is no score or court yet: just the phases, details and what to do next.
    const started = Boolean(this.match.state.current);
    if (!this.tabs().some((t) => t.id === this.activeTab)) this.activeTab = this.tabs()[0].id;
    const main = started
      ? [
          this.scoreboard(),
          this.courtsUnderScore ? this.#courts() : this.#details(),
          this.#flow(),
          this.controls(),
          this.#setActions(),
          this.rosterSignatures(),
          new Tabs({
            tabs: this.tabs(),
            active: this.activeTab,
            onChange: (id) => {
              this.activeTab = id;
              this.refresh();
            },
          }).render(),
          this.#panel(),
        ]
      : [this.teamLinkCard(), this.#flow(), this.rosterSignatures(), this.#details()];
    return h(
      'div',
      { class: 'flex col' },
      this.#header(),
      h('main', { class: 'flex col gap-4 p-4 mx-auto w-full max-w-lg' }, ...main),
    );
  }

  /** "3 events not sent yet" or why the server refused them; empty when everything is on the server (or sync is off). */
  #syncNote() {
    const { eventSync, backend } = this.ctx;
    const role = this.role.follows ? null : this.role.id;
    if (!role || !backend?.canSync || (role === 'coach' && !eventSync.coachSharing)) return null; // a coach's data is not sent anywhere
    const s = eventSync.status(role, this.match.id);
    const text = s.blocked ? `Not sent: ${s.blocked}` : s.rejected.length ? `${s.rejected.length} event${s.rejected.length === 1 ? '' : 's'} refused by the server: ${s.rejected[0].reason}` : s.pending ? `${s.pending} event${s.pending === 1 ? '' : 's'} not sent yet (kept on this device)` : s.diverged ? `${s.diverged} undone event${s.diverged === 1 ? ' is' : 's are'} still in the shared log` : '';
    return h('span', { class: cx('text-xs', s.blocked || s.rejected.length ? 'text-danger' : 'text-muted'), role: 'status', 'aria-label': 'Sync status', 'data-sync-note': '' }, text);
  }

  #updateSyncNote() {
    const note = this.element?.querySelector('[data-sync-note]');
    const next = this.#syncNote();
    if (note && next) note.replaceWith(next);
    else if (note || next) this.refresh();
  }

  #header() {
    const { role } = this;
    const { tournamentId } = this.match;
    const back = tournamentId ? role.href('tournament', tournamentId) : role.href();

    return h(
      'header',
      { class: `side-${role.id} sticky-top bg-surface border-b flex col gap-1 px-3 py-2` },
      h(
        'div',
        { class: 'flex items-center gap-3' },
        h('a', { class: 'btn btn-ghost btn-back', href: back, 'aria-label': 'Back' }, '←'),
        h('span', { class: 'grow truncate bold text-sm' }, this.match.title),
        h('span', { class: 'chip chip-role' }, `${role.icon} ${role.label}`),
      ),
      this.#syncNote(),
      new Breadcrumbs(this.match, (item) => PhaseReviewDialog.open(this.match, item, { sides: this.lineupSides(), names: this.showsNames, onChange: this.#changeable(item) ? () => this.#change(item.kind) : null }), {
        sheetHref: this.hasScoresheet ? role.href('match', this.match.id, 'scoresheet') : null,
      }).render(),
    );
  }

  /** Date, venue and referee, with a way to fix them. Shared info. */
  #details() {
    const d = this.match.details;
    const line = (label, value) =>
      value
        ? h('span', { class: 'text-sm' }, h('span', { class: 'text-muted' }, `${label} `), value)
        : null;
    return h(
      'section',
      { class: 'card flex col gap-2', 'aria-label': 'Match details' },
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('h2', { class: 'text-sm upper text-muted bold' }, 'Match details'),
        this.readOnly ? null : h('button', { class: 'btn btn-sm', onClick: () => MatchDetailsDialog.open(this.controller) }, 'Edit'),
      ),
      d.isEmpty ? h('span', { class: 'text-sm text-muted' }, 'No date, venue or referee yet.') : null,
      line('When', d.dateLabel),
      line('Venue', d.venue),
      line('Referee', d.refereeLabel),
    );
  }

  /** Scorer and coach: stop the live set early (forfeit, venue safety, other) or take points off a team (a rotation fault awarded later). */
  #setActions() {
    if (this.readOnly) return null;
    const live = this.match.state.isLive;
    return h(
      'div',
      { class: 'flex wrap gap-2' },
      // where the details box is not shown, the details are edited from here
      this.courtsUnderScore ? h('button', { class: 'btn btn-sm', onClick: () => MatchDetailsDialog.open(this.controller) }, 'Match details') : null,
      h('button', { class: 'btn btn-sm', onClick: () => RemarkDialog.open(this.controller) }, 'Remarks'),
      this.canShare && this.ctx.backend?.canSync ? h('button', { class: 'btn btn-sm', onClick: () => this.#share() }, 'Share live link') : null,
      live ? h('button', { class: 'btn btn-sm', onClick: () => RemovePointsDialog.open(this.controller) }, 'Remove points') : null,
      live && this.match.config.fivePlayerRule && this.#someoneHasSix() ? h('button', { class: 'btn btn-sm', onClick: () => FivePlayersDialog.open(this.controller) }, '5 players') : null,
      live ? h('button', { class: 'btn btn-danger btn-sm', onClick: () => EndSetEarlyDialog.open(this.controller) }, 'End set early') : null,
    );
  }

  /** 5 player rule: the button is for teams that still have six on court. */
  #someoneHasSix() {
    const set = this.match.state.current;
    return Boolean(set) && ['home', 'away'].some((side) => !set.lineups[side].includes(GHOST_ID));
  }

  /** A section to sign the rosters in. Only the scorer has one. */
  /** The sync state changed (events sent, team name learned). Screens that show something derived from it can refresh. */
  onSyncChange() {}

  /** Before the match starts: the coach's chance to use a team from their own library (CoachView). */
  teamLinkCard() {
    return null;
  }

  rosterSignatures() {
    return null;
  }

  /** True when the two courts sit right under the scoreboard (and the match details box is left out). */
  get courtsUnderScore() {
    return false;
  }

  /** Reopens the recap of the latest finished set. */
  #recapButton() {
    const last = this.match.state.sets.filter((set) => set.winner).at(-1);
    return last
      ? h('button', { class: 'btn btn-sm', onClick: () => SetRecapDialog.open(this.match, last.number) }, `Set ${last.number} recap`)
      : null;
  }

  /** Banner for "between sets" and "finished". Null while a set is live. */
  #flow() {
    const { state } = this.match;
    if (state.status === 'live') return null;
    if (state.status === 'awaiting_end') return this.#decided(state);
    if (state.status === 'finished') {
      const winner = this.match.team(state.winner).name;
      return h(
        'section',
        { class: `card side-${state.winner} border-side flex col items-center gap-2 text-center` },
        h('span', { class: 'text-xs upper text-muted' }, 'Match over'),
        h('span', { class: 'text-xl bold text-side' }, `${winner} win`),
        h('span', { class: 'text-lg tabular' }, `${state.setsWon.home}–${state.setsWon.away}`),
        this.#recapButton(),
        this.hasMatchRecap || (this.showsEndRecap && !this.readOnly) ? h('button', { class: 'btn btn-sm', onClick: () => MatchRecapDialog.open(this.controller) }, 'Match recap') : null,
        this.readOnly ? null : h('button', { class: 'btn btn-sm', onClick: () => this.controller.undo() }, 'Undo last action'),
      );
    }
    // Between phases: a toss, a lineup or the first whistle is what comes next.
    const next = state.nextSetNumber;
    const toss = state.phase === 'toss';
    const deciding = this.match.config.isDecidingSet(next);
    const heading = state.current ? `Set ${state.current.number} complete` : 'Ready to start';
    const whistle = state.phase === 'whistle';
    if (this.readOnly) return this.#waiting(heading, state);
    const todo = whistle
      ? `Lineups are set. Start set ${next} at the referee's first whistle.`
      : toss
      ? deciding
        ? `Toss for the deciding set (set ${next})`
        : 'Start with the toss'
      : state.toss
        ? `${state.tossText(state.toss)} Set the lineup for set ${next}.`
        : `Teams change sides: ${this.match.team(state.leftSide).name} on the left. Set the lineup for set ${next}.`;
    return h(
      'section',
      { class: 'card flex col gap-3 items-center text-center' },
      h('span', { class: 'text-sm text-muted' }, heading),
      h('span', { class: 'bold' }, todo),
      this.#recapButton(),
      h(
        'button',
        { class: 'btn btn-primary btn-lg w-full', onClick: () => this.#openPhase() },
        whistle ? `First whistle · set ${next}` : toss ? 'Record toss' : `Lineup · set ${next}`,
      ),
      // Everything before the first whistle can still be changed, in any order
      state.toss || state.pendingLineups
        ? h(
            'div',
            { class: 'flex wrap gap-2 justify-center', 'aria-label': 'Change before the first whistle' },
            state.toss ? h('button', { class: 'btn btn-sm', onClick: () => this.#change('toss') }, 'Change toss') : null,
            state.pendingLineups ? h('button', { class: 'btn btn-sm', onClick: () => this.#change('lineup') }, 'Change lineup') : null,
          )
        : null,
      this.match.events.length
        ? h('button', { class: 'btn btn-sm btn-ghost', onClick: () => this.controller.undo() }, 'Undo last action')
        : null,
    );
  }

  /** Open the editor of a step that has been recorded but whose set has not started. */
  #change(kind) {
    if (kind === 'toss') TossDialog.open(this.controller);
    else LineupDialog.open(this.controller, { sides: this.lineupSides(), withFormation: this.role.canManageTeams });
  }

  /** Whether a step in the trail can still be changed: recorded, and its set has not started. */
  #changeable(item) {
    const { state } = this.match;
    if (this.readOnly || state.isLive || state.decided || state.winner || item.set !== state.nextSetNumber) return false;
    return (item.kind === 'toss' && Boolean(state.toss)) || (item.kind === 'lineup' && Boolean(state.pendingLineups));
  }

  /** A set or the match is decided but not recorded: the scorer confirms it (or undoes the last point). Others just wait. */
  #decided(state) {
    const { kind, side, set: number } = state.decided;
    const isSet = kind === 'set';
    const winner = this.match.team(side).name;
    const score = isSet ? `${state.current.score.home}–${state.current.score.away}` : `${state.setsWon.home}–${state.setsWon.away}`;
    const review = () => (isSet ? SetRecapDialog.open(this.match, number, { controller: this.controller }) : MatchRecapDialog.open(this.controller));
    const noun = isSet ? 'set' : 'match';
    return h(
      'section',
      { class: `card side-${side} border-side flex col items-center gap-2 text-center`, 'aria-label': isSet ? 'Set decided' : 'Match decided' },
      h('span', { class: 'text-xs upper text-muted' }, this.readOnly ? 'Waiting for the scorer to confirm' : isSet ? `Set ${number} decided` : 'Match decided'),
      h('span', { class: 'text-xl bold text-side' }, isSet ? `${winner} win set ${number} (${score})` : `${winner} win ${score}`),
      this.readOnly || !this.hasMatchRecap ? null : h('span', { class: 'text-sm text-muted' }, `The ${noun} is recorded when you confirm it.`),
      this.hasMatchRecap ? h('button', { class: 'btn btn-primary btn-lg w-full', onClick: review }, `Review and end the ${noun}`) : null,
      this.readOnly ? null : h('button', { class: 'btn btn-sm', onClick: () => this.controller.undo() }, 'Undo last action'),
    );
  }

  /** Between phases, as a spectator sees it: what the scorer is getting ready, with nothing to press. */
  #waiting(heading, state) {
    const next = state.nextSetNumber;
    const text = {
      toss: 'Waiting for the toss.',
      lineup: `Waiting for the lineups for set ${next}.`,
      whistle: `Lineups are set. Set ${next} starts at the first whistle.`,
    }[state.phase];
    return h(
      'section',
      { class: 'card flex col gap-3 items-center text-center' },
      h('span', { class: 'text-sm text-muted' }, heading),
      h('span', { class: 'bold' }, text),
      this.#recapButton(),
    );
  }

  /** The dialog for the current phase: the toss, the lineup, or the whistle that starts the set. */
  #openPhase() {
    const { phase } = this.match.state;
    if (phase === 'toss') TossDialog.open(this.controller);
    else if (phase === 'whistle') this.controller.startSet();
    else LineupDialog.open(this.controller, { sides: this.lineupSides(), withFormation: this.role.canManageTeams });
  }

  #panel() {
    const custom = this.panel(this.activeTab);
    if (custom) return custom;
    if (this.activeTab === 'log') return new EventLog(this.match).render();
    return this.#courts();
  }

  /** The two courts, left and right in sidesOnScreen() order. */
  #courts() {
    return h(
      'div',
      { class: 'grid cols-2 gap-2' }, // the two courts sit left and right, in sidesOnScreen() order
      ...this.sidesOnScreen().map((side) =>
        new Court({
          match: this.match,
          side,
          label: this.courtSideLabel(side),
          selection: this.selection,
          onSelect: this.onCourtSelect(),
          footer: this.courtFooter(side),
          badge: this.courtBadge(),
          names: this.showsNames,
        }).render(),
      ),
    );
  }

  /** A team asks for a timeout. By default it is recorded at once; the scorer confirms it in a popup first. */
  requestTimeout(side) {
    if (this.controller.timeout(side)) this.onTimeout(side);
  }

  /** Called after a timeout was recorded for `side`. Subclasses can react (the scorer starts the countdown). */
  onTimeout() {}

  /** Timeout button shared by both roles. */
  timeoutButton(side, extraClass = '') {
    const { state, config } = this.match;
    const limit = config.timeoutsPerSet;
    const left = limit === null ? null : limit - (state.current?.timeouts[side] ?? 0);
    return h(
      'button',
      {
        class: cx('btn', extraClass),
        disabled: !state.isLive || (left !== null && left <= 0),
        onClick: () => this.requestTimeout(side),
      },
      `Timeout (${left ?? '∞'})`,
    );
  }

  #notFound() {
    return h(
      'main',
      { class: 'flex col gap-4 p-4 items-center text-center' },
      h('h1', {}, 'Match not found'),
      h('a', { class: 'btn btn-primary', href: this.role.href() }, 'Home'),
    );
  }
}
