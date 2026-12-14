// Claude Code hook: keeps a conversation up to date with the project's journal. The first message of a session gets
// «En qué estamos» and the latest entries; each later one only what changed (nothing changed: nothing added).
//   UserPromptSubmit                -> the digest or the diff
//   SessionStart (compact / clear)  -> the context was rewritten: everything again
// Usage in <repo>/.claude/settings.local.json:  node journal-hook.mjs MediLyft
// It never blocks: on any problem it prints nothing and exits 0.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, readPlan, mutatePlan } from './cloud.mjs';
import * as J from '../../src/lib/journal';

const DIR = path.join(os.homedir(), '.config', 'boceto-mcp');
const areaRef = String(process.argv[2] || '').trim().toLowerCase();
const done = (out) => { if (out) process.stdout.write(`${out}\n`); process.exit(0); };
let told = false;
// The hook's own limit is 15 s. A slow cloud must not be silent: say it, and the next message tries again.
setTimeout(() => {
  if (!told) process.stdout.write('[Journal] No se pudo leer a tiempo (nube lenta). Si lo necesitas ahora, usa journal_read.\n');
  process.exit(0);
}, 12000).unref();

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// The end of this conversation's transcript, where the marks of its own recent writes are.
const tail = (f, size = 3e6) => {
  try {
    const fd = fs.openSync(f, 'r');
    const len = fs.fstatSync(fd).size;
    const buf = Buffer.alloc(Math.min(len, size));
    fs.readSync(fd, buf, 0, buf.length, len - buf.length);
    fs.closeSync(fd);
    return buf.toString('utf8');
  } catch { return ''; }
};
const readInput = () => new Promise((resolve) => {
  if (process.stdin.isTTY) return resolve({});
  let raw = '';
  process.stdin.on('data', (d) => { raw += d; });
  process.stdin.on('end', () => { try { resolve(JSON.parse(raw)); } catch { resolve({}); } });
});

(async () => {
  if (!areaRef) return done('');
  const input = await readInput();
  const sid = String(input.session_id || '').replace(/[^a-zA-Z0-9-]/g, '');
  if (!sid) return done('');
  const restart = input.hook_event_name === 'SessionStart';
  if (restart && !['compact', 'clear'].includes(input.source)) return done('');

  const cfg = loadConfig();
  const { plan } = await readPlan(cfg);
  const area = plan.areas.find((a) => a.name.trim().toLowerCase() === areaRef || a.id.toLowerCase() === areaRef);
  if (!area) return done('');

  // The conversation IRIS resumes is the pinned one of the area; any other is the person's work conversation.
  const conf = readJson(path.join(DIR, 'iris-areas.json')) || {};
  const find = (o) => (o || {})[Object.keys(o || {}).find((k) => k.trim().toLowerCase() === areaRef)];
  const me = ((find(conf.sessions) || {}).id === sid) ? 'iris' : 'conversacion';

  const store = path.join(DIR, 'journal');
  const file = path.join(store, `${sid}.json`);
  let cursor = restart ? null : readJson(file);
  if (cursor) {
    const acked = J.applyAcks(cursor, tail(input.transcript_path), plan, area.id);
    if (JSON.stringify(acked) !== JSON.stringify(cursor)) { cursor = acked; try { fs.writeFileSync(file, JSON.stringify(cursor), { mode: 0o600 }); } catch { /* next time */ } }
  }
  const body = J.digest(plan, area.id, cursor);

  // read-only copy inside the project
  const root = find(conf.areas);
  if (root && fs.existsSync(path.join(root, '.claude'))) {
    const copy = path.join(root, '.claude', 'journal.md');
    const md = J.toMarkdown(plan, area.id, area.name);
    try { if (!fs.existsSync(copy) || fs.readFileSync(copy, 'utf8') !== md) fs.writeFileSync(copy, md); } catch { /* the copy is a convenience */ }
  }
  if (!body) { told = true; return done(''); }

  const head = cursor
    ? `[Journal ${area.name} · novedades]`
    : `[Journal ${area.name}] Bitácora compartida entre el usuario, su conversación de trabajo y la de IRIS. Tu firma: ${me}.\nCuando se decida o cambie algo, anótalo (corto) con journal_add; una regla permanente del usuario, con journal_add_rule. Al cerrar un bloque de trabajo, reescribe «En qué estamos» con journal_set_state. Sin datos de pacientes ni claves. Si no tienes esas herramientas, dilo.`;
  // The text goes out first: the marks below must never cost the conversation its news.
  process.stdout.write(`${head}\n\n${body}\n`);
  told = true;
  fs.mkdirSync(store, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(J.cursorOf(plan, area.id)), { mode: 0o600 });
  try { await mutatePlan(cfg, (p) => ({ plan: J.markRead(p, area.id, me), result: null })); } catch { /* only the "last read" mark */ }
  return done('');
})().catch(() => done(''));
