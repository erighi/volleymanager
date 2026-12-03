import { MatchConfig } from './MatchConfig.js';
import { Ruleset } from './Ruleset.js';

/** FIVB official indoor rules (the app's default). Locked. */
export const FIVB_OFFICIAL = new Ruleset({
  id: 'builtin-fivb',
  name: 'FIVB official',
  description: 'Best of 5. Sets to 25, win by 2. Deciding set to 15, win by 2. 2 timeouts and 6 substitutions per set.',
  builtIn: true,
  config: new MatchConfig({
    name: 'FIVB official',
    bestOf: 5,
    setPoints: 25,
    setCap: null,
    tieBreakPoints: 15,
    tieBreakCap: null,
    timeLimitMin: null,
    timeoutsPerSet: 2,
    subsPerSet: 6,
  }),
});

/** No rules: nothing ends a set or a match until the scorer says so. Locked. */
export const OPEN_MATCH = new Ruleset({
  id: 'builtin-open',
  name: 'Open match',
  description: 'No limits. The scorer ends each set and the match by hand. Unlimited timeouts and substitutions.',
  builtIn: true,
  config: new MatchConfig({
    name: 'Open match',
    bestOf: null,
    setPoints: null,
    setCap: null,
    tieBreakPoints: null,
    tieBreakCap: null,
    timeLimitMin: null,
    timeoutsPerSet: null,
    subsPerSet: null,
  }),
});

export const BUILT_INS = Object.freeze([FIVB_OFFICIAL, OPEN_MATCH]);

/**
 * Starting points, seeded once into the editable rulesets.
 * SADVA: "up to 21, capped at 23, 50 minute limit" as specified. The other SADVA values
 * and every HVA value are placeholders: edit them to match the competition rules.
 */
export const templateDefaults = () => [
  new Ruleset({
    id: 'tpl-sadva',
    name: 'SADVA',
    template: true,
    description: 'Sets to 21, capped at 23. 50 minute match limit. Other values are a starting point: check them.',
    config: new MatchConfig({
      name: 'SADVA',
      bestOf: 3,
      setPoints: 21,
      setCap: 23,
      tieBreakPoints: 15,
      tieBreakCap: 17,
      timeLimitMin: 50,
      timeoutsPerSet: 2,
      subsPerSet: 6,
    }),
  }),
  new Ruleset({
    id: 'tpl-hva',
    name: 'HVA',
    template: true,
    description: 'Placeholder values. Edit them to match the HVA competition rules.',
    config: new MatchConfig({
      name: 'HVA',
      bestOf: 3,
      setPoints: 25,
      setCap: null,
      tieBreakPoints: 15,
      tieBreakCap: null,
      timeLimitMin: null,
      timeoutsPerSet: 2,
      subsPerSet: 6,
    }),
  }),
];
