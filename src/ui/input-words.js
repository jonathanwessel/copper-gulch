/* Words that follow the last input used (the fresh-eyes read of 2026.12.09-3: with a controller in use the goal strip
   still said "Tap the Lumber Camp", and a controller cannot tap). With a pad in use, Tap becomes Pick in the goal strip,
   the tip cards and the toasts, and a line that only fits fingers gets its controller line. One function, so the words
   and the checks (test/input-words.test.js, tools/pad-check.js) read the same rule. No page here. */

// a whole line that only fits fingers, and its line for a controller
export const PAD_LINES = {
  'Drag to move the map. Pinch to zoom. Twist two fingers to turn it.': 'Push the right stick to move the map. Pull a trigger to zoom.',
};
const VERBS = { Tap: 'Pick', tap: 'pick', Taps: 'Picks', taps: 'picks', Tapped: 'Picked', tapped: 'picked', Tapping: 'Picking', tapping: 'picking' };

/* The words s as a player on this input reads them: s itself for a finger or a mouse, Pick for Tap with a pad. */
export function forInput(s, pad) {
  if (!pad || s == null) return s;
  const str = String(s);
  if (PAD_LINES[str]) return PAD_LINES[str];
  return str.replace(/\b(Tapping|tapping|Tapped|tapped|Taps|taps|Tap|tap)\b/g, w => VERBS[w]);
}
