import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Settings } from '../js/core/Settings.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { Ruleset } from '../js/models/Ruleset.js';
import { RulesetLibrary } from '../js/models/RulesetLibrary.js';
import { Team } from '../js/models/Team.js';
import { DomainError } from '../js/models/errors.js';
import { FIVB_OFFICIAL, OPEN_MATCH } from '../js/models/presets.js';
import { advance, begin } from './helpers.js';

const store = () => new JsonStore(new MemoryStorage());
const library = () => new RulesetLibrary({ store: store() });
const match = (config) =>
  begin(Match.create({ config, home: Team.withDefaultRoster('Home'), away: Team.withDefaultRoster('Away') }));
const points = (m, side, n) => {
  for (let i = 0; i < n; i += 1) m.record('point', { side });
};
/** Play to a score without ending the set: alternate so neither side wins early. */
const level = (m, n) => {
  for (let i = 0; i < n; i += 1) {
    points(m, 'home', 1);
    points(m, 'away', 1);
  }
};

// ---- MatchConfig ------------------------------------------------------------

test('default config is FIVB: best of 5, 25, tie-break 15, 2 timeouts, 6 subs, no cap or clock', () => {
  const c = new MatchConfig();
  assert.deepEqual(
    [c.bestOf, c.setPoints, c.setCap, c.tieBreakPoints, c.tieBreakCap, c.timeLimitMin, c.timeoutsPerSet, c.subsPerSet],
    [5, 25, null, 15, null, null, 2, 6],
  );
  assert.equal(c.isAutomatic, true);
});

test('blank form values mean "no limit", and blank tie-break means same as set points', () => {
  const c = new MatchConfig({
    bestOf: '3', setPoints: '21', setCap: '', tieBreakPoints: '', tieBreakCap: '',
    timeLimitMin: '', timeoutsPerSet: '', subsPerSet: '',
  });
  assert.equal(c.bestOf, 3);
  assert.equal(c.setCap, null);
  assert.equal(c.tieBreakPoints, 21);
  assert.equal(c.timeLimitMin, null);
  assert.equal(c.timeoutsPerSet, null);
  assert.equal(c.subsPerSet, null);
  assert.equal(c.targetFor(3), 21);
});

test('zero timeouts is a real limit, not "unlimited"', () => {
  assert.equal(new MatchConfig({ timeoutsPerSet: '0' }).timeoutsPerSet, 0);
});

test('invalid rules are rejected with readable errors', () => {
  const bad = (opts, pattern) => assert.throws(() => new MatchConfig(opts), (e) => e instanceof DomainError && pattern.test(e.message));
  bad({ bestOf: 4 }, /odd/);
  bad({ bestOf: 9 }, /between 1 and 7/);
  bad({ setPoints: 3 }, /at least 5/);
  bad({ setPoints: 21, setCap: 21 }, /cap must be higher/);
  bad({ setPoints: null, setCap: 23 }, /cap must be higher/);
  bad({ tieBreakPoints: 15, tieBreakCap: 14 }, /tie-break cap/);
  bad({ timeLimitMin: 0 }, /Time limit/);
  bad({ subsPerSet: -1 }, /Substitutions/);
  bad({ setPoints: 'abc' }, /Points to win/);
});

test('config survives JSON, including the legacy field name', () => {
  const c = new MatchConfig({ name: 'X', setPoints: 21, setCap: 23, timeLimitMin: 50, mvp: true });
  assert.deepEqual(MatchConfig.fromJSON(JSON.parse(JSON.stringify(c.toJSON()))).toJSON(), c.toJSON());
  assert.equal(new MatchConfig({ decidingSetPoints: 11, setPoints: 25 }).tieBreakPoints, 11);
});

test('summary describes the rules in one line', () => {
  assert.equal(FIVB_OFFICIAL.config.summary(), 'Best of 5 · 25 pts · tie-break 15 · 2 timeouts · 6 subs');
  assert.match(
    new MatchConfig({ bestOf: 3, setPoints: 21, setCap: 23, tieBreakPoints: 15, tieBreakCap: 17, timeLimitMin: 50 }).summary(),
    /^Best of 3 · 21 pts \(cap 23\) · tie-break 15 \(cap 17\) · 50 min · 2 timeouts · 6 subs$/,
  );
  assert.equal(OPEN_MATCH.config.summary(), 'Open sets · no point limit · unlimited timeouts · unlimited subs');
});

