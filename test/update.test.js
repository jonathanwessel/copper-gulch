// Release versions: YYYY.MM.DD-N, compared by date and then by number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newer } from '../src/ui/update.js';
import { GAME_VERSION } from '../src/version.js';

test('newer compares dates first, then the release number', () => {
  assert.equal(newer('2026.11.17-1', '2026.11.16-9'), true);
  assert.equal(newer('2026.11.16-10', '2026.11.16-9'), true);
  assert.equal(newer('2026.11.16-2', '2026.11.16-2'), false);
  assert.equal(newer('2026.11.15-5', '2026.11.16-1'), false);
});

test('the game version has the release format', () => {
  assert.match(GAME_VERSION, /^\d{4}\.\d{2}\.\d{2}-\d+$/);
});

test('the title and Settings name the release, and Version names the dated number as the What\'s new card does (1.0, 2026-12-12)', async () => {
  const { versionWords, footWords } = await import('../src/ui/title.js');
  const { GAME_RELEASE } = await import('../src/version.js');
  assert.match(GAME_RELEASE, /^\d+\.\d+$/);
  assert.equal(versionWords('2026.12.12-8', '1.0'), 'Copper\u00a0Gulch\u00a01.0\u00a0· Version\u00a02026.12.12-8');
  assert.ok(footWords(GAME_VERSION, 'Up to date.').includes('Up\u00a0to\u00a0date\u00a0· Free'));
  const foot = footWords(GAME_VERSION, '');
  assert.ok(foot.startsWith('Copper\u00a0Gulch\u00a0' + GAME_RELEASE + '\u00a0· Version\u00a0' + GAME_VERSION), foot);
  assert.ok(!/(^|\n) ?·/.test(foot) && / ·/.test(foot.replace(/\u00a0/g, ' ')), foot);
});
