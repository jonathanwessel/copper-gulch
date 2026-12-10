// node tools/bg.js <name> <tool.js> [args...]: starts a long check (smoke, shots, perf, the bots) in the background,
// detached from this shell, writing everything it prints to .checks/<name>.log and, when it ends, the line
// "<name> exit <code>" with its real exit code. Set env vars (SHOT_SIZES) before calling it; the check inherits them.
// Why (PLAN.md rule 6): a scheduled run cannot open a background Bash shell, and the hand-written
// `cmd /c "... & echo exit %ERRORLEVEL%"` read the code before the check ran, so "shots exit 0" stood under
// "page errors (6)" (2026-12-10, fix 3a; the rule already named `!errorlevel!`, and it was written wrong twice).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './serve.js';

const [name, tool, ...rest] = process.argv.slice(2);
if (process.env.CG_BG_RUNNER) {
  // the runner: plays the check, then appends its exit line
  const log = path.join(root, '.checks', name + '.log'), out = fs.openSync(log, 'a');
  const p = spawn(process.execPath, [tool, ...rest], { cwd: root, stdio: ['ignore', out, out] });
  p.on('exit', (code, sig) => { fs.appendFileSync(log, name + ' exit ' + (code ?? sig) + '\n'); process.exit(0); });
} else {
  if (!name || !tool) { console.error('usage: node tools/bg.js <name> <tool.js> [args...]'); process.exit(2); }
  fs.mkdirSync(path.join(root, '.checks'), { recursive: true });
  fs.writeFileSync(path.join(root, '.checks', name + '.log'), '');
  const r = spawn(process.execPath, [path.join(root, 'tools', 'bg.js'), name, tool, ...rest], { cwd: root, detached: true, stdio: 'ignore', env: { ...process.env, CG_BG_RUNNER: '1' } });
  r.unref();
  console.log('started ' + name + ': .checks/' + name + '.log ends with "' + name + ' exit <code>"');
}
