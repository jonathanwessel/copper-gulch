// Evaluation 3 part 2 (2026-12-10): past the Convention's offer the climb goes on with no wall, so every number stays
// short. The suffixes stopped at Qi (10^18): a steam giant at wave 230 read "2214Qi" and one at wave 300 "984591094Qi",
// and a player who skips the Convention reaches wave 230 about 40 hours in (radium-road --late, seed 1: 215 at 38 h).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmt, fmtLive, fmtDmg } from '../src/ui/format.js';
import { WAVE, FOES } from '../src/data/foes.js';

const POWERS = Array.from({ length: 306 }, (_, p) => p);

test('every number up to 10^305 is short: at most 4 digits and a 2-letter suffix', () => {
  for (const p of POWERS) for (const m of [1, 1.234, 4.56, 9.99, 9.999]) {
    const n = m * 10 ** p;
    if (!isFinite(n)) continue;
    for (const [name, f] of [['fmt', fmt], ['fmtLive', fmtLive], ['fmtDmg', fmtDmg]]) {
      const s = f(n);
      assert.ok(s.length <= 6, `${name}(${n}) = ${s}`);
      assert.match(s, /^[0-9.]+(e[0-9]+|[A-Z][a-z]?)?$/, `${name}(${n}) = ${s}`);
      // a live count sits in a fixed cell sized for 5 characters ("99.9K", "999Qd"); a card's number may take 6
      if (name === 'fmtLive') assert.ok(s.length <= 5, `fmtLive(${n}) = ${s}`);
    }
  }
});

test('a bigger number never reads smaller: the suffixes climb in order', () => {
  const rank = s => { const m = /^([0-9.]+)(.*)$/.exec(s); return [m[2], +m[1]]; };
  let last = null;
  for (let p = 3; p < 66; p++) {
    const [suf] = rank(fmt(10 ** p)), k = Math.floor(p / 3);
    if (p % 3 === 0) { assert.notEqual(suf, last, `10^${p} has its own suffix, ${suf}`); last = suf; }
    else assert.equal(rank(fmt(10 ** p))[0], last, `10^${p} keeps the suffix of 10^${k * 3}`);
  }
});

test('a late boss reads plainly: the steam giant at waves 230, 300 and 600', () => {
  for (const w of [230, 300, 600]) {
    const hp = WAVE.hp(w) * FOES.giant.hp;
    assert.ok(fmt(hp).length <= 6, `wave ${w}: ${fmt(hp)}`);
  }
});
