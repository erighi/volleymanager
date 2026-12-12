import { h } from '../core/dom.js';
import { Scoreboard } from '../components/Scoreboard.js';
import { SignaturePad } from '../components/SignaturePad.js';
import { MatchRosterEditor } from '../components/MatchRosterEditor.js';
import { openMatchRosterDialog } from '../ui/MatchRosterDialog.js';
import { SignedDialog, SubstitutionDialog, TimeoutRequestDialog } from '../ui/dialogs.js';
import { TimeoutTimer } from '../ui/TimeoutTimer.js';
import { MatchView } from './MatchView.js';

/**
 * Fast, thumb-friendly point entry. The scorer records that a team won the rally and
 * nothing about how: no players to tap, no point types. (Who scored and how is the
 * coach's business.)
 */
export class ScorerView extends MatchView {
  get hasMatchRecap() {
    return true;
  }

  get canShare() {
    return true;
  }

  /** The courts sit under the scoreboard, so the only tab left is the log. */
  get courtsUnderScore() {
    return true;
  }

  tabs() {
    return [{ id: 'log', label: 'Log' }];
  }

  /** The scorer sits courtside: teams appear left and right as they are on court, and swap when they do. */
  sidesOnScreen() {
    const { leftSide, rightSide } = this.match.state;
    return [leftSide, rightSide];
  }

  courtSideLabel(side) {
    return side === this.match.state.leftSide ? 'Left court' : 'Right court';
  }

  /** Tap a player on court to substitute them: the same gesture as the coach's. */
  onCourtSelect() {
    return (side, playerId) => SubstitutionDialog.open(this.controller, side, playerId);
  }

  /** The timeout buttons sit in the scoreboard, under each team's timeout pips, well away from the +1 buttons. */
  scoreboard() {
    return new Scoreboard(this.match, this.sidesOnScreen(), { underTeam: (side) => this.timeoutButton(side, 'btn-sm'), history: false }).render();
  }

  /** The scorer acknowledges the request: only then is the timeout recorded and the countdown started. */
  requestTimeout(side) {
    TimeoutRequestDialog.open(this.controller, side, (confirmed) => this.onTimeout(confirmed));
  }

  /** A timeout starts a 30 second countdown that flashes for its last 5 seconds. */
  onTimeout(side) {
    TimeoutTimer.start(side, this.match.team(side).name);
  }

  /** Until the first whistle the rosters can still be changed: one button per team. After that, no changes are possible. */
  #rosterButtons() {
    const { state } = this.match;
    if (state.current) return null;
    return h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'Team rosters' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Team rosters'),
      h('span', { class: 'text-xs text-muted' }, 'A roster can be changed until the match starts.'),
      this.sidesOnScreen().map((side) => {
        const team = this.match.team(side);
        const roster = new MatchRosterEditor(12, team);
        return h(
          'div',
          { class: `side-${side} flex items-center gap-2` },
          h(
            'button',
            {
              class: 'btn grow',
              type: 'button',
              'aria-label': `${team.name} roster`,
              onClick: () =>
                openMatchRosterDialog({
                  title: `${team.name} roster`,
                  roster,
                  save: (entries) => this.controller.updateRoster(side, entries),
                  onSign: (png) => this.controller.signRoster(side, png),
                }),
            },
            `${team.name} roster · ${roster.summary()}`,
          ),
          h('span', { class: state.rosterSignatures[side] ? 'chip chip-done' : 'chip' }, state.rosterSignatures[side] ? 'Signed' : 'Not signed'),
        );
      }),
    );
  }

  /** A box to sign in. Once saved, the scoresheet shows where the signature went. */
  #signer(label, save, sideClass = '') {
    return h(
      'div',
      { class: `${sideClass} flex col gap-2`, 'aria-label': label },
      h('span', { class: 'text-sm bold text-side' }, label),
      new SignaturePad({ label, onSave: save }).render(),
    );
  }

  /** Saves a signature, then pops up the scoresheet with the box it was saved in. */
  #saved(ok, highlight, where) {
    if (ok) SignedDialog.open(this.match, { highlight, where });
  }

  /**
   * The signatures still missing: the coach or captain of each team signs the roster they handed in. A signature that is
   * saved leaves this page (it is on the scoresheet), and the section goes when nothing is left to sign. The signatures
   * after the match are in the end-of-match recap.
   */
  rosterSignatures() {
    const { state } = this.match;
    const name = (side) => this.match.team(side).name;
    const roster = this.sidesOnScreen()
      .filter((side) => !state.rosterSignatures[side])
      .map((side) =>
        this.#signer(
          `${name(side)}: coach or captain`,
          (png) => this.#saved(this.controller.signRoster(side, png), `roster-${side}`, `the "Captain or coach signature" box under the ${name(side)} roster`),
          `side-${side}`,
        ),
      );
    const section = (title, boxes) =>
      boxes.length ? h('section', { class: 'card flex col gap-3', 'aria-label': title }, h('h2', { class: 'text-sm upper text-muted bold' }, title), boxes) : null;
    const sections = [this.#rosterButtons(), section('Roster signatures', roster)].filter(Boolean);
    return sections.length ? h('div', { class: 'flex col gap-4' }, sections) : null;
  }

  controls() {
    const { state } = this.match;
    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Scoring' },
      h(
        'div',
        { class: 'grid cols-2 gap-3' },
        this.sidesOnScreen().map((side) =>
          h(
            'div',
            { class: `side-${side} flex col gap-2` },
            h(
              'button',
              {
                class: 'btn btn-side btn-lg',
                disabled: !state.isLive,
                onClick: () => this.controller.score(side),
              },
              `+1 ${this.match.team(side).name}`,
            ),
          ),
        ),
      ),
      h('p', { class: 'text-xs text-muted text-center' }, 'To substitute, tap a player on the court.'),
      this.#manualControls(),
      h(
        'button',
        { class: 'btn btn-danger', onClick: () => this.controller.undo() },
        'Undo last action',
      ),
    );
  }

  /** Open rules have no automatic ending, so the scorer closes sets and the match. */
  #manualControls() {
    const { state, config } = this.match;
    if (config.isAutomatic) return null;
    return h(
      'div',
      { class: 'grid cols-2 gap-3' },
      h(
        'button',
        { class: 'btn', disabled: !state.isLive, onClick: () => this.controller.endSet() },
        'End set',
      ),
      h(
        'button',
        {
          class: 'btn',
          disabled: state.status !== 'between_sets',
          onClick: () => confirm('End the match now?') && this.controller.endMatch(),
        },
        'End match',
      ),
    );
  }
}
