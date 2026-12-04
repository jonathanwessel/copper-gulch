// The goal saves box (2026-12-03): the gate's limit and the helpers' record (tools/balance.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalSaveLimit, goalWait, GOAL_WAIT, GOAL_HELD_PLUS } from '../tools/balance.js';

test('a goal save may take twice its price over the income plus 10 minutes', () => {
  // 8K at 9K a minute: 2 * 8 / 9 minutes plus 10
  assert.equal(GOAL_HELD_PLUS, 600);
  assert.ok(Math.abs(goalSaveLimit({ price: 8000, inc: 9000 }) - (2 * 8000 / 9000 * 60 + 600)) < 1e-9);
  assert.equal(goalSaveLimit({ price: 8000, inc: 0 }), null);
});

test('the helpers read a goal save as a save only with GOAL_WAIT', () => {
  const r = { goalSave: true, savingNow: false };
  assert.equal(GOAL_WAIT, process.env.CG_GOAL_WAIT !== '0');
  if (!GOAL_WAIT) assert.equal(goalWait(r), r);
  else { const w = goalWait(r); assert.equal(w.savingNow, true); assert.equal(w.noInst, true); assert.equal(r.savingNow, false); }
  assert.equal(goalWait({ goalSave: false }).savingNow, undefined);
});
