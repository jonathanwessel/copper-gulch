import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BURST, coinsFor, landsAt, Flights, fanOffset } from '../src/ui/coinburst.js';

test('a lump sends 3 coins for small change, one more each tenfold, at most BURST.most', () => {
  assert.equal(coinsFor(1), 3);
  assert.equal(coinsFor(50), 3);
  assert.equal(coinsFor(1000), 5);
  assert.equal(coinsFor(25000), 6);
  assert.equal(coinsFor(1e12), BURST.most);
});

test('the counter counts up as the coins land, and reaches the whole lump', () => {
  const f = new Flights(), n = 4;
  f.add(1000, n, 10);
  assert.equal(f.pending(10), 1000); // nothing landed at the start
  assert.equal(f.pending(10 + landsAt(0) - .001), 1000);
  assert.equal(f.pending(10 + landsAt(0)), 750); // the first coin carries a quarter
  assert.equal(f.pending(10 + landsAt(1)), 500);
  assert.equal(f.pending(10 + landsAt(n - 1)), 0); // every coin landed: the counter shows the whole purse
  // what is left only falls as time goes on, so the counter never counts down while coins land
  let last = Infinity;
  for (let t = 10; t < 12; t += .01) { const p = f.pending(t); assert.ok(p <= last); last = p; }
});

test('two bursts add up, and a burst is dropped once its last coin lands', () => {
  const f = new Flights();
  f.add(100, 3, 0); f.add(60, 3, .2);
  assert.equal(f.pending(.2), 160);
  assert.equal(f.tidy(landsAt(2) - .01), true);
  assert.equal(f.tidy(landsAt(2)), true); // the second is still flying
  assert.equal(f.list.length, 1);
  assert.equal(f.tidy(.2 + landsAt(2)), false);
  assert.equal(f.pending(5), 0);
  f.add(0, 3, 0); f.add(10, 0, 0); // nothing to fly
  assert.equal(f.list.length, 0);
});

test('the coins fan out upward, apart from one another', () => {
  const n = 6, pts = Array.from({ length: n }, (_, i) => fanOffset(i, n));
  for (const [, y] of pts) assert.ok(y < 0, 'every coin goes up first');
  const xs = pts.map(p => p[0]);
  assert.ok(xs[0] < 0 && xs[n - 1] > 0, 'they spread left and right');
  assert.equal(new Set(pts.map(p => p.join())).size, n);
  assert.deepEqual(fanOffset(0, 1).map(Math.round), [0, fanOffset(0, 1)[1]]);
});

test('a burst lands within a second, so the counter is never far behind the purse', () => {
  assert.ok(landsAt(BURST.most - 1) < 1.3);
});
