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
