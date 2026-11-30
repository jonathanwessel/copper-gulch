// The climb probe's seeds share state in one process (PLAN.md M6b, found 2026.11.29-5): a bot run reads the same
// whether its seed runs alone or after other seeds in the same process. The cause was the bots' road memos in
// tools/balance.js (cover, along, lineShare), kept per board under a reach rounded to 0.01 but worked out from the
// exact reach that came first, so a seed read the numbers another seed had left (seed 3 of the climb probe opened
// Silver Falls at 463 minutes alone and never after seeds 1 and 2, from Iron Ridge's charter on).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { newGame } from '../src/core/setup.js';
import { cover, along, lineShare, snap } from '../tools/balance.js';
import { newcomer } from '../tools/firstplay.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/* The same town on a board the memos have never seen (they are kept per board object). */
const fresh = town => { const t = Object.create(town); t.def = { ...town.def, board: { ...town.def.board } }; return t; };

test('a road memo gives the same number whichever reach in its rounding came first', () => {
  const g = newGame('leak'), base = g.towns.drycreek, spots = base.def.board.spots.length;
  let asked = 0, off = [];
  for (let spot = 0; spot < spots; spot++) for (let c = 1.5; c < 6; c += .37) {
    const at = snap(c, 2), near = at + .004;
    // one board hears the near reach first, the other the rounded one first
    const a = fresh(base), b = fresh(base);
    const one = [cover(a, spot, 0, near), along(a, spot, 0, near).mid, lineShare(a, spot, near)];
    const two = [cover(b, spot, 0, at), along(b, spot, 0, at).mid, lineShare(b, spot, at)];
    asked++;
    if (one.some((x, i) => x !== two[i])) off.push(`pad ${spot} reach ${at}: ${one.map(x => x.toFixed(3))} against ${two.map(x => x.toFixed(3))}`);
  }
  assert.ok(asked > 100);
  assert.deepEqual(off.slice(0, 5), []);
});

/* A newcomer's game in a few numbers every 5 minutes. */
const marks = (seed, minutes) => {
  const out = [];
  newcomer(seed, minutes, (g, at) => {
    if (g.stats.steps % 1200 === 0) out.push(Math.round(at) + ' ' + Math.round(g.shared.purse.coins) + ' ' + Object.values(g.towns).map(t => t.id + t.wave + ':' + t.towers.reduce((a, x) => a + x.level, 0)).join(','));
    return false;
  });
  return out;
};

test('two short seeds in a row read the same as each alone', () => {
  const MIN = 25;
  const inRow = [marks(1, MIN), marks(2, MIN)];
  const alone = spawnSync(process.execPath, ['--input-type=module', '-e',
    `import { newcomer } from './tools/firstplay.js';
     const marks = ${marks.toString()};
     console.log(JSON.stringify(marks(+process.argv[1], ${MIN})));`, '2'], { cwd: root, encoding: 'utf8' });
  assert.equal(alone.status, 0, alone.stderr);
  const two = JSON.parse(alone.stdout.trim().split(/\r?\n/).pop());
  assert.ok(two.length >= 4);
  assert.deepEqual(inRow[1], two);
  assert.notDeepEqual(inRow[0], inRow[1]);
});

test('the audit fails a memo key built with toFixed, and toFixed in the core', async () => {
  const { memoRules } = await import('../tools/audit.js');
  const old = "  const b = town.def.board, key = spot + ':' + lo.toFixed(2) + ':' + hi.toFixed(2);";
  const now = "  const b = town.def.board, key = spot + ':' + lo + ':' + hi;";
  const same = "    if (x[key] === null) misses.push((x[key] / 60).toFixed(1));";
  assert.equal(memoRules({ core: [], bots: [['bot', old]] }).length, 1);
  assert.deepEqual(memoRules({ core: [], bots: [['bot', now + '\n' + same]] }), []);
  assert.equal(memoRules({ core: [['core', 'return [m.factor(k).toFixed(6)].join();']], bots: [] }).length, 1);
  assert.deepEqual(memoRules({ core: [['core', '// rounded with toFixed( in a comment\nreturn [m.factor(k)].join();']], bots: [] }), []);
});
