import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { COURT, TacticsBoard } from '../js/models/TacticsBoard.js';

test('the board keeps items per match, with undo and redo', () => {
  const store = new JsonStore(new MemoryStorage());
  const board = new TacticsBoard('m1', store);
  assert.ok(board.isEmpty);
  const token = board.add({ type: 'token', team: 'us', label: '1', x: 10, y: 120 });
  board.add({ type: 'arrow', color: 'red', from: [0, 0], to: [10, 10] });
  assert.equal(board.tokenCount('us'), 1);
  assert.equal(new TacticsBoard('m1', store).items.length, 2);
  assert.equal(new TacticsBoard('m2', store).items.length, 0);
  board.undo();
  assert.equal(board.items.length, 1);
  board.redo();
  assert.equal(board.items.length, 2);
  board.begin();
  board.move(token.id, 40, 100);
  assert.deepEqual([board.items[0].x, board.items[0].y], [40, 100]);
  board.undo();
  assert.equal(board.items[0].x, 10);
  assert.ok(board.remove(token.id));
  board.clear();
  assert.ok(board.isEmpty);
  board.undo();
  assert.equal(board.items.length, 1);
  board.clear();
  board.clear();
  assert.equal(new TacticsBoard('m1', store).isEmpty, true);
});

test('lineup spots sit in the right half, front row nearest the net', () => {
  const bottom = TacticsBoard.positions('bottom');
  const top = TacticsBoard.positions('top');
  assert.equal(bottom.length, 6);
  assert.ok(bottom.every(([, y]) => y > COURT.length / 2));
  assert.ok(top.every(([, y]) => y < COURT.length / 2));
  assert.ok(bottom[3][1] < bottom[4][1]); // position 4 (front) is nearer the net than 5 (back)
  assert.ok(bottom[3][0] < bottom[2][0] && bottom[2][0] < bottom[1][0]); // 4, 3, 2 left to right
});
