// End-to-end check: the built server talks to a fake Supabase (the two RPCs, in memory) over stdio.
import http from 'node:http';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const today = new Date(); const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const yday = new Date(today.getTime() - 864e5);
let db = {
  stamp: '2026-01-01T00:00:00.000001+00:00', n: 1,
  plan: {
    areas: [{ id: 'life', name: 'Life', c: 0 }, { id: 'loginet', name: 'Loginet', c: 5 }],
    items: [
      { id: 'a1', area: 'life', text: 'Pagar luz', done: false, day: iso(yday), at: 'any' },
      { id: 'a2', area: 'loginet', text: 'Reunión', done: false, day: iso(today), at: 600, dur: 30 },
      { id: 'a3', area: 'life', text: 'Cambiar número', done: false, day: 'later', at: 'any' }
    ]
  }
};
let conflictOnce = false;
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const j = body ? JSON.parse(body) : {};
    const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (j.p_token !== 'secret') return send(400, { message: 'invalid token' });
    if (req.url.split('?')[0].endsWith('mcp_plan_get')) return send(200, [{ plan: db.plan, updated_at: db.stamp }]);
    if (req.url.endsWith('mcp_plan_set')) {
      if (conflictOnce) { conflictOnce = false; db.n++; db.stamp = `2026-01-01T00:00:0${db.n}.000001+00:00`; return send(400, { message: 'conflict' }); }
      if (j.p_expected !== db.stamp) return send(400, { message: 'conflict' });
      db.plan = j.p_plan; db.n++; db.stamp = `2026-01-01T00:00:0${db.n}.000001+00:00`; return send(200, db.stamp);
    }
    send(404, {});
  });
});
await new Promise((r) => srv.listen(0, r));
const url = `http://127.0.0.1:${srv.address().port}`;

const client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({
  command: 'node', args: ['dist/server.mjs'],
  env: { ...process.env, BOCETO_SUPABASE_URL: url, BOCETO_SUPABASE_KEY: 'anon', BOCETO_TOKEN: 'secret', HOME: '/nonexistent', IRIS_AREAS: JSON.stringify({ areas: { Loginet: '/Users/x/loginet-web' } }) }
}));
const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return (r.isError ? 'ERROR: ' : '') + r.content[0].text; };
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

