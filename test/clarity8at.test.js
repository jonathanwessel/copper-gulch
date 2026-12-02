// Clarity fix 8at, from the fresh-eyes read of 2026.12.01-5's Radium sky shots: birds near a close camera, the
// airship's shadow, and what says airships come.
import test from 'node:test';
import assert from 'node:assert/strict';
import { birdSize, BIRD_NEAR, BIRD_FULL } from '../src/render/life-plan.js';
import { TESLA_WORDS } from '../src/data/goals.js';
import { TOWNS } from '../src/data/towns/index.js';
import { textIssues } from '../tools/audit.js';

test('8at (1): a bird near the camera is not drawn, and grows to full size farther off', () => {
  assert.equal(birdSize(0), 0);
  assert.equal(birdSize(BIRD_NEAR), 0);
  assert.equal(birdSize(BIRD_FULL), 1);
  assert.equal(birdSize(40), 1);
  const mid = birdSize((BIRD_NEAR + BIRD_FULL) / 2);
  assert.ok(mid > 0 && mid < 1);
  // the home view looks from about 19 units away and the birds fly 3-5 up: they stay whole there
  assert.ok(BIRD_FULL < 10);
});

test('8at (4): the Tesla step says when airships come, the wave every town with a sky lane sends them from', () => {
  const m = TESLA_WORDS.text.match(/wave (\d+)/);
  assert.ok(m, 'the Tesla step names the wave airships come from');
  const sky = Object.values(TOWNS).filter(t => t.board && t.board.sky);
  assert.ok(sky.length >= 2);
  for (const t of sky) assert.equal(t.waves.airFrom, +m[1], t.name + ' sends airships from another wave');
  assert.ok(TESLA_WORDS.text.length <= 48, 'no longer than the longest step already on the strip');
  assert.deepEqual(textIssues(TESLA_WORDS.text), []);
});

// a quiet guard never hides a missing part: the birds shrink only when the town view hands them the camera's place
test('8at (1): the town view gives the birds the camera each frame', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/render/town-view.js', import.meta.url), 'utf8');
  assert.match(src, /board\.life\.eye = v\.cam\.position/);
});
