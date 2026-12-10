import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forInput, PAD_LINES } from '../src/ui/input-words.js';
import { EXPLAINERS, BOSS_CARD } from '../src/data/explainers.js';
import { GOALS } from '../src/data/goals.js';

/* The fresh-eyes read of 2026.12.09-3: with a controller in use the goal strip said "Tap the Lumber Camp". The verb
   follows the input in use: Tap for a finger or a mouse, Pick with a pad. */

test('a finger or a mouse reads the words as written', () => {
  for (const s of ['Tap the Lumber Camp.', 'Drag to move the map. Pinch to zoom. Twist two fingers to turn it.', BOSS_CARD]) assert.equal(forInput(s, false), s);
  assert.equal(forInput(null, true), null);
});

test('with a pad in use every form of tap becomes pick, and nothing else changes', () => {
  assert.equal(forInput('Tap the Lumber Camp.', true), 'Pick the Lumber Camp.');
  assert.equal(forInput('Tap Map, then tap Copper Gulch.', true), 'Pick Map, then pick Copper Gulch.');
  assert.equal(forInput('Tapping a tower opens its card. It taps out. You tapped it. Taps.', true), 'Picking a tower opens its card. It picks out. You picked it. Picks.');
  assert.equal(forInput('Tape on a stapled tapestry.', true), 'Tape on a stapled tapestry.'); // words that hold tap stay
});

test('a line that only fits fingers has its own controller line', () => {
  const cam = EXPLAINERS.find(e => e.id === 'camera');
  assert.ok(PAD_LINES[cam.text], 'the camera card has a controller line');
  assert.equal(forInput(cam.text, true), PAD_LINES[cam.text]);
  for (const s of Object.values(PAD_LINES)) assert.doesNotMatch(s, /\b(tap|drag|pinch|twist|finger)/i);
});

test('no tip card or goal written as text says tap, drag or pinch with a pad in use', () => {
  const texts = [];
  for (const e of EXPLAINERS) { if (typeof e.text === 'string') texts.push(e.text); if (typeof e.title === 'string') texts.push(e.title); }
  for (const g of GOALS) for (const k of ['text', 'title', 'doneText', 'heldText']) if (typeof g[k] === 'string') texts.push(g[k]);
  assert.ok(texts.filter(s => /\btap/i.test(s)).length > 20, 'the scan found the tap words it means to check');
  for (const s of texts) assert.doesNotMatch(forInput(s, true), /\b(tap\w*|drag|pinch)\b/i, s);
});