console.log('tools:', (await client.listTools()).tools.map((t) => t.name).join(', '));
let t = await call('get_today'); ok(t.includes('Reunión') && t.includes('Pagar luz'), 'get_today shows today and overdue');
t = await call('list_backlog'); ok(t.includes('Cambiar número'), 'list_backlog');
t = await call('add_item', { text: 'Preparar demo', area: 'loginet', day: 'tomorrow', time: '15:30', duration_minutes: 90, source: 'chat test' });
ok(t.includes('15:30–17:00'), 'add_item with time'); ok(db.plan.items.at(-1).src === 'chat test', 'source saved');
const newId = db.plan.items.at(-1).id;
t = await call('add_item', { text: 'Sin área', area: 'nope' }); ok(t.startsWith('ERROR') && t.includes('Life'), 'unknown area lists areas');
t = await call('add_item', { text: 'Idea', area: 'LIFE' }); ok(typeof db.plan.items.at(-1).at === 'number' && /^\d{4}-/.test(db.plan.items.at(-1).day) && t.includes('Con hora según las reglas'), 'no day -> gets a time by the rules, area case-insensitive');
conflictOnce = true;
t = await call('complete_item', { id: 'a1' }); ok(!t.startsWith('ERROR') && db.plan.items.find((i) => i.id === 'a1').done, 'conflict is retried');
t = await call('move_item', { id: newId, day: 'today', band: 'pm' }); ok(typeof db.plan.items.find((i) => i.id === newId).at === 'number' && t.includes('Con hora según las reglas'), 'move_item to a band ends with a time');
t = await call('edit_item', { id: 'a2', note: 'sala 3' }); ok(db.plan.items.find((i) => i.id === 'a2').note === 'sala 3', 'edit_item');
t = await call('delete_item', { id: 'a3' }); ok(!db.plan.items.some((i) => i.id === 'a3'), 'delete_item');
const content = JSON.parse(fs.readFileSync(new URL('../../docs/sumay-instagram.plan.json', import.meta.url)));
t = await call('import_content_plan', { plan: content }); ok(/39 bloques nuevos/.test(t) && db.plan.stacks['sumay-instagram-stories'], 'import_content_plan');
t = await call('get_range', { from: iso(today), to: '2030-01-01', area: 'Sumay' }); ok(t.includes('Reel ·'), 'get_range by area');
// The imported Sumay plan has fixed 2026 dates, so it becomes overdue as time passes: only check the completed item.
t = await call('get_overdue'); ok(!t.includes('Pagar luz'), 'completed item is no longer overdue');
// ---- scheduler tools ----
db.plan.items.push({ id: 'od1', area: 'loginet', text: 'Factura atrasada', done: false, day: iso(yday), at: 'any' });
db.plan.items.push({ id: 'od2', area: 'life', text: 'Llamar al banco', done: false, day: iso(new Date(today.getTime() - 3 * 864e5)), at: 600, dur: 30 });
db.plan.items.push({ id: 'od3', area: 'life', text: 'Revisar correo', done: false, day: iso(yday), at: 'any' });
db.plan.items.push({ id: 'od4', area: 'life', text: 'Idea vieja', done: false, day: iso(yday), at: 'any' });
t = await call('get_overdue_proposals'); ok(t.includes('Factura atrasada') && t.includes('propuesta:') && t.includes('alternativas:'), 'get_overdue_proposals lists proposal + alternatives');
t = await call('get_scheduler_settings'); ok(t.includes('Pila de áreas') && t.includes('Pesos:'), 'get_scheduler_settings');
t = await call('resolve_overdue', { id: 'od1', action: 'accept' });
let od1 = db.plan.items.find((i) => i.id === 'od1'); ok(!t.startsWith('ERROR') && od1.day >= iso(today) && typeof od1.at === 'number', 'resolve accept moves to a future slot');
ok(db.plan.scheduler.history.at(-1).kind === 'accept' && db.plan.scheduler.history.at(-1).by === 'claude', 'history records accept by claude');
t = await call('resolve_overdue', { id: 'od2', action: 'move', day: 'tomorrow', time: '16:00' });
let od2 = db.plan.items.find((i) => i.id === 'od2'); ok(od2.at === 960 && od2.dur === 30, 'resolve move to a given day/time keeps duration');
t = await call('resolve_overdue', { id: 'od3', action: 'done' }); ok(db.plan.items.find((i) => i.id === 'od3').done === true, 'resolve done');
t = await call('resolve_overdue', { id: 'od4', action: 'later' }); ok(typeof db.plan.items.find((i) => i.id === 'od4').at === 'number', 'resolve later places it further on, with a time');
t = await call('resolve_overdue', { id: 'od4', action: 'move' }); ok(t.startsWith('ERROR'), 'move without day is an error');
t = await call('resolve_overdue', { id: 'nope', action: 'done' }); ok(t.startsWith('ERROR'), 'unknown id is an error');
t = await call('get_overdue_proposals'); ok(!t.includes('Factura atrasada'), 'resolved items leave the overdue list');
// ---- locks ----
t = await call('lock_item', { id: 'a2' }); ok(!t.startsWith('ERROR') && db.plan.items.find((i) => i.id === 'a2').lock === true && t.includes('[candado]'), 'lock_item sets the lock');
t = await call('move_item', { id: 'a2', day: 'tomorrow', time: '11:00' }); const a2 = db.plan.items.find((i) => i.id === 'a2');
ok(t.startsWith('ERROR') && t.includes('candado') && a2.day === iso(today) && a2.at === 600, 'move_item refuses a locked item and leaves it untouched');
t = await call('lock_item', { id: 'od3', locked: true }); db.plan.items.find((i) => i.id === 'od3').done = false;
db.plan.items.push({ id: 'lk1', area: 'loginet', text: 'Demo con candado', done: false, day: iso(yday), at: 600, dur: 60, lock: true });
t = await call('get_overdue_proposals'); ok(t.includes('Demo con candado') && t.includes('CON CANDADO') && !/Demo con candado[^\n]*\n\s+propuesta/.test(t), 'overdue locked item gets no proposal');
t = await call('resolve_overdue', { id: 'lk1', action: 'accept' }); ok(t.startsWith('ERROR') && t.includes('candado'), 'resolve accept refuses a locked item');
t = await call('resolve_overdue', { id: 'lk1', action: 'move', day: 'tomorrow', time: '10:00' }); ok(t.startsWith('ERROR'), 'resolve move refuses a locked item');
t = await call('resolve_overdue', { id: 'lk1', action: 'done' }); ok(!t.startsWith('ERROR'), 'a locked item can still be marked done');
t = await call('lock_item', { id: 'a2', locked: false }); ok(!('lock' in db.plan.items.find((i) => i.id === 'a2')), 'lock_item locked=false removes the key');
t = await call('lock_item', { id: 'od4' }); ok(!t.startsWith('ERROR'), 'once it has a time it can be locked');
t = await call('move_item', { id: 'a2', day: 'tomorrow', time: '11:00' }); ok(!t.startsWith('ERROR'), 'unlocked item moves again');
// ---- area rules: windows, default durations, meetings ----
db.plan.scheduler = { ...(db.plan.scheduler || {}), areaRules: { loginet: { from: '21:00', to: '21:30', taskMin: 30, meetFrom: '21:00', meetTo: '22:00', meetMin: 60 } } };
t = await call('add_item', { text: 'Tarea loginet', area: 'loginet', day: 'tomorrow', time: '21:00' }); ok(t.includes('21:00–21:30'), 'add_item takes the area task length (Loginet 30 min)');
t = await call('add_item', { text: 'Reunión loginet', area: 'loginet', day: 'tomorrow', time: '21:00', kind: 'meeting' }); ok(t.includes('21:00–22:00') && t.includes('[reunión]') && db.plan.items.at(-1).kind === 'meeting', 'meeting reserves 60 min');
t = await call('add_item', { text: 'Con duración', area: 'loginet', day: 'tomorrow', time: '18:00', duration_minutes: 45 }); ok(t.includes('18:00–18:45'), 'explicit duration wins');
t = await call('get_scheduler_settings'); ok(/Loginet: tareas 21:00–21:30, 30 min cada una; reuniones 21:00–22:00, 60 min/.test(t) && /Life: tareas cualquier hora/.test(t), 'get_scheduler_settings lists area rules');
// ---- IRIS: inbox between the hub and one conversation per area ----
const hook = (mode, area = 'Loginet') => new Promise((resolve) => execFile('node', ['dist/iris-hook.mjs', mode], { env: { ...process.env, IRIS_AREA: area, BOCETO_SUPABASE_URL: url, BOCETO_SUPABASE_KEY: 'anon', BOCETO_TOKEN: 'secret', HOME: '/nonexistent' }, timeout: 15000 }, (err, stdout) => resolve({ code: err ? err.code : 0, out: stdout })));
const notes = () => (db.plan.iris && db.plan.iris.notes) || [];
db.plan.iris = { notes: [] }; // start the IRIS checks with an empty inbox (earlier tests already moved things and left notes)
t = await call('assign_order', { area: 'Loginet', text: 'Entregar informe', brief: 'Preparar el informe mensual con las cifras de octubre y dejarlo en /docs.', day: 'tomorrow', time: '21:00', duration_minutes: 30, lock: true });
const ord = db.plan.items.find((i) => i.text === 'Entregar informe');
ok(!t.startsWith('ERROR') && ord && ord.lock === true && ord.src === 'iris', 'assign_order creates a locked block');
ok(notes().some((n) => n.kind === 'order' && n.dir === 'to_area' && n.item === ord.id && /informe mensual/.test(n.text) && !n.read), 'assign_order leaves the full brief in the area inbox, linked to the block');
t = await call('areas_summary'); ok(/Loginet: \d+ abiertas/.test(t) && /1 para el área/.test(t), 'areas_summary shows unread notes per area');
const h1 = await hook('session');
ok(h1.code === 0 && /\[IRIS · Loginet\] 1 nota nueva/.test(h1.out) && /informe mensual/.test(h1.out) && /Protocolo IRIS/.test(h1.out) && /report_progress/.test(h1.out), 'hook (session start) prints the note and the protocol by itself');
ok(notes().filter((n) => n.area === 'loginet' && n.dir === 'to_area').every((n) => n.read), 'the hook marks what it showed as read');
const h2 = await hook('prompt'); ok(h2.code === 0 && h2.out.trim() === '', 'hook (each prompt) is silent when there is nothing new');
t = await call('leave_note', { area: 'Loginet', text: 'El cliente cambió la fecha: ahora es el viernes.', kind: 'change' });
const h3 = await hook('prompt'); ok(/cliente cambió la fecha/.test(h3.out) && !/Protocolo/.test(h3.out), 'hook (prompt) shows only the new note, without repeating the protocol');
const h4 = await hook('prompt'); ok(h4.out.trim() === '', 'and does not show it twice');
const hx = await hook('session', 'Inventada'); ok(/no existe en El Boceto/.test(hx.out) && hx.code === 0, 'unknown area: a clear line, never a failure');
t = await call('leave_note', { area: 'Life', text: 'Nota para Life' }); t = await call('read_notes', { area: 'Loginet' }); ok(/sin notas nuevas/.test(t) && !/Life/.test(t), 'read_notes is per area');
t = await call('read_notes', { area: 'Life' }); ok(/Nota para Life/.test(t), 'read_notes returns the area notes');
t = await call('read_notes', { area: 'Life' }); ok(/sin notas nuevas/.test(t), 'and marks them read');
t = await call('report_progress', { area: 'Loginet', text: 'Informe listo en /docs/informe-octubre.md; falta que lo revises.', item_id: ord.id, done: true });
ok(!t.startsWith('ERROR') && db.plan.items.find((i) => i.id === ord.id).done === true, 'report_progress with done marks the block as done');
t = await call('read_notes', { for: 'hub' }); ok(/Informe listo/.test(t) && /avance/.test(t), 'the hub reads the report the area left');
t = await call('areas_summary'); ok(/0 para el área, 0 para el centro/.test(t.split('\n').find((l) => l.startsWith('Loginet')) || ''), 'summary counts are back to zero after reading');
t = await call('report_progress', { area: 'Loginet', text: 'x', item_id: 'nope' }); ok(t.startsWith('ERROR'), 'report_progress with an unknown block is an error');
db.plan.items.push({ id: 'mv1', area: 'life', text: 'Cosa movible', done: false, day: iso(today), at: 'any' });
t = await call('move_item', { id: 'mv1', day: 'tomorrow', band: 'pm' });
ok(notes().some((n) => n.item === 'mv1' && n.kind === 'change' && n.area === 'life' && /se movió de/.test(n.text)), 'move_item tells the area what changed');
t = await call('lock_item', { id: 'mv1' }); ok(notes().some((n) => n.item === 'mv1' && /candado/.test(n.text)), 'lock_item tells the area');
t = await call('delete_item', { id: 'mv1' }); ok(notes().some((n) => /se borró del plan/.test(n.text)), 'delete_item tells the area');
// ---- IRIS+: an order that was opened and finished without report_progress is reported by the launcher ----
{
  const osM = await import('node:os'); const pM = await import('node:path');
  const tmp0 = fs.mkdtempSync(pM.join(osM.tmpdir(), 'iris-fin-'));
  db.plan.items.push({ id: 'fin1', area: 'loginet', text: 'Terminó sin avance', done: true, day: iso(today), at: 600, dur: 30, iris: { launch: true, state: 'launched' } });
  await new Promise((resolve) => execFile('node', ['dist/iris-launcher.mjs', '--once'], { env: { ...process.env, HOME: tmp0, BOCETO_SUPABASE_URL: url, BOCETO_SUPABASE_KEY: 'anon', BOCETO_TOKEN: 'secret', IRIS_AREAS: '{}', IRIS_STAGGER_MS: '0' }, timeout: 20000 }, () => resolve()));
  ok(notes().some((n) => n.item === 'fin1' && n.dir === 'to_hub' && n.from === 'launcher' && /se marcó como hecho/.test(n.text)) && db.plan.items.find((i) => i.id === 'fin1').iris.reported === true, 'a finished IRIS+ order gets a report for the hub even if the conversation had no report_progress');
}
// ---- IRIS+: opening by itself is the DEFAULT (no need to ask for it) ----
{
  const mk = async (args) => { await call('assign_order', { brief: 'x', time: '10:00', ...args }); return db.plan.items.filter((i) => i.text === args.text).at(-1); };
  let it1 = await mk({ area: 'Loginet', text: 'def-on', day: 'tomorrow' });
  ok(it1.iris && it1.iris.launch === true && it1.iris.state === 'pending', 'default: a timed task in an area with a registered folder opens by itself');
  t = await call('assign_order', { area: 'Loginet', text: 'def-on-msg', brief: 'x', day: 'tomorrow', time: '11:00' }); ok(/se abrirá sola cuando empiece el bloque/.test(t), 'and the answer says so');
  it1 = await mk({ area: 'Loginet', text: 'def-off-explicit', day: 'tomorrow', autostart: false }); ok(!it1.iris, 'autostart: false turns it off');
  it1 = await mk({ area: 'Loginet', text: 'def-meeting', day: 'tomorrow', kind: 'meeting' }); ok(!it1.iris, 'a meeting never opens a session by default');
  it1 = await mk({ area: 'Life', text: 'def-nofolder', day: 'tomorrow' }); ok(!it1.iris, 'an area with no folder registered here is not marked by default');
  t = await call('assign_order', { area: 'Life', text: 'def-nofolder-msg', brief: 'x', day: 'tomorrow', time: '12:00' }); ok(/no tiene carpeta registrada/.test(t) && !/OJO/.test(t) && !/se abrirá sola cuando empiece/.test(t), 'and the answer says why, calmly');
  it1 = await mk({ area: 'Loginet', text: 'def-past', day: iso(yday) }); ok(!it1.iris, 'a block whose time already passed is not marked');
  it1 = await mk({ area: 'Loginet', text: 'def-later', day: 'later', time: undefined }); ok(!it1.iris, 'something without day and time cannot open by itself');
  t = await call('assign_order', { area: 'Life', text: 'force-nofolder', brief: 'x', day: 'tomorrow', time: '13:00', autostart: true }); ok(/OJO: el área Life no tiene carpeta/.test(t), 'forcing it where there is no folder warns loudly');
}
// ---- IRIS+: the launcher opens an area's conversation when its block starts ----
const os = await import('node:os'); const pathMod = await import('node:path');
const tmp = fs.mkdtempSync(pathMod.join(os.tmpdir(), 'iris-launch-'));
const log = pathMod.join(tmp, 'opened.log');
const opener = pathMod.join(tmp, 'opener.sh');
fs.writeFileSync(opener, `#!/bin/sh\necho "$1|$2" >> "${log}"\n`, { mode: 0o755 });
const launcher = (args = ['--once'], areasJson) => new Promise((resolve) => execFile('node', ['dist/iris-launcher.mjs', ...args], { env: { ...process.env, HOME: tmp, BOCETO_SUPABASE_URL: url, BOCETO_SUPABASE_KEY: 'anon', BOCETO_TOKEN: 'secret', IRIS_AREAS: areasJson || JSON.stringify({ areas: { Loginet: '/Users/x/loginet-web' } }), IRIS_OPENER: opener, IRIS_STAGGER_MS: '0' }, timeout: 20000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, out: `${stdout}${stderr}` })));
const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
if (nowMin >= 5 && nowMin < 23 * 60) {
  t = await call('assign_order', { area: 'Loginet', text: 'Arrancar solo', brief: 'Cargar los textos finales y avisar.', day: 'today', time: hhmm(nowMin - 2), duration_minutes: 60, autostart: true });
  const auto = db.plan.items.find((i) => i.text === 'Arrancar solo');
  ok(!t.startsWith('ERROR') && auto && auto.iris.launch === true && auto.iris.state === 'pending' && !/OJO/.test(t), 'assign_order with autostart: true marks the block');
  t = await call('assign_order', { area: 'Loginet', text: 'Sin hora', brief: 'x', day: 'tomorrow', autostart: true }); ok(t.startsWith('ERROR') && /hora exacta|time/.test(t), 'autostart without an exact time is refused');
  let l = await launcher(['--dry-run']); ok(/abriría: Arrancar solo/.test(l.out) && !fs.existsSync(log), 'dry run says what it would open and opens nothing');
  ok(db.plan.items.find((i) => i.id === auto.id).iris.state === 'pending', 'and changes nothing');
  l = await launcher(); const opened = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
  const stored = db.plan.items.find((i) => i.id === auto.id);
  ok(opened.length === 1 && opened[0].startsWith('/Users/x/loginet-web|'), 'the launcher opened one conversation, in the area folder');
  const promptFile = opened[0].split('|')[1]; const promptText = fs.readFileSync(promptFile, 'utf8');
  ok(/Cargar los textos finales/.test(promptText) && /área Loginet/.test(promptText) && promptText.includes(auto.id), 'its first message carries the order and the block id');
  ok(stored.iris.state === 'launched' && notes().some((n) => n.dir === 'to_hub' && n.from === 'launcher' && n.item === auto.id), 'the block is marked launched and the hub gets a note');
  l = await launcher(); ok(fs.readFileSync(log, 'utf8').trim().split('\n').length === 1, 'a second pass does not open it again');
  db.plan.items.push({ id: 'old1', area: 'life', text: 'De ayer', done: false, day: iso(yday), at: 600, dur: 30, iris: { launch: true, state: 'pending' } });
  l = await launcher(); ok(db.plan.items.find((i) => i.id === 'old1').iris.state === 'missed' && notes().some((n) => n.item === 'old1' && /no se abrió a tiempo/.test(n.text)), 'a block whose time passed without opening is marked missed and reported');
  db.plan.items.push({ id: 'nodir', area: 'life', text: 'Sin carpeta', done: false, day: iso(today), at: Math.max(0, nowMin - 2), dur: 60, iris: { launch: true, state: 'pending' } });
  const before = fs.readFileSync(log, 'utf8'); l = await launcher(); ok(fs.readFileSync(log, 'utf8') === before && db.plan.items.find((i) => i.id === 'nodir').iris.state === 'pending', 'an area with no folder opens nothing and stays pending');
  const broken = pathMod.join(tmp, 'broken.sh'); fs.writeFileSync(broken, '#!/bin/sh\nexit 3\n', { mode: 0o755 });
  db.plan.items.push({ id: 'fail1', area: 'loginet', text: 'Se rompe', done: false, day: iso(today), at: Math.max(0, nowMin - 2), dur: 60, iris: { launch: true, state: 'pending' } });
  await new Promise((resolve) => execFile('node', ['dist/iris-launcher.mjs', '--once'], { env: { ...process.env, HOME: tmp, BOCETO_SUPABASE_URL: url, BOCETO_SUPABASE_KEY: 'anon', BOCETO_TOKEN: 'secret', IRIS_AREAS: JSON.stringify({ areas: { Loginet: '/x' } }), IRIS_OPENER: broken, IRIS_STAGGER_MS: '0' } }, () => resolve()));
  ok(db.plan.items.find((i) => i.id === 'fail1').iris.state === 'missed' && notes().some((n) => n.item === 'fail1' && /No pude abrir/.test(n.text)), 'if opening fails it is reported to the hub, not retried forever');
  t = await call('autostart_item', { id: 'nodir', on: false }); ok(!('iris' in db.plan.items.find((i) => i.id === 'nodir')), 'autostart_item off removes the mark');
  t = await call('autostart_item', { id: 'a2' }); ok(!t.startsWith('ERROR') && db.plan.items.find((i) => i.id === 'a2').iris.launch === true, 'autostart_item on marks an existing timed block');
  // Desarrollo tab tools
  t = await call('add_dev_stack', { name: 'Recordatorios', area: 'Life', day: 'tomorrow' }); ok(!t.startsWith('ERROR') && db.plan.items.some((i) => i.text === 'Recordatorios' && i.dev && i.dev.r === 'build'), 'add_dev_stack creates a feature with its Desarrollo piece');
  const devId = db.plan.items.find((i) => i.text === 'Recordatorios').id;
  t = await call('add_dev_piece', { stack_id: devId, role: 'plan', note: 'Qué y cómo' }); ok(!t.startsWith('ERROR') && db.plan.items.some((i) => i.dev && i.dev.s === devId && i.dev.r === 'plan' && i.note === 'Qué y cómo'), 'add_dev_piece adds the Plan with its comments');
  t = await call('add_dev_piece', { stack_id: devId, role: 'plan' }); ok(t.startsWith('ERROR') && /ya tiene/.test(t), 'a second Plan for the same feature is refused');
  await call('add_item', { area: 'Life', text: 'Tarea suelta de desarrollo', day: 'later' });
  const looseId = db.plan.items.find((i) => i.text === 'Tarea suelta de desarrollo').id;
  t = await call('add_dev_piece', { stack_id: looseId, role: 'check', text: 'Probar con paciente real' }); ok(!t.startsWith('ERROR') && db.plan.items.find((i) => i.id === looseId).dev.r === 'build', 'an open task that is not a stack yet becomes one when it gets a piece');
  ok(typeof db.plan.items.find((i) => i.id === devId).at === 'number' && !db.plan.items.find((i) => i.id === devId).iris, 'a new feature gets a time and does not start by itself');
  t = await call('set_dev_stack', { stack_id: devId, day: '2026-12-01', time: '21:30', launch: true });
  ok(!t.startsWith('ERROR') && db.plan.items.filter((i) => i.dev && i.dev.s === devId).every((i) => i.day === '2026-12-01') && db.plan.items.find((i) => i.id === devId).at === 1290 && db.plan.items.find((i) => i.id === devId).iris.launch === true && db.plan.iris.notes.some((n) => n.item === devId && n.kind === 'order'), 'set_dev_stack moves every piece, sets the time and leaves the order for the area when the launch is on');
  t = await call('set_dev_stack', { stack_id: devId, time: 'none' }); ok(!t.startsWith('ERROR') && typeof db.plan.items.find((i) => i.id === devId).at === 'number' && db.plan.items.find((i) => i.id === devId).iris.launch === false, 'time none leaves it with a time chosen by the rules, and clears the time and the launch');
  t = await call('set_dev_stack', { stack_id: devId, time: '25:99' }); ok(t.startsWith('ERROR'), 'a wrong time is refused');
  await call('add_dev_stack', { name: 'Feature B', area: 'Life', day: 'tomorrow' }); await call('add_dev_stack', { name: 'Feature C', area: 'Life', day: 'tomorrow' });
  const bId = db.plan.items.find((i) => i.text === 'Feature B').id; const cId = db.plan.items.find((i) => i.text === 'Feature C').id;
  t = await call('batch_dev_stacks', { stack_ids: [bId], day: 'tomorrow', time: '22:00' }); ok(t.startsWith('ERROR'), 'a batch needs at least two features');
  t = await call('batch_dev_stacks', { stack_ids: [bId, cId], day: 'tomorrow', time: '22:00' });
  const bi = db.plan.items.find((i) => i.id === bId); const ci = db.plan.items.find((i) => i.id === cId);
  ok(!t.startsWith('ERROR') && bi.iris.batch && bi.iris.batch === ci.iris.batch && ci.at === bi.at + bi.dur && bi.iris.launch && ci.iris.launch && db.plan.iris.notes.filter((n) => [bId, cId].includes(n.item) && n.kind === 'order').length === 2, 'batch_dev_stacks puts the features one after another with the same batch id and leaves one order per feature');
  // ticket codes (MediLyft has a code scheme)
  db.plan.areas.push({ id: 'medilyft', name: 'MediLyft', c: 4 });
  t = await call('add_dev_stack', { name: 'Flujo del bot', area: 'MediLyft', tag: 'cb', day: 'later' }); ok(!t.startsWith('ERROR') && /M0001\.1/.test(t) && /Chat B2B/.test(await call('list_dev_stacks', { area: 'MediLyft' })), 'add_dev_stack gives the order code M0001.1 and the product as a tag');
  t = await call('add_dev_modification', { parent: 'm0001', name: 'Cambiar el saludo' }); ok(!t.startsWith('ERROR') && /M0001\.2/.test(t), 'add_dev_modification is the next version of the order');
  t = await call('add_dev_piece', { stack_id: 'M0001.1', role: 'plan' }); ok(!t.startsWith('ERROR') && db.plan.items.some((i) => i.dev && i.dev.r === 'plan' && i.text.includes('Flujo del bot')), 'tools accept the ticket code instead of the id');
  t = await call('assign_dev_code', { stack: 'M0001.1', tag: 'A' }); ok(t.startsWith('ERROR') && /no cambian/.test(t), 'a code that exists cannot be reassigned');
  t = await call('set_dev_tag', { stack: 'M0001.1', tag: 'P' }); ok(/Etiqueta actualizada/.test(t) && /Psicología/.test(await call('list_dev_stacks', { area: 'MediLyft' })), 'set_dev_tag changes the product without touching the code');
  t = await call('mark_dev_deployed', { stack: 'M0001.2' }); ok(/Marcado como subido a main/.test(t) && db.plan.items.find((i) => i.dev && i.dev.code === 'M0001.2').dev.deployed, 'mark_dev_deployed closes a ticket pushed by hand');
  t = await call('mark_dev_deployed', { stack: 'M0001.2' }); ok(t.startsWith('ERROR') && /Ya está/.test(t), 'mark_dev_deployed: twice is refused');
  t = await call('list_dev_stacks', { area: 'MediLyft' }); ok(/M0001\.1 · \[Psicología\] Flujo del bot/.test(t) && /M0001\.2 · \[Chat B2B\] Cambiar el saludo/.test(t), 'list_dev_stacks shows the code and the product tag');
  db.plan.areas = db.plan.areas.filter((a) => a.id !== 'medilyft'); db.plan.items = db.plan.items.filter((i) => i.area !== 'medilyft');
  t = await call('list_dev_stacks', { area: 'Life' }); ok(/Recordatorios/.test(t) && /Plan:/.test(t) && /Probar con paciente real/.test(t), 'list_dev_stacks shows features with their pieces and comments');
} else { console.log('skip  IRIS+ launcher checks (too close to midnight to test with the real clock)'); }
// ── Inbox tools ──
t = await call('list_inbox'); ok(/INBOX \(0\)/.test(t) && /\(vacío\)/.test(t) && /Life, Loginet/.test(t), 'list_inbox: empty, and lists the areas');
t = await call('add_inbox', { text: '  Llamar   al dentista ' }); ok(/Anotado en el Inbox: \[[^\]]+\] Llamar al dentista/.test(t) && db.plan.inbox.length === 1, 'add_inbox saves a clean one-line note');
t = await call('add_inbox', { text: '   ' }); ok(t.startsWith('ERROR') && db.plan.inbox.length === 1, 'add_inbox rejects an empty note');
db.plan.inbox.push({ id: 'old1', text: 'Ordenar facturas', at: Date.now() - 9 * 864e5 });
t = await call('list_inbox'); ok(/INBOX \(2, 1 viejas\)/.test(t) && /\[old1\] Ordenar facturas · hace 9 d · VIEJA/.test(t) && !/Llamar al dentista.*VIEJA/.test(t), 'list_inbox marks only the notes older than a week');
t = await call('place_inbox', { id: 'nada', area: 'Life', day: 'today' }); ok(t.startsWith('ERROR') && /list_inbox/.test(t), 'place_inbox: unknown note');
t = await call('place_inbox', { id: 'old1', area: 'nope', day: 'today' }); ok(t.startsWith('ERROR') && /Life/.test(t) && db.plan.inbox.length === 2, 'place_inbox: unknown area leaves the note in the inbox');
t = await call('place_inbox', { id: 'old1', area: 'Life' }); ok(t.startsWith('ERROR') && /día concreto/.test(t), 'place_inbox needs a real day');
t = await call('place_inbox', { id: 'old1', area: 'LIFE', day: iso(new Date(today.getTime() + 3 * 864e5)), band: 'pm' });
{ const it = db.plan.items.at(-1); ok(/Ubicada/.test(t) && it.text === 'Ordenar facturas' && it.area === 'life' && typeof it.at === 'number' && it.at >= 13 * 60 && it.at < 19 * 60 && !it.urgent && db.plan.inbox.length === 1 && db.plan.inbox[0].id !== 'old1', 'place_inbox: note becomes a block (area, day, band) and leaves the inbox'); }
const rest = db.plan.inbox[0].id;
t = await call('place_inbox', { id: rest, area: 'Loginet', day: 'today', time: '16:00', urgent: true });
{ const it = db.plan.items.at(-1); ok(it.at === 960 && typeof it.dur === 'number' && it.urgent === true && db.plan.inbox.length === 0, 'place_inbox: exact time with duration, urgent flag'); }
// ── Finance tools ──
const mk = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const MES = mk(today), MES_ANT = mk(new Date(today.getFullYear(), today.getMonth() - 1, 15));
t = await call('finance_summary'); ok(/no hay nada todavía/.test(t), 'finance_summary: empty');
t = await call('finance_add_expense', { label: 'Train', amount: 80, category: 'Transporte' }); ok(t.startsWith('ERROR') && /ninguna/.test(t), 'finance_add_expense: no categories yet explains how to create one');
t = await call('finance_add_category', { name: 'Transporte', icon: 'train-front' }); ok(/Categoría creada: Transporte \[/.test(t) && db.plan.finance.cats.length === 1, 'finance_add_category');
t = await call('finance_add_category', { name: 'transporte' }); ok(t.startsWith('ERROR') && /Ya existe/.test(t), 'finance_add_category: duplicate by name (case-insensitive)');
t = await call('finance_add_category', { name: 'Ahorro', icon: 'no-existe', kind: 'saving' }); ok(db.plan.finance.cats[1].icon === 'wallet' && db.plan.finance.cats[1].kind === 'saving', 'finance_add_category: unknown icon falls back, saving kind');
t = await call('finance_add_expense', { label: 'Train', amount: '80,5', category: 'transporte', note: 'bono' }); ok(/Gasto anotado/.test(t) && db.plan.finance.months[MES].items[0].amount === 80.5, 'finance_add_expense: comma decimal, category by name, current month');
const itemId = db.plan.finance.months[MES].items[0].id;
t = await call('finance_add_expense', { label: 'x', amount: 'abc', category: 'Transporte' }); ok(t.startsWith('ERROR') && /importe/.test(t) && db.plan.finance.months[MES].items.length === 1, 'finance_add_expense: invalid amount is refused');
t = await call('finance_add_expense', { label: 'x', amount: 5, category: 'Nope' }); ok(t.startsWith('ERROR') && /Transporte, Ahorro/.test(t), 'finance_add_expense: unknown category lists the existing ones');
t = await call('finance_add_expense', { label: 'x', amount: 5, category: 'Transporte', month: '2026-13' }); ok(t.startsWith('ERROR') && /AAAA-MM/.test(t), 'finance: a bad month is refused');
t = await call('finance_add_expense', { label: 'Savings', amount: 200, category: 'Ahorro', month: MES_ANT }); ok(db.plan.finance.months[MES_ANT].items.length === 1, 'finance_add_expense: another month');
t = await call('finance_edit_expense', { id: itemId, amount: 90, category: 'Ahorro' }); ok(/Línea actualizada/.test(t) && db.plan.finance.months[MES].items[0].amount === 90 && db.plan.finance.months[MES].items[0].cat === db.plan.finance.cats[1].id, 'finance_edit_expense: amount and category');
t = await call('finance_edit_expense', { id: 'nada', amount: 1 }); ok(t.startsWith('ERROR') && /finance_summary/.test(t), 'finance_edit_expense: unknown id');
t = await call('finance_set_rate', { rate: '0,9' }); ok(db.plan.finance.rates.USD === 0.9, 'finance_set_rate');
t = await call('finance_set_rate', { rate: 0 }); ok(t.startsWith('ERROR') && db.plan.finance.rates.USD === 0.9, 'finance_set_rate: zero refused, the rate stays');
t = await call('finance_add_income', { name: 'Work', amount: 1000 }); ok(/Ingreso anotado/.test(t) && /1000 €/.test(t), 'finance_add_income: EUR');
t = await call('finance_add_income', { name: 'MediLyft', amount: 300, currency: 'USD' }); ok(/= 270 €/.test(t), 'finance_add_income: USD converts with the general rate');
t = await call('finance_add_income', { name: 'Loginet', amount: 200, currency: 'USD', rate: 0.8 }); ok(/= 160 €/.test(t), 'finance_add_income: its own rate');
const incId = db.plan.finance.months[MES].incomes[1].id;
t = await call('finance_edit_income', { id: incId, amount: 400 }); ok(/= 360 €/.test(t), 'finance_edit_income');
t = await call('finance_add_wish', { name: 'Teclado', price: 85 }); t = await call('finance_add_wish', { name: 'Mochila', price: 5000 }); t = await call('finance_add_wish', { name: 'Zapatillas', price: 95 });
t = await call('finance_summary'); ok(/Queda 1430 €/.test(t) && /\[[^\]]+\] Train: 90 €/.test(t) && /Teclado: 85 € · alcanza/.test(t) && /Mochila: 5000 € · falta 3655 €/.test(t) && /Zapatillas: 95 € · alcanza/.test(t), 'finance_summary: totals, line ids, wishlist fit (an unaffordable wish does not block the next)');
const wId = db.plan.finance.wish[2].id;
t = await call('finance_edit_wish', { id: wId, move: 'up' }); ok(db.plan.finance.wish.map((w) => w.name).join() === 'Teclado,Zapatillas,Mochila', 'finance_edit_wish: moves up in priority');
t = await call('finance_edit_wish', { id: wId, price: 100 }); ok(db.plan.finance.wish[1].price === 100, 'finance_edit_wish: price');
t = await call('finance_delete_wish', { id: wId }); ok(db.plan.finance.wish.length === 2, 'finance_delete_wish');
t = await call('finance_delete_income', { id: incId }); ok(db.plan.finance.months[MES].incomes.length === 2, 'finance_delete_income');
t = await call('finance_delete_expense', { id: itemId }); ok(/Borrada: Train/.test(t) && db.plan.finance.months[MES].items.length === 0, 'finance_delete_expense');
t = await call('finance_copy_month', { month: MES }); ok(t.startsWith('ERROR') && /ya tiene datos/.test(t), 'finance_copy_month: refuses to copy onto a month with data');
t = await call('finance_copy_month', { month: mk(new Date(today.getFullYear(), today.getMonth() + 1, 15)) }); ok(/Mes copiado/.test(t) && db.plan.finance.months[mk(new Date(today.getFullYear(), today.getMonth() + 1, 15))].incomes.length === 2, 'finance_copy_month: next month starts from the last one with data');
ok(db.plan.areas.length >= 2 && db.plan.items.length >= 3, 'finance tools never touch areas or blocks');
// ── School tools ──
const dayPlus = (n) => iso(new Date(today.getTime() + n * 864e5));
t = await call('school_summary'); ok(/no hay cursos todavía/.test(t), 'school_summary: empty');
t = await call('school_add_course', { name: 'Programmation objet avancée', code: '26_S1_POO', mode: 'mixto', coef: 3 }); ok(/Curso creado/.test(t) && db.plan.school.courses[0].code === '26_S1_POO', 'school_add_course');
t = await call('school_add_course', { name: 'Otro', code: '26_s1_poo' }); ok(t.startsWith('ERROR') && /Ya existe un curso con el código/.test(t), 'school_add_course: duplicate code (any case)');
t = await call('school_add_course', { name: 'programmation objet avancée' }); ok(t.startsWith('ERROR') && /Ya existe un curso llamado/.test(t), 'school_add_course: duplicate name');
t = await call('school_add_course', { name: 'Marketing', code: '26_S1_MARKETING', mode: 'examen' }); ok(db.plan.school.courses.length === 2, 'school_add_course: a second course');
t = await call('school_set_deadline', { course: 'POO', label: 'Examen final', date: dayPlus(10), kind: 'exam', note: 'sin documentos' }); ok(/Fecha guardada/.test(t) && /en 10 días/.test(t) && db.plan.school.courses[0].deadlines.length === 1, 'school_set_deadline: by partial name, shows the days left');
t = await call('school_set_deadline', { course: '26_S1_POO', label: 'Entrega MapApp', date: dayPlus(3), kind: 'delivery' }); ok(/en 3 días/.test(t), 'school_set_deadline: by folder code');
t = await call('school_set_deadline', { course: 'POO', label: 'x', date: '10/12/2026' }); ok(t.startsWith('ERROR') && /AAAA-MM-DD/.test(t) && db.plan.school.courses[0].deadlines.length === 2, 'school_set_deadline: a bad date is refused');
t = await call('school_set_deadline', { course: 'Nope', label: 'x', date: dayPlus(1) }); ok(t.startsWith('ERROR') && /26_S1_POO, 26_S1_MARKETING/.test(t), 'school_set_deadline: unknown course lists the real ones');
t = await call('school_set_deadline', { course: 'POO', label: 'sin fecha' }); ok(t.startsWith('ERROR') && /hacen falta label y date/.test(t), 'school_set_deadline: creating needs a label and a date');
const dlId = db.plan.school.courses[0].deadlines[0].id;
t = await call('school_set_deadline', { course: 'POO', id: dlId, date: dayPlus(12), note: '' }); ok(/Fecha actualizada/.test(t) && /en 12 días/.test(t) && !('note' in db.plan.school.courses[0].deadlines[0]), 'school_set_deadline: edits by id, an empty note clears it');
t = await call('school_set_deadline', { course: 'POO', id: 'nada', date: dayPlus(1) }); ok(t.startsWith('ERROR') && /school_summary/.test(t), 'school_set_deadline: unknown id');
t = await call('school_add_grade', { course: '26_S1_POO', label: 'TP1', score: '14,5', weight: 20 });
t = await call('school_add_grade', { course: '26_S1_POO', label: 'Partiel', score: 8, weight: 30 }); ok(/Nota apuntada/.test(t) && /Promedio ahora 10,6/.test(t) && /Necesita 10,6 en el 50%/.test(t) === false && /en el 50% que falta/.test(t), 'school_add_grade: average and what is needed on the rest');
t = await call('school_add_grade', { course: 'POO', label: 'x', score: 25, weight: 10 }); ok(t.startsWith('ERROR') && /entre 0 y 20/.test(t) && db.plan.school.courses[0].grades.length === 2, 'school_add_grade: a score above the scale is refused');
t = await call('school_summary'); ok(/PRÓXIMAS FECHAS/.test(t) && /26_S1_POO · Entrega: Entrega MapApp/.test(t) && /26_S1_POO · Examen: Examen final/.test(t) && t.indexOf('Entrega MapApp') < t.indexOf('Examen final'), 'school_summary: all courses, soonest deadline first');
t = await call('school_summary', { course: 'marketing' }); ok(/Marketing/.test(t) && !/Programmation/.test(t) && /sin fechas/.test(t) && /sin notas/.test(t), 'school_summary: one course, with a hint when it has no dates');
const gId = db.plan.school.courses[0].grades[1].id;
t = await call('school_edit_grade', { id: gId, score: 16 }); ok(/Nota actualizada/.test(t) && db.plan.school.courses[0].grades[1].score === 16, 'school_edit_grade');
t = await call('school_edit_grade', { id: 'nada', score: 1 }); ok(t.startsWith('ERROR'), 'school_edit_grade: unknown id');
t = await call('school_edit_course', { course: 'Marketing', coef: 2, target: 14 }); ok(db.plan.school.courses[1].coef === 2 && db.plan.school.courses[1].target === 14, 'school_edit_course');
// study blocks of a course
db.plan.areas.push({ id: 'school', name: 'School', c: 1 });
t = await call('add_item', { text: 'Repasar héritage', course: 'POO', day: 'tomorrow', time: '18:00', duration_minutes: 90 });
const st = db.plan.items.find((i) => i.text === 'Repasar héritage');
ok(/Añadido/.test(t) && st && st.area === 'school' && st.course === db.plan.school.courses[0].id && /\[curso: 26_S1_POO\]/.test(t), 'add_item with a course: goes to the School area, linked to the course, shown with its code');
t = await call('add_item', { text: 'x', course: 'Nope' }); ok(t.startsWith('ERROR') && /Cursos:/.test(t), 'add_item: unknown course');
t = await call('add_item', { text: 'x' }); ok(t.startsWith('ERROR'), 'add_item: neither area nor course is refused');
t = await call('autostart_item', { id: st.id }); ok(/Arranque automático activado/.test(t) && /courseRoot/.test(t), 'autostart_item for a study block warns when this computer has no courses root');
t = await call('school_delete_grade', { id: gId }); ok(/Nota borrada/.test(t) && db.plan.school.courses[0].grades.length === 1, 'school_delete_grade');
t = await call('school_delete_deadline', { id: dlId }); ok(/Fecha borrada/.test(t) && db.plan.school.courses[0].deadlines.length === 1, 'school_delete_deadline');
t = await call('school_delete_deadline', { id: dlId }); ok(t.startsWith('ERROR'), 'school_delete_deadline: already gone');
// semesters and evaluation parts
t = await call('school_add_course', { name: 'Programmation web', code: '26_S2_WEB', mode: 'proyecto' }); ok(db.plan.school.courses.find((c) => c.code === '26_S2_WEB').sem === undefined, 'school_add_course: no semester set, it is read from the code');
t = await call('school_summary', { semester: 'S2' }); ok(/Programmation web/.test(t) && !/Programmation objet/.test(t) && /Semestre 2/.test(t), 'school_summary: filter by semester (read from the code)');
t = await call('school_summary', { semester: 'anual' }); ok(/no hay cursos en Anual/.test(t), 'school_summary: an empty semester says so');
t = await call('school_edit_course', { course: 'Marketing', semester: 'S2' }); ok(db.plan.school.courses.find((c) => c.name === 'Marketing').sem === 'S2', 'school_edit_course: move to another semester');
t = await call('school_summary', { semester: 'S1' }); ok(!/Marketing/.test(t) && /Programmation objet/.test(t), 'school_summary: S1 no longer has the moved course');
t = await call('school_set_part', { course: 'POO', label: 'Examen final', weight: 60 }); ok(/Parte guardada/.test(t) && /60% definido, no 100%/.test(t), 'school_set_part: creates, warns when the total is not 100');
t = await call('school_set_part', { course: 'POO', label: 'MapApp', weight: '40' }); ok(/40% \(el curso tiene 100% definido\)|vale 40% \(el curso tiene 100% definido\)/.test(t), 'school_set_part: second part completes 100%');
t = await call('school_set_part', { course: 'POO', label: 'x', weight: 150 }); ok(t.startsWith('ERROR') && /entre 1 y 100/.test(t), 'school_set_part: a weight above 100 is refused');
t = await call('school_set_part', { course: 'POO', label: 'x' }); ok(t.startsWith('ERROR') && /label y weight/.test(t), 'school_set_part: creating needs both');
const pooParts = db.plan.school.courses[0].parts;
t = await call('school_set_part', { course: 'POO', id: pooParts[1].id, weight: 30 }); ok(/Parte actualizada/.test(t) && db.plan.school.courses[0].parts[1].weight === 30, 'school_set_part: edit by id');
t = await call('school_summary', { course: 'POO' }); ok(/PENDIENTE \(sin nota\)/.test(t) && /Evaluación \(90% definido\)/.test(t), 'school_summary: shows the parts and which are still pending');
t = await call('school_add_grade', { course: 'POO', label: 'Examen', score: 13, part: 'examen final' }); ok(/Nota apuntada/.test(t) && db.plan.school.courses[0].grades.at(-1).weight === 60 && db.plan.school.courses[0].grades.at(-1).part === pooParts[0].id, 'school_add_grade: by part name, weight comes from the part');
t = await call('school_add_grade', { course: 'POO', label: 'x', score: 10, part: 'nope' }); ok(t.startsWith('ERROR') && /Examen final, MapApp/.test(t), 'school_add_grade: unknown part lists the real ones');
t = await call('school_add_grade', { course: 'POO', label: 'x', score: 10 }); ok(t.startsWith('ERROR'), 'school_add_grade: neither weight nor part is refused');
t = await call('school_delete_part', { id: pooParts[0].id }); ok(/Parte borrada/.test(t) && db.plan.school.courses[0].parts.length === 1 && db.plan.school.courses[0].grades.some((g) => g.label === 'Examen' && !('part' in g)), 'school_delete_part: keeps the grades, unlinked');
t = await call('school_delete_part', { id: 'nada' }); ok(t.startsWith('ERROR'), 'school_delete_part: unknown id');
// dates with a time and a part
t = await call('school_set_part', { course: '26_S1_POO', label: 'Contrôle continu', weight: 40 });
t = await call('school_set_deadline', { course: 'POO', label: 'CC 1', date: dayPlus(5), time: '14:30', part: 'contrôle continu' }); ok(/Fecha guardada/.test(t) && /Control continuo/.test(t) && new RegExp(dayPlus(5) + ' 14:30').test(t), 'school_set_deadline: with a time and a part (by name); the type is deduced from the part');
const ccPart = db.plan.school.courses[0].parts.find((x) => x.label === 'Contrôle continu');
ok(db.plan.school.courses[0].deadlines.at(-1).part === ccPart.id && db.plan.school.courses[0].deadlines.at(-1).kind === 'cc' && db.plan.school.courses[0].deadlines.at(-1).time === '14:30', 'the date stores part, kind and time');
t = await call('school_set_deadline', { course: 'POO', label: 'x', date: dayPlus(5), time: '25:00' }); ok(t.startsWith('ERROR') && /HH:MM/.test(t), 'school_set_deadline: a bad time is refused');
t = await call('school_set_deadline', { course: 'POO', label: 'x', date: dayPlus(5), part: 'nope' }); ok(t.startsWith('ERROR') && /Partes:/.test(t), 'school_set_deadline: unknown part lists the real ones');
const ccDl = db.plan.school.courses[0].deadlines.at(-1).id;
t = await call('school_set_deadline', { course: 'POO', id: ccDl, time: '' }); ok(!('time' in db.plan.school.courses[0].deadlines.at(-1)), 'school_set_deadline: an empty time removes it');
t = await call('school_set_deadline', { course: 'POO', label: 'Soutenance', date: dayPlus(9), kind: 'delivery' }); ok(/Entrega/.test(t), 'school_set_deadline: a kind given by hand');
// tasks tied to a course
t = await call('add_item', { text: 'TP sin materia', area: 'School', day: 'tomorrow' }); const loose = db.plan.items.find((i) => i.text === 'TP sin materia');
t = await call('edit_item', { id: loose.id, course: 'POO' }); ok(/Actualizado/.test(t) && /\[curso: 26_S1_POO\]/.test(t) && db.plan.items.find((i) => i.id === loose.id).course === db.plan.school.courses[0].id, 'edit_item: ties a task to a course (by name), keeping the rest');
t = await call('edit_item', { id: loose.id, course: 'Nope' }); ok(t.startsWith('ERROR') && /Cursos:/.test(t) && db.plan.items.find((i) => i.id === loose.id).course, 'edit_item: an unknown course is refused and the link stays');
t = await call('edit_item', { id: loose.id, course: '' }); ok(!('course' in db.plan.items.find((i) => i.id === loose.id)), 'edit_item: an empty course unties it');
t = await call('edit_item', { id: loose.id, text: 'TP renombrado' }); ok(db.plan.items.find((i) => i.id === loose.id).text === 'TP renombrado', 'edit_item: renaming still works');
ok(db.plan.areas.length >= 3 && db.plan.items.length >= 4 && !!db.plan.finance, 'school tools never touch finance or other blocks');
await client.close(); srv.close();
