import { h } from '../core/dom.js';
import { Router } from '../core/Router.js';
import { View } from '../core/View.js';
import { MatchConfig } from '../models/MatchConfig.js';
import { Ruleset } from '../models/Ruleset.js';
import { Toast } from '../ui/Toast.js';
import { attempt, field } from './formKit.js';

const BEST_OF = [
  ['', 'Open (any number of sets)'],
  ['1', 'Single set'],
  ['3', 'Best of 3'],
  ['5', 'Best of 5'],
  ['7', 'Best of 7'],
];

/** Create, edit or (for built-ins) just view a ruleset. */
export class RulesetFormView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.isNew = !params.id;
    this.ruleset = this.isNew ? ctx.rulesets.default.duplicate('') : ctx.rulesets.get(params.id);
  }

  get title() {
    return this.isNew ? 'New ruleset' : (this.ruleset?.name ?? 'Ruleset');
  }

  render() {
    const back = this.role.href('settings');
    const { ruleset } = this;
    if (!ruleset) {
      return h(
        'main',
        { class: 'flex col gap-4 p-4 items-center' },
        h('h1', {}, 'Ruleset not found'),
        h('a', { class: 'btn btn-primary', href: back }, 'Back to settings'),
      );
    }

    const locked = ruleset.locked;
    const cfg = ruleset.config;
    const inputs = {};

    /** A text/number input remembered under `key`. */
    const input = (key, props = {}) =>
      (inputs[key] = h('input', { class: 'input', disabled: locked, ...props }));
    const number = (key, value, placeholder) =>
      input(key, { type: 'number', inputmode: 'numeric', min: '0', value: value ?? '', placeholder });

    inputs.name = input('name', {
      value: this.isNew ? '' : ruleset.name,
      placeholder: 'e.g. Club league',
      required: !locked,
      maxlength: '40',
    });
    inputs.description = h('textarea', {
      class: 'textarea',
      rows: 2,
      disabled: locked,
      value: this.isNew ? '' : ruleset.description,
      placeholder: 'Optional notes',
    });
    inputs.bestOf = h(
      'select',
      { class: 'select', disabled: locked },
      BEST_OF.map(([value, label]) =>
        h('option', { value, selected: String(cfg.bestOf ?? '') === value }, label),
      ),
    );
    inputs.setPoints = number('setPoints', cfg.setPoints, 'Open: scorer ends each set');
    inputs.setCap = number('setCap', cfg.setCap, 'No cap');
    inputs.tieBreakPoints = number('tieBreakPoints', cfg.tieBreakPoints, 'Same as points to win');
    inputs.tieBreakCap = number('tieBreakCap', cfg.tieBreakCap, 'No cap');
    inputs.timeLimitMin = number('timeLimitMin', cfg.timeLimitMin, 'No time limit');
    inputs.timeoutsPerSet = number('timeoutsPerSet', cfg.timeoutsPerSet, 'Unlimited');
    inputs.subsPerSet = number('subsPerSet', cfg.subsPerSet, 'Unlimited');

    const toggle = (key, label, hint) =>
      h(
        'label',
        { class: 'flex items-center gap-3' },
        (inputs[key] = h('input', { class: 'check', type: 'checkbox', disabled: locked, checked: cfg[key] })),
        h(
          'span',
          { class: 'flex col' },
          h('span', { class: 'text-sm bold' }, label),
          h('span', { class: 'text-xs text-muted' }, hint),
        ),
      );

    const group = (title, ...children) =>
      h(
        'section',
        { class: 'card flex col gap-3' },
        h('h2', { class: 'text-sm upper text-muted bold' }, title),
        ...children,
      );

    const form = h(
      'form',
      {
        class: 'flex col gap-4',
        onSubmit: (event) => {
          event.preventDefault();
          if (!locked) this.#save(inputs);
        },
      },
      locked
        ? h(
            'p',
            { class: 'card text-sm' },
            'This ruleset is built in and locked. Duplicate it to make your own version.',
          )
        : null,
      group('Name', field('Name', inputs.name), field('Description', inputs.description)),
      group(
        'Sets',
        field('Number of sets', inputs.bestOf, 'Best of N: the first side to win the majority wins the match.'),
      ),
      group(
        'Scoring',
        field('Points to win a set', inputs.setPoints, 'Leave blank for open rules. The scorer then ends sets by hand.'),
        field('Capped points to win', inputs.setCap, 'e.g. 21 capped to 23: reaching 23 wins even without a 2-point lead.'),
        field('Tie-break points (deciding set)', inputs.tieBreakPoints, 'Leave blank to play it to the same points as other sets.'),
        field('Tie-break cap', inputs.tieBreakCap, 'Cap for the deciding set. Blank for none.'),
      ),
      group(
        'Time and limits',
        field('Match time limit (minutes)', inputs.timeLimitMin, 'The match clock starts at the first whistle. Blank for none.'),
        field('Timeouts per team per set', inputs.timeoutsPerSet, 'Blank for unlimited.'),
        field('Substitutions per team per set', inputs.subsPerSet, 'Blank for unlimited.'),
      ),
      group(
        'Extras',
        toggle('fivePlayerRule', '5 player rule', 'A team that is a player short may play on with five. A ghost takes position 6 and rotates; when it reaches position 1 the team loses the serve (no point to the other team).'),
        toggle('mvp', 'MVP', 'Saved with the ruleset. Behaviour will be defined later.'),
      ),
      locked
        ? h('button', { class: 'btn btn-primary btn-lg', type: 'button', onClick: () => this.#duplicate() }, 'Duplicate to customise')
        : h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, this.isNew ? 'Create ruleset' : 'Save changes'),
    );

    return h(
      'main',
      { class: `side-${this.role.id} flex col gap-4 p-4 mx-auto w-full max-w-sm` },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-back', href: back, 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold truncate' }, this.isNew ? 'New ruleset' : ruleset.name),
      ),
      form,
    );
  }

  #save(inputs) {
    const name = inputs.name.value.trim();
    const saved = attempt(() => {
      const config = new MatchConfig({
        name,
        bestOf: inputs.bestOf.value,
        setPoints: inputs.setPoints.value,
        setCap: inputs.setCap.value,
        tieBreakPoints: inputs.tieBreakPoints.value,
        tieBreakCap: inputs.tieBreakCap.value,
        winBy: this.ruleset.config.winBy,
        timeLimitMin: inputs.timeLimitMin.value,
        timeoutsPerSet: inputs.timeoutsPerSet.value,
        subsPerSet: inputs.subsPerSet.value,
        fivePlayerRule: inputs.fivePlayerRule.checked,
        mvp: inputs.mvp.checked,
      });
      return this.ctx.rulesets.save(
        new Ruleset({
          id: this.isNew ? undefined : this.ruleset.id,
          name,
          description: inputs.description.value,
          config,
          template: this.isNew ? false : this.ruleset.template,
        }),
      );
    });
    if (!saved) return;
    Toast.show(`Saved "${saved.name}"`);
    Router.go(this.role.path('settings'));
  }

  #duplicate() {
    const copy = attempt(() => this.ctx.rulesets.duplicate(this.ruleset.id));
    if (copy) Router.go(this.role.path('settings', 'ruleset', copy.id));
  }
}
