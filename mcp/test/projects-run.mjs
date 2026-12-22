// Bundles projects.mjs (its libs import each other without extensions) and runs it.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'dist', 'projects.test.mjs');
execFileSync(path.join(here, '..', 'node_modules', '.bin', 'esbuild'), [path.join(here, 'projects.mjs'), '--bundle', '--platform=node', '--format=esm', `--outfile=${out}`, '--log-level=error'], { stdio: 'inherit' });
try { execFileSync(process.execPath, [out], { stdio: 'inherit' }); } catch { process.exitCode = 1; }
