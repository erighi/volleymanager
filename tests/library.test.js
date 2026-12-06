import { LibraryPlayer } from '../js/models/LibraryPlayer.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { PlayerLibrary } from '../js/models/PlayerLibrary.js';
import { Team } from '../js/models/Team.js';
import { TeamLibrary } from '../js/models/TeamLibrary.js';
import { DomainError } from '../js/models/errors.js';

const setup = (storage = new MemoryStorage()) => {
  const store = new JsonStore(storage);
  const players = new PlayerLibrary({ store });
  const teams = new TeamLibrary({ store, players });
  return { store, players, teams, storage };
};
const squad = (players, names) => names.map((name) => players.add(name));
const team = (name, people, firstNumber = 1) =>
  new Team({ name, players: people.map((p, i) => ({ id: p.id, number: firstNumber + i, name: p.name })) });

test('players live on their own, A to Z, with unique names', () => {
  const { players } = setup();
  players.add('Zoe');
  players.add('Anna');
  assert.deepEqual(players.sorted().map((p) => p.name), ['Anna', 'Zoe']);
  assert.throws(() => players.add('  anna '), /already have a player called "Anna"/);
  assert.throws(() => players.add('  '), /name/);
  players.rename(players.sorted()[0].id, 'Anna B');
  assert.equal(players.sorted()[0].name, 'Anna B');
  assert.throws(() => players.rename(players.sorted()[0].id, 'Zoe'), DomainError);
});

test('one player can play for several teams, with a different shirt number in each', () => {
  const { players, teams } = setup();
  const six = squad(players, ['A', 'B', 'C', 'D', 'E', 'F']);
  teams.save(team('Reds', six));
  teams.save(team('Blues', six.slice(0, 3).concat(squad(players, ['G', 'H', 'I'])), 10));
  const [a] = six;
  assert.deepEqual(teams.teamsOf(a.id).map((t) => t.name).sort(), ['Blues', 'Reds']);
  assert.equal(teams.get(teams.all().find((t) => t.name === 'Reds').id).player(a.id).number, 1);
  assert.equal(teams.all().find((t) => t.name === 'Blues').player(a.id).number, 10);
});

test('renaming a player updates every team; deleting removes them from every roster', () => {
  const { players, teams } = setup();
  const six = squad(players, ['A', 'B', 'C', 'D', 'E', 'F']);
  const reds = teams.save(team('Reds', six));
  teams.save(team('Blues', six));
  players.rename(six[0].id, 'Alice');
  assert.equal(teams.get(reds.id).player(six[0].id).name, 'Alice');
  teams.removePlayer(six[0].id);
  assert.equal(players.get(six[0].id), null);
  assert.equal(teams.all().every((t) => t.players.length === 5), true);
});

test('a team cannot list the same player twice', () => {
  const { players, teams } = setup();
  const [a] = squad(players, ['A']);
  const dup = new Team({ name: 'Twice', players: [{ id: a.id, number: 1, name: 'A' }, { id: a.id, number: 2, name: 'A' }] });
  assert.throws(() => teams.save(dup), /listed twice/);
});

test('a match copy keeps the player ids and does not follow later edits', () => {
  const { players, teams } = setup();
  const six = squad(players, ['A', 'B', 'C', 'D', 'E', 'F']);
  const reds = teams.save(team('Reds', six));
  const copy = teams.get(reds.id).snapshot();
  assert.deepEqual(copy.players.map((p) => p.id), six.map((p) => p.id));
  players.rename(six[0].id, 'Alice');
  assert.equal(copy.players[0].name, 'A');
});

test('saving a team with unknown players adds them to the library', () => {
  const { players, teams } = setup();
  teams.save(Team.withDefaultRoster('Old style', 6));
  assert.equal(players.all().length, 6);
  assert.equal(teams.all()[0].players.length, 6);
});

test('teams saved with inline players move their players into the library on first load', () => {
  const storage = new MemoryStorage();
  storage.setItem(
    'vk.teams',
    JSON.stringify([
      { id: 't1', name: 'Old', players: [{ id: 'p1', number: 4, name: 'Cy' }, { id: 'p2', number: 5, name: '' }] },
    ]),
  );
  const { players, teams } = setup(storage);
  assert.deepEqual(players.sorted().map((p) => p.name), ['Cy', 'Old #5']);
  const old = teams.get('t1');
  assert.deepEqual(old.players.map((p) => [p.id, p.number, p.name]), [['p1', 4, 'Cy'], ['p2', 5, 'Old #5']]);
  const again = setup(storage); // idempotent
  assert.equal(again.players.all().length, 2);
});

// ---- positions and captain ----
const entry = (n, position, captain = false) => ({ number: n, name: `P${n}`, position, captain });
// six who can start plus a libero
const sixEntries = () => [entry(1, 'S'), entry(2, 'O'), entry(3, 'H'), entry(4, 'H'), entry(5, 'M', true), entry(6, 'H'), entry(7, 'L')];

