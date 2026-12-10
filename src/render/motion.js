/* Motion: 'full' or 'calm' (M7, Juice and extras part 2). Calm keeps the camera still when a boss comes out and stops
   the page's own animations, as the device's own "reduce motion" setting does (index.html). Until the player picks one
   in the Menu, the game follows the device. The pick is kept on this device under cg-motion. */
const KEY = 'cg-motion';
const device = () => { try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
let picked = null;
try { const s = globalThis.localStorage && localStorage.getItem(KEY); if (s === 'full' || s === 'calm') picked = s; } catch (e) { /* private mode */ }
/* The motion in force: the player's pick, else the device's. */
export const motion = () => picked || (device() ? 'calm' : 'full');
export const calmMotion = () => motion() === 'calm';
/* The page wears html.calm while calm, so its animations stop (index.html). */
export function paintMotion() { if (typeof document !== 'undefined') document.documentElement.classList.toggle('calm', calmMotion()); }
export function setMotion(m) {
  picked = m === 'calm' || m === 'full' ? m : null;
  try { if (picked) localStorage.setItem(KEY, picked); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ }
  paintMotion();
}
