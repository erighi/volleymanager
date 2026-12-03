import { uid } from '../core/uid.js';
import { MatchConfig } from './MatchConfig.js';

/**
 * A named, reusable set of rules. Matches and tournaments never point at a
 * ruleset: they copy its rules (`toConfig()`) when created, so editing or
 * deleting a ruleset later cannot change a match that already exists.
 *
 *   builtIn   shipped with the app, locked (FIVB official, Open)
 *   template  seeded starting point (SADVA, HVA); fully editable and deletable
 */
export class Ruleset {
  constructor({ id = uid(), name, description = '', config, builtIn = false, template = false }) {
    this.config = config instanceof MatchConfig ? config : MatchConfig.fromJSON(config);
    this.name = String(name ?? '').trim() || this.config.name;
    this.description = String(description ?? '').trim();
    this.id = id;
    this.builtIn = builtIn;
    this.template = template;
  }

  get locked() {
    return this.builtIn;
  }

  /** The rules to snapshot into a match or tournament, labelled with this ruleset's name. */
  toConfig() {
    return new MatchConfig({ ...this.config.toJSON(), name: this.name });
  }

  /** An editable, unlocked copy. */
  duplicate(name = `${this.name} copy`) {
    return new Ruleset({ name, description: this.description, config: MatchConfig.fromJSON(this.config.toJSON()) });
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      description: this.description,
      config: this.config.toJSON(),
      template: this.template,
    };
  }

  static fromJSON(json) {
    return new Ruleset(json);
  }
}
