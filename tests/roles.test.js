import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COACH, PICKER_ROLES, ROLES, Role, SCORER, SPECTATOR } from '../js/roles/Role.js';

test('role paths and hrefs live under the role id', () => {
  assert.equal(SCORER.path(), '/scorer');
  assert.equal(COACH.path('match', 'abc'), '/coach/match/abc');
  assert.equal(SCORER.href('new-match'), '#/scorer/new-match');
  assert.equal(COACH.href(), '#/coach');
});

test('the two roles are distinct and complete', () => {
  assert.deepEqual(
    ROLES.map((r) => r.id),
    ['scorer', 'coach'],
  );
  for (const role of ROLES) {
    assert.ok(role instanceof Role);
    assert.ok(role.label && role.icon && role.tagline && role.summary);
  }
});

test('only the coach manages teams', () => {
  assert.equal(COACH.canManageTeams, true);
  assert.equal(SCORER.canManageTeams, false);
});

test('the spectator follows the scorer read-only; only scorer and coach record data', () => {
  assert.equal(SPECTATOR.placeholder, false);
  assert.equal(SPECTATOR.follows, SCORER);
  assert.equal(SCORER.follows, null);
  assert.equal(SPECTATOR.path(), '/spectator');
  assert.deepEqual(PICKER_ROLES.map((r) => r.id), ['scorer', 'coach', 'spectator']);
  assert.ok(!ROLES.includes(SPECTATOR), 'no record of its own');
});

test('only the coach keeps track of players; the scorer works from the match roster', () => {
  assert.equal(COACH.canManageTeams, true);
  assert.equal(SCORER.canManageTeams, false);
  assert.match(COACH.summary, /players and teams/);
  assert.match(SCORER.summary, /match roster/);
});