test('a coach roster needs a position for everyone, at most two liberos and one captain', () => {
  Team.checkCoachRoster(sixEntries());
  assert.throws(() => Team.checkCoachRoster([...sixEntries().slice(0, 6), entry(8, null)]), /Choose a position for P8/);
  assert.throws(() => Team.checkCoachRoster(sixEntries().map((e) => ({ ...e, captain: false }))), /Appoint one captain/);
  assert.throws(() => Team.checkCoachRoster(sixEntries().map((e) => ({ ...e, captain: true }))), /Appoint one captain/);
  const threeLiberos = sixEntries().map((e, i) => (i < 3 ? { ...e, position: 'L' } : e));
  assert.throws(() => Team.checkCoachRoster(threeLiberos), /at most 2 liberos/);
});

test('positions and the captain are saved with a library team and copied into a match', () => {
  const { players, teams } = setup();
  const six = squad(players, ['A', 'B', 'C', 'D', 'E', 'F']);
  const codes = ['S', 'O', 'H', 'H', 'M', 'L'];
  const reds = new Team({
    name: 'Reds',
    players: six.map((p, i) => ({ id: p.id, number: i + 1, name: p.name, position: codes[i] })),
    captainId: six[4].id,
  });
  teams.save(reds);
  const back = teams.get(reds.id);
  assert.deepEqual(back.players.map((p) => p.position), codes);
  assert.equal(back.captain.name, 'E');
  const copy = back.snapshot();
  assert.equal(copy.captainId, six[4].id);
  assert.equal(copy.player(six[5].id).position, 'L');
  const reloaded = Team.fromJSON(JSON.parse(JSON.stringify(copy.toJSON())));
  assert.equal(reloaded.captain.name, 'E');
  assert.throws(() => new Team({ players: [{ number: 1, position: 'X' }] }), /Unknown position/);
});

test('the same player can hold a different position in each team; deleting the captain clears the captaincy', () => {
  const { players, teams } = setup();
  const six = squad(players, ['A', 'B', 'C', 'D', 'E', 'F']);
  const make = (name, position, captain) =>
    new Team({ name, players: six.map((p, i) => ({ id: p.id, number: i + 1, name: p.name, position: i === 0 ? position : 'H' })), captainId: captain });
  teams.save(make('Reds', 'S', six[0].id));
  teams.save(make('Blues', 'L', null));
  assert.deepEqual(teams.teamsOf(six[0].id).map((t) => [t.name, t.player(six[0].id).position]).sort(), [['Blues', 'L'], ['Reds', 'S']]);
  teams.removePlayer(six[0].id);
  assert.equal(teams.all().find((t) => t.name === 'Reds').captainId, null);
});

test('editing a roster by shirt number keeps positions and the captain', () => {
  const team = new Team({ name: 'T', players: [{ number: 1, name: 'A', position: 'S' }, { number: 2, name: 'B', position: 'L' }] });
  team.captainId = team.players[1].id;
  team.setRoster([{ number: 1, name: 'Ann' }, { number: 2, name: 'Bo' }, { number: 3, name: 'Cy' }]);
  assert.deepEqual(team.players.map((p) => p.position), ['S', 'L', null]);
  assert.equal(team.captain.name, 'Bo');
});

test('the scorer roster is shirt number, name, libero and one captain who is not a libero', () => {
  const base = () => [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, name: '', position: null, captain: n === 1 }));
  Team.checkMatchRoster(base());
  assert.throws(() => Team.checkMatchRoster(base().map((e) => ({ ...e, captain: false }))), /Appoint one captain/);
  assert.throws(() => Team.checkMatchRoster(base().map((e) => ({ ...e, position: e.number > 3 ? 'L' : null }))), /at most 2 liberos/);
  assert.throws(() => Team.checkMatchRoster(base().map((e) => (e.captain ? { ...e, position: 'L' } : e))), /libero cannot be the captain/);
  assert.throws(() => Team.checkCoachRoster(base().map((e) => ({ ...e, position: e.captain ? 'L' : 'H' }))), /libero cannot be the captain/);
});

test('score-sheet marks: L for the libero, C for the captain', () => {
  const team = new Team({ name: 'T', players: [{ number: 1, position: 'L' }, { number: 2 }, { number: 3, position: 'H' }], });
  team.captainId = team.players[2].id;
  assert.deepEqual(team.players.map((p) => team.marks(p)), ['L', '', 'C']);
});


test('players carry default positions and shirt number, and a pasted list is read line by line', () => {
  const parsed = LibraryPlayer.parseList('7 Anna Lopez S,O\n#12 Bea M\nCy\n1 Dana L\n\n9 Ed Jones');
  assert.deepEqual(parsed, [
    { name: 'Anna Lopez', number: 7, positions: ['S', 'O'] },
    { name: 'Bea', number: 12, positions: ['M'] },
    { name: 'Cy', number: null, positions: [] },
    { name: 'Dana', number: 1, positions: ['L'] },
    { name: 'Ed Jones', number: 9, positions: [] },
  ]);
  assert.throws(() => new LibraryPlayer({ name: 'X', positions: ['Z'] }), /Unknown position/);
  assert.throws(() => new LibraryPlayer({ name: 'X', number: 120 }), /1 to 99/);
  // older stored players have a name only
  const old = LibraryPlayer.fromJSON({ id: 'a', name: 'Old' });
  assert.deepEqual([old.number, old.positions], [null, []]);
});
