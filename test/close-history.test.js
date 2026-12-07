// Rule 67 by a check (tools/close-history.js): a close line in three releases in a row prints BOX.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closeBoxes } from '../tools/close-history.js';

const planes = 'mesa-road: close the Mesa: the planes do #% of the damage';
test('a close line three releases in a row asks for a box, two do not, and a gap starts the count again', () => {
  let h = { runs: [] };
  const run = (v, closes, names = ['all']) => { const r = closeBoxes(h, v, names, closes); h = r.kept; return r.boxes; };
  assert.deepEqual(run('v1', [planes]), []);
  assert.deepEqual(run('v2', [planes]), []);
  assert.deepEqual(run('v3', [planes]), [{ line: planes, n: 3 }]);
  assert.deepEqual(run('v4', []), []);
  assert.deepEqual(run('v5', [planes]), []);
  // a rerun of one version's checks replaces it and never counts twice
  assert.deepEqual(run('v5', [planes]), []);
  assert.equal(h.runs.filter(x => x.version === 'v5').length, 1);
  // a run of part of the bots in a version counts with that version
  assert.deepEqual(run('v6', [planes], ['mesa-road']), []);
  assert.deepEqual(run('v7', [planes]), [{ line: planes, n: 3 }]);
});

test('a decided close line is quiet only while every copy reads the decided numbers', async () => {
  const { splitDecided } = await import('../tools/close-history.js');
  const line = 'balance: close seed #: Iron Ridge wave # at # min (window #-# min)';
  const a = 'balance: close seed 2: Iron Ridge wave 10 at 7.2 min (window 7-10 min)', b = 'balance: close seed 5: Iron Ridge wave 10 at 7.3 min (window 7-10 min)';
  const decided = [{ line: a, why: 'box' }, { line: b, why: 'box' }], boxes = [{ line, n: 9 }];
  assert.deepEqual(splitDecided(boxes, { [line]: [a, b] }, decided).owed, []);
  assert.equal(splitDecided(boxes, { [line]: [a, b] }, decided).quiet.length, 1);
  // a number that moves (7.3 to 7.1) or a new seed on the line asks for its box again
  const moved = a.replace('7.2', '7.1');
  assert.deepEqual(splitDecided(boxes, { [line]: [moved, b] }, decided).owed, boxes);
  assert.deepEqual(splitDecided(boxes, { [line]: [a, b, a.replace('seed 2', 'seed 3')] }, decided).owed, boxes);
  // with nothing decided every box is owed
  assert.deepEqual(splitDecided(boxes, { [line]: [a] }, []).owed, boxes);
});