// ---- cap rules -----------------------------------------------------------------

const sadva = () => new MatchConfig({ bestOf: 3, setPoints: 21, setCap: 23, tieBreakPoints: 15, tieBreakCap: 17 });

test('capped set: 21 needs a 2-point lead, but 23 wins outright', () => {
  const m = match(sadva());
  level(m, 20); // 20-20
  points(m, 'home', 1); // 21-20: no lead
  assert.equal(m.state.current.winner, null);
  points(m, 'away', 1); // 21-21
  points(m, 'home', 1); // 22-21
  points(m, 'away', 1); // 22-22
  assert.equal(m.state.current.winner, null);
  points(m, 'home', 1); // 23-22: cap reached
  assert.equal(m.state.current.winner, 'home');
  assert.deepEqual(m.state.current.score, { home: 23, away: 22 });
});

test('capped set still ends normally with a 2-point lead before the cap', () => {
  const m = match(sadva());
  level(m, 19); // 19-19
  points(m, 'away', 2); // 19-21
  assert.equal(m.state.current.winner, 'away');
});

test('without a cap the set keeps going past the target until the lead is 2', () => {
  const m = match(new MatchConfig({ bestOf: 1, setPoints: 25 }));
  level(m, 27);
  assert.equal(m.state.current.winner, null);
  points(m, 'home', 2);
  assert.equal(m.state.current.winner, 'home');
  assert.equal(m.state.current.score.home, 29);
});

test('deciding set uses the tie-break points and cap', () => {
  const m = match(sadva());
  points(m, 'home', 21);
  advance(m);
  points(m, 'away', 21);
  advance(m);
  assert.equal(m.state.current.number, 3);
  level(m, 15); // 15-15 is no win
  assert.equal(m.state.current.winner, null);
  points(m, 'home', 1);
  points(m, 'away', 1);
  points(m, 'home', 1); // 17-16... cap is 17
  assert.equal(m.state.current.winner, 'home');
  assert.equal(m.state.status, 'finished');
});

// ---- open rules ------------------------------------------------------------------

test('open rules never end a set or match on their own', () => {
  const m = match(OPEN_MATCH.config);
  points(m, 'home', 60);
  assert.equal(m.state.status, 'live');
  assert.equal(m.state.setsWon.home, 0);
});

test('open match: scorer ends the set, the leader wins it', () => {
  const m = match(OPEN_MATCH.config);
  level(m, 3);
  assert.throws(() => m.record('endSet'), /level/);
  points(m, 'away', 2);
  m.record('endSet');
  assert.equal(m.state.current.winner, 'away');
  assert.equal(m.state.setsWon.away, 1);
  assert.equal(m.state.status, 'between_sets');
  assert.equal(m.state.log.at(-1).type, 'setEnd');
});

test('open match: end match needs a finished set and a leader, then finishes', () => {
  const m = match(OPEN_MATCH.config);
  points(m, 'home', 5);
  assert.throws(() => m.record('endMatch'), /End the current set first/);
  m.record('endSet');
  advance(m);
  points(m, 'away', 5);
  m.record('endSet');
  assert.throws(() => m.record('endMatch'), /Sets are level/);
  advance(m);
  points(m, 'home', 1);
  m.record('endSet');
  m.record('endMatch');
  assert.equal(m.state.status, 'finished');
  assert.equal(m.state.winner, 'home');
  assert.equal(m.state.log.at(-1).type, 'matchEnd');
  assert.throws(() => m.record('endMatch'), /already finished/);
  m.undo();
  assert.equal(m.state.status, 'between_sets');
});

test('endSet is refused when the rules end sets automatically', () => {
  assert.throws(() => match(new MatchConfig()).record('endSet'), /end automatically/);
});

test('unlimited timeouts and subs never run out; limits of zero block them', () => {
  const m = match(OPEN_MATCH.config);
  for (let i = 0; i < 10; i += 1) m.record('timeout', { side: 'home' });
  assert.equal(m.state.current.timeouts.home, 10);
  const none = match(new MatchConfig({ timeoutsPerSet: 0, subsPerSet: 0 }));
  assert.throws(() => none.record('timeout', { side: 'home' }), /No timeouts/);
  const out = none.state.current.lineups.home[0];
  assert.throws(() => none.record('sub', { side: 'home', outId: out, inId: none.state.benchOf('home')[0].id }), /No substitutions/);
});

