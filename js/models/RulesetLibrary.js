import { EventEmitter } from '../core/EventEmitter.js';
import { Repository } from '../core/Repository.js';
import { DomainError } from './errors.js';
import { Ruleset } from './Ruleset.js';
import { BUILT_INS, FIVB_OFFICIAL, templateDefaults } from './presets.js';

/**
 * Every ruleset the app can offer: the locked built-ins plus the editable ones
 * (seeded templates and anything the user creates). Emits `change` on writes.
 */
export class RulesetLibrary extends EventEmitter {
  constructor({ store, key = 'vk.rulesets', seedKey = 'vk.rulesets.seeded' }) {
    super();
    this.store = store;
    this.seedKey = seedKey;
    this.repo = new Repository({ store, key, Model: Ruleset });
    this.repo.on('change', (event) => this.emit('change', event));
  }

  get default() {
    return FIVB_OFFICIAL;
  }

  builtIns() {
    return [...BUILT_INS];
  }

  /** Editable rulesets: templates first, then the rest by name. */
  editable() {
    return this.repo
      .all()
      .sort((a, b) => Number(b.template) - Number(a.template) || a.name.localeCompare(b.name));
  }

  all() {
    return [...this.builtIns(), ...this.editable()];
  }

  get(id) {
    return BUILT_INS.find((r) => r.id === id) ?? this.repo.get(id);
  }

  /** Create or update an editable ruleset. */
  save(ruleset) {
    if (ruleset.builtIn) throw new DomainError('Built-in rulesets are locked. Duplicate it to make changes.');
    if (!ruleset.name) throw new DomainError('Give the ruleset a name');
    return this.repo.save(ruleset);
  }

  remove(id) {
    if (BUILT_INS.some((r) => r.id === id)) throw new DomainError('Built-in rulesets cannot be deleted');
    this.repo.remove(id);
  }

  duplicate(id) {
    const source = this.get(id);
    if (!source) throw new DomainError('Ruleset not found');
    return this.save(source.duplicate());
  }

  /** Add the SADVA / HVA templates the first time only, so deleting one keeps it deleted. */
  seedTemplates() {
    const seeded = new Set(this.store.read(this.seedKey, []));
    const fresh = templateDefaults().filter((t) => !seeded.has(t.id));
    for (const template of fresh) {
      this.repo.save(template);
      seeded.add(template.id);
    }
    if (fresh.length) this.store.write(this.seedKey, [...seeded]);
  }

  /** Put the templates back to their shipped values (overwrites edits to them). */
  restoreTemplates() {
    const defaults = templateDefaults();
    defaults.forEach((t) => this.repo.save(t));
    this.store.write(this.seedKey, defaults.map((t) => t.id));
  }

  listenToExternalChanges(target) {
    this.repo.listenToExternalChanges(target);
  }
}
