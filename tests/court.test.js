import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QrCode } from '../js/core/QrCode.js';
import { CourtPlan } from '../js/models/CourtPlan.js';
import { MatchConfig } from '../js/models/MatchConfig.js';
import { Tournament } from '../js/models/Tournament.js';

const tournament = () => {
  const t = Tournament.create({ name: 'Winter Cup', teamNames: ['Ünï', 'B', 'C', 'D'], config: new MatchConfig({ bestOf: 3 }), matchups: [[0, 1], [2, 3], [0, 2]], venue: 'Arena' });
  t.fixtures[0].court = '3';
  t.fixtures[0].date = '2026-12-12T10:00';
  t.fixtures[1].court = '4';
  t.fixtures[2].court = '3';
  return t;
};

test('a tournament lists the courts that have matches', () => {
  assert.deepEqual(tournament().courts(), ['3', '4']);
});

test('a court plan holds only that court\'s matches and survives the link', () => {
  const plan = CourtPlan.forCourt(tournament(), '3');
  assert.deepEqual(plan.matches.map((m) => [m.number, m.home, m.away]), [[1, 'Ünï', 'B'], [3, 'Ünï', 'C']]);
  const back = CourtPlan.decode(plan.encode());
  assert.equal(back.court, '3');
  assert.equal(back.name, 'Winter Cup');
  assert.equal(back.venue, 'Arena');
  assert.equal(back.config.bestOf, 3);
  assert.deepEqual(back.matches, plan.matches);
});

test('bad link data is refused, not thrown', () => {
  assert.equal(CourtPlan.decode('nonsense!!'), null);
  assert.equal(CourtPlan.decode(''), null);
});

test('a court match starts as an ordinary scorer match with its number and court', () => {
  const plan = CourtPlan.forCourt(tournament(), '3');
  const match = plan.createMatch(plan.matches[1], 'scorer');
  assert.equal(match.details.court, '3');
  assert.equal(match.details.matchNumber, '3');
  assert.equal(match.fixtureId, plan.matches[1].fixtureId);
  assert.equal(match.tournamentId, null);
  assert.equal(match.home.name, 'Ünï');
});

test('QR codes have the right size for the data and refuse too much', () => {
  assert.equal(QrCode.encode('hi').length, 21);
  assert.equal(QrCode.encode('x'.repeat(200)).length, 53);
  assert.equal(QrCode.fits('x'.repeat(3000)), false);
  assert.throws(() => QrCode.encode('x'.repeat(3000)), RangeError);
});
