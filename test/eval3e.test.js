// Evaluation 3 fix 3e (REVIEW.md theme 6, the bot tables): a verdict never reads ok beside a number past its line with
// no word. The shares-first strategy plays the active player's game to the end of the Mesa's first hour by design, so
// tools/strategy-empire.js prints its Capital, Silver Falls and Thunder Mesa as the active player's and gates it at
// Radium Springs alone; sharesCopied holds it to that, and fails once the copy stops (seen red below).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharesCopied, SAME_TO_MESA } from '../tools/shares.js';
import { climbVerdict } from '../tools/climb-probe.js';
import { worstMisses, WORST } from '../tools/strategy-worst.js';

const run = (who, seed, capital, falls, mesa) => ({ who, seed, capital, falls, mesa });

test('fix 3e: the shares-first run copies the active run to the Mesa, and a run that stops copying fails', () => {
  assert.equal(SAME_TO_MESA.shares, 'active');
  const same = [run('active', 1, 10260, 24948, 37908), run('shares', 1, 10260, 24948, 37908), run('minmax', 1, 10224, 27288, 38448)];
  assert.deepEqual(sharesCopied(same), []);
  // the seen-red case: a shares run whose Silver Falls differs is no longer the active player's game
  const apart = [run('active', 1, 10260, 24948, 37908), run('shares', 1, 10260, 25200, 37908)];
  const out = sharesCopied(apart);
  assert.equal(out.length, 1);
  assert.match(out[0], /shares 1: .*differ from the active run/);
  // a seed the active player did not run is not judged
  assert.deepEqual(sharesCopied([run('shares', 2, 1, 2, 3)]), []);
});

test('fix 3e part 2: a seed over the worst-seed line fails though its median passes (seen red on 2026.12.10-9)', () => {
  assert.equal(WORST, 1.5);
  const H = 3600, m = (who, seed, mesa) => ({ who, seed, mesa: mesa * H, mesaRun: true });
  // Thunder Mesa on the release bots of 2026.12.10-9: the best median 9.78 h (economy), defense seed 5 at 18.73 h and
  // swarm seed 5 at 15.96 h, while defense's median read 10% and swarm's 15% behind
  const runs = [m('defense', 1, 10.19), m('defense', 5, 18.73), m('swarm', 5, 15.96), m('swarm', 1, 10.87), m('economy', 1, 9.49), m('shares', 5, 18.73)];
  const out = worstMisses(runs, 'mesa', 9.78 * H, 'Thunder Mesa', w => w === 'shares', x => x.mesaRun);
  assert.deepEqual(out.map(l => l.split(':')[0]), ['defense 5', 'swarm 5']);
  // a run that played on and never got there is a miss; one that never played that far is not judged
  assert.equal(worstMisses([{ who: 'minmax', seed: 2, mesa: null, mesaRun: true }], 'mesa', 9.78 * H, 'Thunder Mesa', () => false, x => x.mesaRun).length, 1);
  assert.equal(worstMisses([{ who: 'minmax', seed: 2, mesa: null, mesaRun: false }], 'mesa', 9.78 * H, 'Thunder Mesa', () => false, x => x.mesaRun).length, 0);
});

test('fix 3e: the climb verdict names the worst seed and the allowance it used', () => {
  const H = 3600;
  // the release run of 2026.12.10-9: seed 5 never opened Silver Falls, and two seeds lost more than the line
  const v = climbVerdict([501 * 60, 422 * 60, 426 * 60, 599 * 60, null, 386 * 60], [128.5e3, 54.3e3, 44.3e3, 196.6e3, 230.6e3, 49.0e3]);
  assert.equal(v.miss.length, 0, v.miss.join(' | '));
  assert.match(v.text, /5 of 6 seeds/);
  assert.match(v.text, /seed 5 never/);
  assert.match(v.text, /230\.6K \(seed 5\)/);
  assert.match(v.text, /2 seeds over the line/);
  // seen red: three seeds that never open it are past the allowance (two of three seeds in time)
  const red = climbVerdict([501 * 60, null, 426 * 60, null, null, 386 * 60], [1, 1, 1, 1, 1, 1]);
  assert.equal(red.miss.length, 1);
  assert.match(red.miss[0], /3 of 6 seeds/);
  // and a median loss over the line fails as before
  assert.equal(climbVerdict([1 * H, 1 * H, 1 * H], [200e3, 200e3, 1]).miss.length, 1);
});