// ---- match clock -----------------------------------------------------------------

test('clock starts at the first whistle, counts down, and freezes when the match ends', () => {
  const now = mock.method(Date, 'now', () => 1_000_000);
  try {
    const m = match(new MatchConfig({ bestOf: 1, setPoints: 25, timeLimitMin: 50 }));
    assert.equal(m.state.elapsedMs(1_000_000 + 5 * 60_000), 5 * 60_000, 'running since the first whistle');

    points(m, 'home', 1); // the clock started at the whistle, t = 1_000_000
    assert.equal(m.state.elapsedMs(1_000_000 + 10 * 60_000), 10 * 60_000);
    assert.equal(m.state.timeLeftMs(1_000_000 + 10 * 60_000), 40 * 60_000);
    assert.equal(m.state.isTimeUp(1_000_000 + 49 * 60_000), false);
    assert.equal(m.state.isTimeUp(1_000_000 + 50 * 60_000), true);

    now.mock.mockImplementation(() => 1_000_000 + 20 * 60_000);
    points(m, 'home', 24); // wins at t = +20 min
    assert.equal(m.state.status, 'finished');
    assert.equal(m.state.elapsedMs(1_000_000 + 90 * 60_000), 20 * 60_000, 'frozen at the end');
    assert.equal(m.state.isTimeUp(1_000_000 + 90 * 60_000), false, 'finished matches are never "time up"');
  } finally {
    now.mock.restore();
  }
});

test('no time limit means no countdown', () => {
  const m = match(new MatchConfig());
  assert.equal(m.state.timeLeftMs(), null);
  assert.equal(m.state.isTimeUp(), false);
});

// ---- rulesets --------------------------------------------------------------------

test('built-ins: FIVB official and Open match, locked', () => {
  const lib = library();
  assert.deepEqual(lib.builtIns().map((r) => r.name), ['FIVB official', 'Open match']);
  assert.equal(lib.default, FIVB_OFFICIAL);
  assert.throws(() => lib.save(FIVB_OFFICIAL), /locked/);
  assert.throws(() => lib.remove('builtin-fivb'), /cannot be deleted/);
  assert.equal(OPEN_MATCH.config.isAutomatic, false);
});

test('SADVA and HVA templates are seeded once and are editable', () => {
  const store1 = store();
  const lib = new RulesetLibrary({ store: store1 });
  lib.seedTemplates();
  lib.seedTemplates(); // idempotent
  assert.deepEqual(lib.editable().map((r) => r.name), ['HVA', 'SADVA']);
  const s = lib.get('tpl-sadva');
  assert.equal(s.template, true);
  assert.equal(s.config.setPoints, 21);
  assert.equal(s.config.setCap, 23);
  assert.equal(s.config.timeLimitMin, 50);

  lib.save(new Ruleset({ id: s.id, name: 'SADVA', template: true, config: new MatchConfig({ ...s.config.toJSON(), timeoutsPerSet: 1 }) }));
  assert.equal(lib.get('tpl-sadva').config.timeoutsPerSet, 1);

  lib.remove('tpl-hva');
  lib.seedTemplates();
  assert.equal(lib.get('tpl-hva'), null, 'a deleted template stays deleted');

  lib.restoreTemplates();
  assert.equal(lib.get('tpl-hva').name, 'HVA');
  assert.equal(lib.get('tpl-sadva').config.timeoutsPerSet, 2, 'restore resets edits');

  const reopened = new RulesetLibrary({ store: store1 });
  assert.equal(reopened.all().length, 4, 'persists across reloads');
});

test('custom rulesets: create, edit, duplicate, delete; ordering is built-ins, templates, mine', () => {
  const lib = library();
  lib.seedTemplates();
  const mine = lib.save(new Ruleset({ name: 'Club 11', config: new MatchConfig({ bestOf: 1, setPoints: 11, setCap: 13 }) }));
  assert.deepEqual(lib.all().map((r) => r.name), ['FIVB official', 'Open match', 'HVA', 'SADVA', 'Club 11']);

  const copy = lib.duplicate(FIVB_OFFICIAL.id);
  assert.equal(copy.name, 'FIVB official copy');
  assert.equal(copy.builtIn, false);
  lib.save(new Ruleset({ id: copy.id, name: 'Mine', config: new MatchConfig({ ...copy.config.toJSON(), setPoints: 21 }) }));
  assert.equal(lib.get(copy.id).config.setPoints, 21);
  assert.equal(FIVB_OFFICIAL.config.setPoints, 25, 'duplicating never touches the original');

  lib.remove(mine.id);
  assert.equal(lib.get(mine.id), null);
  assert.throws(() => lib.duplicate('nope'), /not found/);
});

