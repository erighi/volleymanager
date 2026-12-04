import { h } from '../core/dom.js';
import { THEMES, VIEW_TYPES } from '../core/Settings.js';
import { View } from '../core/View.js';
import { Segmented } from '../components/Segmented.js';
import { describeUpdate } from '../components/UpdateNotice.js';
import { attempt } from './formKit.js';
import { Toast } from '../ui/Toast.js';

/** Preferences and rulesets. Identical for both roles; links stay inside the role. */
export class SettingsView extends View {
  constructor(ctx, params) {
    super(ctx, params);
    this.own(ctx.updater.on('change', () => this.refresh()))
      .own(ctx.settings.on('change', () => this.refresh()))
      .own(ctx.rulesets.on('change', () => this.refresh()));
  }

  get title() {
    return 'Settings';
  }

  render() {
    return h(
      'main',
      { class: `side-${this.role.id} flex col gap-5 p-4 mx-auto w-full max-w-lg` },
      h(
        'header',
        { class: 'flex items-center gap-2' },
        h('a', { class: 'btn btn-ghost btn-sm', href: this.role.href(), 'aria-label': 'Back' }, '←'),
        h('h1', { class: 'bold grow' }, 'Settings'),
        h('span', { class: 'chip chip-role' }, `${this.role.icon} ${this.role.label}`),
      ),
      this.#appearance(),
      this.#rulesets(),
      this.#about(),
    );
  }

  #about() {
    const { updater, dataVersion } = this.ctx;
    const state = updater.state;
    const canInstall = state.status === 'available' || state.status === 'reload';
    return h(
      'section',
      { class: 'card flex col gap-3', 'aria-label': 'About' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'About'),
      h(
        'div',
        { class: 'flex items-center justify-between' },
        h('span', { class: 'bold' }, 'Volley Keeper'),
        h('span', { class: 'chip tabular', 'aria-label': 'Running version' }, `v${state.running}`),
      ),
      h('p', { class: 'text-sm', 'aria-live': 'polite' }, describeUpdate(state)),
      dataVersion.isNewerThanApp
        ? h('p', { class: 'text-sm text-danger' }, `Saved data comes from version ${dataVersion.previous}, newer than this app.`)
        : null,
      h(
        'div',
        { class: 'flex gap-2' },
        h(
          'button',
          { class: 'btn btn-sm grow', disabled: state.status === 'checking' || state.status === 'unsupported', onClick: () => updater.check() },
          'Check for updates',
        ),
        canInstall
          ? h('button', { class: 'btn btn-primary btn-sm grow', onClick: () => updater.apply() }, state.status === 'reload' ? 'Reload' : 'Update now')
          : null,
      ),
      h('span', { class: 'text-xs text-muted' }, 'Versions follow semantic versioning (major.minor.patch). The app works offline; updating needs a connection.'),
    );
  }

  #appearance() {
    const { settings } = this.ctx;
    return h(
      'section',
      { class: 'card flex col gap-4', 'aria-label': 'Appearance' },
      h('h2', { class: 'text-sm upper text-muted bold' }, 'Appearance'),
      h(
        'div',
        { class: 'flex col gap-2' },
        h('span', { class: 'text-sm' }, 'Theme'),
        new Segmented({
          label: 'Theme',
          options: THEMES,
          value: settings.theme,
          onChange: (theme) => settings.set({ theme }),
        }).render(),
      ),
      h(
        'div',
        { class: 'flex col gap-2' },
        h('span', { class: 'text-sm' }, 'View type'),
        new Segmented({
          label: 'View type',
          options: VIEW_TYPES,
          value: settings.viewType,
          onChange: (viewType) => settings.set({ viewType }),
        }).render(),
        h('span', { class: 'text-xs text-muted' }, 'Compact tightens spacing. More view types will be added after testing.'),
      ),
    );
  }

  #rulesets() {
    const { rulesets } = this.ctx;
    return h(
      'section',
      { class: 'flex col gap-3', 'aria-label': 'Rulesets' },
      h(
        'div',
        { class: 'flex items-center justify-between gap-3' },
        h('h2', { class: 'text-sm upper text-muted bold' }, 'Match rulesets'),
        h('a', { class: 'btn btn-side btn-sm', href: this.role.href('settings', 'ruleset', 'new') }, 'New ruleset'),
      ),
      h(
        'p',
        { class: 'text-xs text-muted' },
        'Pick a ruleset when you create a match or tournament. Changing a ruleset later never alters matches that already exist.',
      ),
      rulesets.all().map((ruleset) => this.#card(ruleset)),
      h(
        'button',
        {
          class: 'btn btn-sm btn-ghost self-center',
          onClick: () => {
            if (!confirm('Restore the SADVA and HVA templates to their original values?')) return;
            rulesets.restoreTemplates();
            Toast.show('Templates restored');
          },
        },
        'Restore SADVA and HVA templates',
      ),
    );
  }

  #card(ruleset) {
    const { rulesets } = this.ctx;
    const badge = ruleset.builtIn ? 'Built-in' : ruleset.template ? 'Template' : null;
    return h(
      'article',
      { class: 'card flex col gap-2' },
      h(
        'div',
        { class: 'flex items-center gap-2' },
        h('span', { class: 'bold grow truncate' }, ruleset.name),
        badge ? h('span', { class: 'chip' }, badge) : null,
      ),
      ruleset.description ? h('p', { class: 'text-sm text-muted' }, ruleset.description) : null,
      h('p', { class: 'text-sm tabular' }, ruleset.config.summary()),
      h(
        'div',
        { class: 'flex gap-2 wrap' },
        h(
          'a',
          { class: 'btn btn-sm grow', href: this.role.href('settings', 'ruleset', ruleset.id) },
          ruleset.locked ? 'View' : 'Edit',
        ),
        h(
          'button',
          {
            class: 'btn btn-sm grow',
            onClick: () => {
              const copy = attempt(() => rulesets.duplicate(ruleset.id));
              if (copy) Toast.show(`Created "${copy.name}"`);
            },
          },
          'Duplicate',
        ),
        ruleset.locked
          ? null
          : h(
              'button',
              {
                class: 'btn btn-sm btn-danger',
                'aria-label': `Delete ${ruleset.name}`,
                onClick: () => confirm(`Delete "${ruleset.name}"?`) && rulesets.remove(ruleset.id),
              },
              'Delete',
            ),
      ),
    );
  }
}
