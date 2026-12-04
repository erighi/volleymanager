import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COACH, ROLES, Role, SCORER } from '../js/roles/Role.js';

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
