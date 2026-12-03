import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { Match } from '../models/Match.js';
import { Team } from '../models/Team.js';
import { attempt, field, formShell, rulesetPicker } from './formKit.js';

export class NewMatchView extends View {
  get title() {
    return 'New match';
  }

  render() {
    const defaultRoster = Team.withDefaultRoster('x').rosterText;
    const home = h('input', { class: 'input', value: 'Home', required: true });
    const away = h('input', { class: 'input', value: 'Away', required: true });
    const homeRoster = h('textarea', { class: 'textarea', value: defaultRoster });
    const awayRoster = h('textarea', { class: 'textarea', value: defaultRoster });
    const rules = rulesetPicker(this.ctx.rulesets, this.role);
    const serve = h(
      'select',
      { class: 'select' },
      h('option', { value: 'home' }, 'Home'),
      h('option', { value: 'away' }, 'Away'),
    );

    const teamBlock = (side, name, roster) =>
      h(
        'fieldset',
        { class: `side-${side} border rounded p-3 flex col gap-3` },
        h('legend', { class: 'text-sm bold text-side px-2' }, side === 'home' ? 'Home team' : 'Away team'),
        field('Name', name),
        field('Roster', roster, 'One per line: shirt number, then name. The first six start.'),
      );

    const submit = (event) => {
      event.preventDefault();
      const match = attempt(() => {
        const config = rules.selected().toConfig();
        const homeTeam = Team.fromRoster(home.value, homeRoster.value);
        const awayTeam = Team.fromRoster(away.value, awayRoster.value);
        return Match.create({ config, home: homeTeam, away: awayTeam, serving: serve.value });
      });
      if (!match) return;
      this.ctx.matches.save(match);
      Router.go(this.role.path('match', match.id));
    };

    return formShell(
      'New match',
      h(
        'form',
        { class: 'flex col gap-4', onSubmit: submit },
        teamBlock('home', home, homeRoster),
        teamBlock('away', away, awayRoster),
        rules.node,
        field('First serve', serve),
        h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Start match'),
      ),
      this.role.href(),
    );
  }
}
