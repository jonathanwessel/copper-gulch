// The stale cover fix (2026-12-12): a selection the pan limit stops short of its free part is as settled as it gets, so
// the goal lot's slide runs from there; before, the keep asked for the same 20 px every frame, the clamp put the view
// back, and fork-crossbow-desk's Sawmill lot stayed under the Crossbow card (7 of 25 points seen, the slide never judged
// for that selection: `alsoKey` null, `alsoMoved` still the last selection's). The camera needs a page to run, so the
// shots' goal lot check is its gate (seen red with the strip scene's view put-back taken out); these pin the code's shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const cam = fs.readFileSync(new URL('../src/render/camera.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const shots = fs.readFileSync(new URL('../tools/shots.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('a keep the pan limit holds runs the goal lot slide from where it stands', () => {
  const keep = cam.slice(cam.indexOf('  keep(p, key'), cam.indexOf('  alsoFit(key'));
  assert.match(keep, /const held = \(g1, g2\) => \{[^\n]*this\.clamp\(s\)/, 'the keep tries its slide against the pan limit');
  // both slides (to the roomiest part's middle, and to the nearest free part) hand over when held
  assert.equal(keep.split('if (held(g1, g2)) { this.alsoFit(key, p, q, raw, here); return; }').length - 1, 2);
});

test('the goal lot slide and step back only move as far as the pan limit lets them', () => {
  const also = cam.slice(cam.indexOf('  alsoFit(key'), cam.indexOf('  slideTo('));
  assert.match(also, /const reach = s => \{ const c = \{ \.\.\.s \}; this\.clamp\(c\);/);
  assert.match(also, /if \(reach\(s\)\) \{/);
  assert.match(also, /if \(!reach\(s\) \|\| !free\(lot\(s\)\)\) continue;/);
});

test('the map card keeps a wave number on its word line (Polish judgment part 2a item 1)', async () => {
  const { keepWaves } = await import('../src/ui/map.js');
  const NB = String.fromCharCode(160);
  assert.equal(keepWaves('The vault fell on wave 20 and was rebuilt. Back to wave 18.'), 'The vault fell on wave' + NB + '20 and was rebuilt. Back to wave' + NB + '18.');
  assert.equal(keepWaves('Waves on hold.'), 'Waves on hold.');
  const map = fs.readFileSync(new URL('../src/ui/map.js', import.meta.url), 'utf8');
  assert.match(map, /keepWaves\(retryState\(game, t\) === 'stuck' \? retryLine\(game, t\) : lostLine\(t\)\)/, 'the loss line on the map card goes through it');
});

test('the shots no longer put the view back after the controller scenes', () => {
  const strip = shots.slice(shots.indexOf("['strip', "), shots.indexOf('\n', shots.indexOf("['strip', ")));
  assert.ok(strip.length > 0);
  assert.ok(!strip.includes('Object.assign(r.t, window.__padView.t)'), 'the later scenes start from the view the tip left');
});