test('a match keeps a snapshot of its rules: editing or deleting the ruleset changes nothing', () => {
  const lib = library();
  const r = lib.save(new Ruleset({ name: 'League', config: new MatchConfig({ bestOf: 3, setPoints: 21 }) }));
  const m = match(r.toConfig());
  assert.equal(m.config.name, 'League');

  lib.save(new Ruleset({ id: r.id, name: 'League v2', config: new MatchConfig({ bestOf: 1, setPoints: 15 }) }));
  lib.remove(r.id);
  assert.equal(m.config.setPoints, 21);
  const reloaded = Match.fromJSON(JSON.parse(JSON.stringify(m.toJSON())));
  assert.equal(reloaded.config.name, 'League');
  assert.equal(reloaded.config.setPoints, 21);
});

test('rulesets round trip through JSON, including template flag and extras', () => {
  const r = new Ruleset({ name: 'X', description: ' hi ', template: true, config: new MatchConfig({ fivePlayerRule: true, mvp: true }) });
  const copy = Ruleset.fromJSON(JSON.parse(JSON.stringify(r.toJSON())));
  assert.equal(copy.description, 'hi');
  assert.equal(copy.template, true);
  assert.equal(copy.config.fivePlayerRule, true);
  assert.equal(copy.config.mvp, true);
});

test('matches saved before this version still load', () => {
  const legacy = {
    bestOf: 3, setPoints: 25, decidingSetPoints: 15, winBy: 2, timeoutsPerSet: 2, subsPerSet: 6,
  };
  const c = MatchConfig.fromJSON(legacy);
  assert.equal(c.name, 'Custom');
  assert.equal(c.tieBreakPoints, 15);
  assert.equal(c.setCap, null);
});

// ---- settings --------------------------------------------------------------------

test('settings default, validate, persist and apply to the page root', () => {
  const s1 = store();
  const settings = new Settings(s1);
  assert.deepEqual([settings.theme, settings.viewType], ['system', 'standard']);

  const root = { dataset: {} };
  let events = 0;
  settings.on('change', () => (events += 1));
  settings.apply(root);
  assert.equal(root.dataset.theme, undefined);
  assert.equal(root.dataset.view, 'standard');

  settings.set({ theme: 'dark', viewType: 'compact' });
  settings.apply(root);
  assert.equal(root.dataset.theme, 'dark');
  assert.equal(root.dataset.view, 'compact');
  assert.equal(events, 1);

  settings.set({ theme: 'banana' }); // invalid values are ignored
  assert.equal(settings.theme, 'dark');

  const reopened = new Settings(s1);
  assert.deepEqual([reopened.theme, reopened.viewType], ['dark', 'compact']);

  settings.set({ theme: 'system' });
  settings.apply(root);
  assert.equal(root.dataset.theme, undefined, 'system removes the override');
});

test('corrupt saved settings fall back to defaults', () => {
  const s = store();
  s.write('vk.settings', { theme: 42, viewType: null });
  const settings = new Settings(s);
  assert.deepEqual([settings.theme, settings.viewType], ['system', 'standard']);
});

test('player names on the court are off by default, can be switched on and are remembered', () => {
  const store = new JsonStore(new MemoryStorage());
  const settings = new Settings(store);
  assert.equal(settings.showNames, false);
  const root = { dataset: {} };
  settings.apply(root);
  assert.equal(root.dataset.names, 'off');
  settings.set({ showNames: true });
  assert.equal(settings.showNames, true);
  assert.equal(settings.theme, 'system', 'other settings are untouched');
  settings.apply(root);
  assert.equal(root.dataset.names, 'on');
  assert.equal(new Settings(store).showNames, true, 'remembered');
  settings.set({ theme: 'dark' });
  assert.equal(settings.showNames, true, 'changing another setting keeps it');
  settings.set({ showNames: 'yes' }); // anything but a real boolean is ignored
  assert.equal(settings.showNames, true);
  settings.set({ showNames: false });
  assert.equal(new Settings(store).showNames, false);
});
