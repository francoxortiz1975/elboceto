// Guards the light/dark themes: a colour written straight into a page's stylesheet cannot change with the theme.
// The count of hard-coded colours per stylesheet may go down, never up. When you add one on purpose (a brand colour,
// white text on a solid fill), run `npm run check:colors -- --update` and say why in the commit.
// Token files (where the colours are defined) are exempt: src/index.css and src/ui/noche*.css.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const BASELINE = join(ROOT, 'scripts', 'colors-baseline.json');
const EXEMPT = new Set(['src/index.css', 'src/ui/noche.css', 'src/ui/noche-app.css']);
const LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.css')) out.push(p);
  }
  return out;
}

// Light/dark override blocks are where literals belong: count only what is outside a theme selector.
function count(css) {
  let n = 0;
  for (const line of css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')) {
    if (/data-theme=/.test(line)) continue;
    n += (line.match(LITERAL) || []).length;
  }
  return n;
}

const now = {};
for (const f of walk(join(ROOT, 'src'))) {
  const rel = relative(ROOT, f);
  if (EXEMPT.has(rel)) continue;
  const n = count(readFileSync(f, 'utf8'));
  if (n) now[rel] = n;
}

if (process.argv.includes('--update') || !existsSync(BASELINE)) {
  writeFileSync(BASELINE, JSON.stringify(now, null, 1) + '\n');
  console.log('baseline written:', Object.values(now).reduce((a, b) => a + b, 0), 'literals in', Object.keys(now).length, 'files');
  process.exit(0);
}

const base = JSON.parse(readFileSync(BASELINE, 'utf8'));
const worse = Object.keys(now).filter((f) => now[f] > (base[f] || 0));
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
if (worse.length) {
  console.error('Hard-coded colours went up (they will not follow the theme):');
  for (const f of worse) console.error(`  ${f}: ${base[f] || 0} -> ${now[f]}`);
  console.error('Use a token (var(--nx-*), var(--mo-*), var(--text-*)) or put it inside a :root[data-theme=...] rule.');
  process.exit(1);
}
console.log(`ok  hard-coded colours: ${total(now)} (baseline ${total(base)})`);
