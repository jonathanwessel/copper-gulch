// Clarity fix 8af: from the fresh-eyes read of 2026.11.28-2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { barTitle, waveBar, waveTitle } from '../src/ui/wave.js';
import { stateWord } from '../src/ui/state.js';
import { EFFECT_WORDS } from '../src/ui/foe.js';

// (6) "Raids ♥ 20 in 1:59" read as 20 raids: a won outpost's bar reads the map label's own words, its vault first
test('a won outpost bar reads as its map label does', () => {
  const won = { won: true, wave: 10 };
  for (const timer of [5, 59, 119]) {
    const ws = { phase: 'break', hold: false, timer };
    assert.equal(barTitle(won) + ' ' + waveBar(ws, true).word, stateWord({ state: 'raids', won: true, timer }));
  }
  assert.equal(barTitle(won) + ' ' + waveBar({ phase: 'wave', hold: false, queue: [], foes: [] }, true).word, stateWord({ state: 'fight', won: true }));
  assert.equal(waveBar({ phase: 'break', hold: true, timer: 9 }, true).word, 'On hold');
  // a town still climbing keeps its wave number and Fighting, and the raiders card keeps its name
  assert.equal(barTitle({ won: false, wave: 7 }), 'Wave 7');
  assert.equal(waveBar({ phase: 'wave', hold: false }).word, 'Fighting');
  assert.equal(waveTitle(won), 'Raids');
});

// (4) every effect word says what happens to the raider, not a bare amount ("Extra damage 1s")
test('the raider card effect words describe the raider', () => {
  assert.doesNotMatch(EFFECT_WORDS.brittle, /^Extra/);
  assert.match(EFFECT_WORDS.brittle, /^Takes /);
});

// (1) one word wherever a place's lock shows, and the Capital's running contract named by what happens
test('a locked place reads one word, and a running contract reads as goods on their way', async () => {
  const { LOCKED_WORD } = await import('../src/ui/state.js');
  const { capitalWord, contractDone } = await import('../src/ui/capital.js');
  assert.equal(LOCKED_WORD, 'Not open yet');
  assert.equal(capitalWord('', { good: 'timber' }), '', 'no word since clarity fix 8an, the picture and its arrow say it');
  assert.equal(capitalWord('', null), 'Take a contract');
  assert.equal(capitalWord('Ready', null), 'Ready');
  assert.match(contractDone({ good: 'timber', coins: 10, influence: 2 }), /delivered/);
});
