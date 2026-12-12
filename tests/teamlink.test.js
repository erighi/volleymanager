import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { Match } from '../js/models/Match.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { MatchLibrary } from '../js/models/MatchLibrary.js';
import { PlayerLibrary } from '../js/models/PlayerLibrary.js';
import { Team } from '../js/models/Team.js';
import { TeamLibrary } from '../js/models/TeamLibrary.js';
import { createFromMatch, linkLibraryTeam, normalizeName, planTeamLink, renameRequest, sameName } from '../js/models/TeamLink.js';

const setup = () => {
  const store = new JsonStore(new MemoryStorage());
  const players = new PlayerLibrary({ store });
  const teams = new TeamLibrary({ store, players });
  const library = new MatchLibrary({ store, roles: ['scorer', 'coach'] });
  const match = Match.create({
    config: new MatchConfig({ name: 'Cup', bestOf: 3, setPoints: 25 }),
    home: Team.fromRoster('Falcons', '1 Org A\n2 Org B\n3 Org C\n4 Org D\n5 Org E\n6 Org F\n7 Org G'),
    away: Team.fromRoster('Wolves', '11 K\n12 L\n13 M\n14 N\n15 O\n16 P'),
    role: 'coach',
  });
  return { store, players, teams, library, match };
};

const ownTeam = (teams) => {
  const team = Team.fromRoster('falcons ', '1 Ana\n2 Bea\n3 Cleo\n4 Dina\n5 Eva\n6 Fay\n7 Gia');
  teams.save(team);
  return teams.get(team.id);
};

test('names match without case, accents, spacing or punctuation', () => {
  assert.equal(normalizeName('  Faucons de Liège! '), 'faucons de liege');
  assert.equal(sameName('Falcons', ' falcons '), true);
  assert.equal(sameName('Falcons', 'Falcons B'), false);
  assert.equal(sameName('', ''), false, 'empty names never match');
});

test('with a same-named team in the library the coach can use it; the plan says which side', () => {
  const { match, teams } = setup();
  const mine = ownTeam(teams);
  const plan = planTeamLink({ match, assignedName: 'Falcons', library: teams.all() });
  assert.deepEqual([plan.kind, plan.side, plan.local.id], ['link', 'home', mine.id]);
});

test('no team of that name in the library: add one from the players listed for the match', () => {
  const { match, teams } = setup();
  const plan = planTeamLink({ match, assignedName: 'Wolves', library: teams.all() });
  assert.deepEqual([plan.kind, plan.side], ['create', 'away']);
  const saved = createFromMatch(match, 'away', teams);
  assert.equal(teams.all().length, 1);
  assert.equal(saved.players.length, 6);
  assert.equal(match.isLinked, true);
  assert.equal(match.away.sourceId, saved.id, 'the match team is a snapshot of the new library team');
});

test('a name that is not on the match asks for a name update instead of guessing', () => {
  const { match, teams } = setup();
  ownTeam(teams);
  const plan = planTeamLink({ match, assignedName: 'Falcon FC', library: teams.all() });
  assert.equal(plan.kind, 'rename');
  assert.deepEqual(plan.listedAs, ['Falcons', 'Wolves']);
  assert.match(renameRequest({ ...plan, matchTitle: match.title }), /"Falcon FC".*"Falcons" \/ "Wolves"/);
  assert.equal(planTeamLink({ match, assignedName: null, library: [] }).kind, 'none');
});

test('using a library team keeps its player ids, so scouting and stats follow the same players', () => {
  const { match, teams } = setup();
  const mine = ownTeam(teams);
  linkLibraryTeam(match, 'home', mine);
  assert.deepEqual(match.home.players.map((p) => p.id), mine.players.map((p) => p.id));
  assert.equal(match.home.players[0].name, 'Ana');
  assert.equal(match.mySide, 'home');
  assert.equal(planTeamLink({ match, assignedName: 'Falcons', library: teams.all() }).kind, 'linked');
});

test('the link lives in the coach record: the shared match info is untouched and the link survives a reload', () => {
  const { match, teams, library } = setup();
  library.forRole('coach').create(match);
  const sharedBefore = JSON.stringify(match.infoJSON());
  linkLibraryTeam(match, 'home', ownTeam(teams));
  assert.equal(JSON.stringify(match.infoJSON()), sharedBefore, 'info still lists the organizer\'s team');
  library.forRole('coach').save(match);
  assert.equal(library.info(match.id).home.players[0].name, 'Org A');
  const again = library.forRole('coach').get(match.id);
  assert.equal(again.isLinked, true);
  assert.equal(again.home.players[0].name, 'Ana');
  assert.equal(again.teamLinkSide, 'home');
});

test('after the coach has recorded something the team can no longer be swapped', () => {
  const { match, teams } = setup();
  match.record('note', { text: 'first note' });
  assert.equal(planTeamLink({ match, assignedName: 'Falcons', library: teams.all() }).kind, 'locked');
  assert.throws(() => linkLibraryTeam(match, 'home', ownTeam(teams)), /already recorded/);
});
