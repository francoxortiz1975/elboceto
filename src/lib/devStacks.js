// Dev stacks: one row per feature, with up to three pieces: Plan -> Desarrollo -> Verificación.
// Every piece is an ordinary plan block (so it also shows in Día / Tablero / Semana / Mes and the MCP can read it);
// `dev: { s: stackId, r: 'plan' | 'build' | 'check' }` ties it to its stack. The stack id is the id of its Desarrollo block.
import { uid, isoOf, addDays } from './areaPlan';
import { addNotes } from './iris';
import { findDue } from './irisLaunch';

export const DEV_ROLES = [
  { role: 'plan', label: 'Plan', hint: 'Qué se va a hacer y cómo' },
  { role: 'build', label: 'Desarrollo', hint: 'La feature' },
  { role: 'check', label: 'Verificación', hint: 'Pruebas, revisión, despliegue' }
];

export const isDev = (it) => !!(it && it.dev && it.dev.s);

// Stacks of one area, ordered by day (undated ones last) and then by creation order.
export function devStacks(plan, areaId) {
  const items = plan.items.filter((i) => isDev(i) && (!areaId || i.area === areaId));
  const out = [];
  items.filter((i) => i.dev.r === 'build').forEach((main) => {
    out.push({
      id: main.id,
      main,
      plan: items.find((i) => i.dev.s === main.id && i.dev.r === 'plan') || null,
      check: items.find((i) => i.dev.s === main.id && i.dev.r === 'check') || null
    });
  });
  const order = (s) => (/^\d{4}/.test(s.main.day || '') ? s.main.day : '9999');
  return out.map((s, i) => ({ s, i })).sort((a, b) => order(a.s).localeCompare(order(b.s)) || a.i - b.i).map((x) => x.s);
}

export function addDevStack(plan, { area, name, day, note = '' }) {
  const text = String(name || '').trim();
  if (!text) return { plan, id: null };
  const id = uid();
  const item = { id, area, text, done: false, day: day || 'later', at: 'any', src: 'desarrollo', dev: { s: id, r: 'build', created: new Date().toISOString() }, ...(note ? { note } : {}) };
  return { plan: { ...plan, items: [...plan.items, item] }, id };
}

// Adds the Plan or Verificación piece of a stack (same day as the feature).
export function addDevSlot(plan, stackId, role) {
  const main = plan.items.find((i) => i.id === stackId);
  if (!main || role === 'build' || plan.items.some((i) => isDev(i) && i.dev.s === stackId && i.dev.r === role)) return { plan, id: null };
  const id = uid();
  const label = DEV_ROLES.find((r) => r.role === role).label;
  const item = { id, area: main.area, text: `${label}: ${main.text}`, done: false, day: main.day, at: 'any', src: 'desarrollo', dev: { s: stackId, r: role } };
  return { plan: { ...plan, items: [...plan.items, item] }, id };
}

export const editDevItem = (plan, id, patch) => ({ ...plan, items: plan.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

// Moves the whole stack to another day.
export const moveDevStack = (plan, stackId, day) => ({ ...plan, items: plan.items.map((i) => (isDev(i) && i.dev.s === stackId && !i.done ? { ...i, day } : i)) });

// Removes one piece; removing the Desarrollo piece removes the whole stack.
export function removeDevItem(plan, id) {
  const it = plan.items.find((i) => i.id === id);
  if (!it) return plan;
  const gone = isDev(it) && it.dev.r === 'build' ? (i) => isDev(i) && i.dev.s === id : (i) => i.id === id;
  return { ...plan, items: plan.items.filter((i) => !gone(i)) };
}

// ---- importing what already exists ----
// Open blocks of the area that are not dev pieces yet (and are not generated content: reels, films, habits) become one-block stacks,
// so the tasks that were already in the backlog show up here. Returns the same plan when there is nothing to import.
// Done blocks of the last 30 days are imported too, so what was finished shows up. Those from before yesterday count as already validated;
// the recent ones wait for the user to look at them and validate.
// A meeting is something to attend, not work for the queue: it never becomes a ticket.
export const isMeetingBlock = (i) => i.kind === 'meeting' || /^reuni[oó]n\b/i.test((i.text || '').trim());
const importable = (i, areaId, since) => i.area === areaId && !isDev(i) && !isMeetingBlock(i) && !i.stackId && !i.reel && !i.film && !i.gen && !i.deploy && (!i.done || (/^\d{4}/.test(i.day || '') && i.day >= since));
export function migrateToDev(plan, areaId, today = isoOf(new Date())) {
  const since = addDays(today, -30);
  if (!plan.items.some((i) => importable(i, areaId, since))) return plan;
  const fresh = addDays(today, -1);
  return { ...plan, items: plan.items.map((i) => (importable(i, areaId, since) ? { ...i, dev: { s: i.id, r: 'build', ...(i.done && i.day < fresh ? { v: true } : {}) } } : i)) };
}

// ---- finished work waits for the user to validate it ----
export const needsReview = (it) => !!(it && isDev(it) && it.done && !it.dev.v);
export const isValidated = (it) => !!(it && isDev(it) && it.done && it.dev.v);
export const toggleDevDone = (plan, id) => ({ ...plan, items: plan.items.map((i) => {
  if (i.id !== id || !isDev(i)) return i;
  const { v, vAt, doneAt, ...dev } = i.dev; // finishing (or reopening) it starts a new review
  return { ...i, done: !i.done, dev: i.done ? dev : { ...dev, doneAt: new Date().toISOString() } };
}) });
export const setDevValid = (plan, id, on) => ({ ...plan, items: plan.items.map((i) => {
  if (!(i.id === id && isDev(i))) return i;
  const { vAt, ...dev } = i.dev;
  return { ...i, dev: on ? { ...dev, v: true, vAt: new Date().toISOString() } : { ...dev, v: false } };
}) });
// A stack leaves the default view once everything in it that is done has been validated and the feature itself is done.
// A feature that IRIS+ built has a local branch: it is not settled until that branch is in main (or the user says it needs no deploy).
export const needsDeploy = (it) => !!(it && isDev(it) && it.iris && it.iris.launch === true && !it.dev.deployed && !it.dev.nodeploy);
export const stackSettled = (st) => isValidated(st.main) && !needsDeploy(st.main) && [st.plan, st.check].every((p) => !p || isValidated(p) || !p.done);
// What the area's conversation said when it finished (the latest report of the block, not the launcher's automatic notices).
export function reportOf(plan, itemId) {
  const notes = ((plan.iris && plan.iris.notes) || []).filter((n) => n.item === itemId && n.dir === 'to_hub' && n.from !== 'launcher' && n.kind === 'report');
  return notes.length ? notes[notes.length - 1].text : '';
}

// ---- dragging ----
// Drop a piece (or a one-block stack) onto the EMPTY Plan / Verificación slot of another stack. The piece takes that role and the stack's day.
// Returns { plan, error }: a stack that already has its own Plan / Verificación pieces cannot be folded into another one.
export function dropDev(plan, dragId, targetStackId, role) {
  const it = plan.items.find((i) => i.id === dragId);
  const main = plan.items.find((i) => i.id === targetStackId);
  if (!it || !main || !isDev(it) || role === 'build' || it.id === targetStackId) return { plan, error: '' };
  if (plan.items.some((i) => isDev(i) && i.dev.s === targetStackId && i.dev.r === role)) return { plan, error: 'Ese hueco ya está ocupado.' };
  if (it.dev.r === 'build' && plan.items.some((i) => isDev(i) && i.dev.s === it.id && i.id !== it.id)) return { plan, error: 'Ese stack ya tiene su propio plan o verificación: sepáralos primero.' };
  const day = /^\d{4}/.test(main.day || '') ? main.day : it.day;
  return { plan: { ...plan, items: plan.items.map((i) => (i.id === dragId ? { ...i, day, dev: { s: targetStackId, r: role } } : i)) }, error: '' };
}

// A Plan / Verificación piece becomes a stack of its own again.
export const detachDev = (plan, id) => ({ ...plan, items: plan.items.map((i) => (i.id === id && isDev(i) ? { ...i, dev: { s: id, r: 'build' } } : i)) });

// ---- order inside a day ----
// Moves a stack one place up (-1) or down (+1) among the stacks of the same day: its Desarrollo block swaps places with the neighbour's.
export function nudgeDevStack(plan, stackId, dir) {
  const main = plan.items.find((i) => i.id === stackId);
  if (!main) return plan;
  const mates = devStacks(plan, main.area).filter((s) => s.main.day === main.day);
  const at = mates.findIndex((s) => s.id === stackId);
  const other = mates[at + dir];
  if (at < 0 || !other) return plan;
  const items = plan.items.slice();
  const a = items.findIndex((i) => i.id === stackId);
  const b = items.findIndex((i) => i.id === other.id);
  [items[a], items[b]] = [items[b], items[a]];
  return { ...plan, items };
}

// ---- time and automatic launch (IRIS+) ----
export const setDevTime = (plan, stackId, minutes) => ({
  ...plan,
  items: plan.items.map((i) => {
    if (i.id !== stackId) return i;
    if (typeof minutes !== 'number') { const { iris, ...rest } = i; return { ...rest, at: 'any' }; } // no time = it cannot start by itself
    return { ...i, at: minutes, dur: i.dur || 60 };
  })
});

// The order IRIS leaves in the area's inbox: the feature, its comments and its Plan / Verificación pieces.
export function devBrief(plan, stackId) {
  const st = devStacks(plan).find((s) => s.id === stackId);
  if (!st) return '';
  const part = (label, it) => (it ? `${label}: ${it.text}${it.note ? `\n${it.note}` : ''}` : '');
  const code = st.main.dev && st.main.dev.code;
  // New-style codes (M0012.2): every version of the order works on the same branch family, iris/M0012-<name>.
  const branchKey = /^[A-Z]\d{4}\.\d+$/.test(code || '') ? code.split('.')[0] : code;
  const head = code ? `Ticket ${code}. Rama: iris/${branchKey}-<nombre corto>. Cita el código completo (${code}) en el commit y en el informe.` : '';
  return [head, part('Feature', st.main), part('Plan', st.plan), part('Verificación', st.check)].filter(Boolean).join('\n\n');
}

// on: the conversation of the area starts by itself at the block's time (needs a day and a time) and gets the brief as its order.
export function setDevLaunch(plan, stackId, on, now = new Date().toISOString()) {
  const main = plan.items.find((i) => i.id === stackId);
  if (!main) return plan;
  if (!on) return { ...plan, items: plan.items.map((i) => { if (i.id !== stackId) return i; const { batch, ...iris } = i.iris || {}; return { ...i, iris: { ...iris, launch: false } }; }) };
  if (typeof main.at !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(main.day || '')) return plan;
  const next = { ...plan, items: plan.items.map((i) => (i.id === stackId ? { ...i, iris: { launch: true, state: 'pending' } } : i)) };
  return addNotes(next, [{ area: main.area, dir: 'to_area', kind: 'order', from: 'boceto', item: stackId, text: devBrief(next, stackId) }], now);
}

// ---- batches: several features in ONE conversation turn (one cold cache instead of one per feature) ----
// The stacks run one after another in the order given, starting at `time` on `day`; each block follows the previous one on the calendar.
// All of them get the same iris.batch id, so the launcher opens the conversation once, with every order in the same message.
export function setDevBatch(plan, stackIds, { day, time, now = new Date().toISOString() } = {}) {
  const ids = [...new Set(stackIds)].filter((id) => plan.items.some((i) => i.id === id && isDev(i) && i.dev.r === 'build'));
  if (ids.length < 2) return { plan, error: 'Un lote necesita al menos dos features.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || typeof time !== 'number') return { plan, error: 'Un lote necesita día y hora exactos.' };
  const area = plan.items.find((i) => i.id === ids[0]).area;
  if (ids.some((id) => plan.items.find((i) => i.id === id).area !== area)) return { plan, error: 'Un lote es de una sola área (una conversación).' };
  const batch = `b_${Math.random().toString(36).slice(2, 8)}`;
  let next = plan;
  let at = time;
  ids.forEach((id) => {
    next = moveDevStack(next, id, day);
    next = { ...next, items: next.items.map((i) => (i.id === id ? { ...i, at, dur: i.dur || 60, iris: { launch: true, state: 'pending', batch } } : i)) };
    at += next.items.find((i) => i.id === id).dur;
    next = addNotes(next, [{ area, dir: 'to_area', kind: 'order', from: 'boceto', item: id, text: devBrief(next, id) }], now);
  });
  return { plan: next, error: '', batch };
}

// Dissolves a batch: each feature keeps its own time and still starts by itself, but no longer shares one conversation.
export const unbatch = (plan, batchId) => ({ ...plan, items: plan.items.map((i) => { if (!(i.iris && i.iris.batch === batchId)) return i; const { batch, ...iris } = i.iris; return { ...i, iris }; }) });

// ---- reading an area's final report ----
// Agents report with sections (RESUMEN / HECHO / VERIFICAR / DECISIONES / PENDIENTE / RAMA · COMMIT). Older or free-form reports are split into
// sentences and sorted by keywords, so every report can be read as bullet points.
const SECTION = /^\s*(RESUMEN|HECHO|VERIFICAR|DECISIONES|PENDIENTE|RAMA|COMMIT)\s*:\s*(.*)$/i;
const bullet = (l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim();
const KEY = { RESUMEN: 'summary', HECHO: 'done', VERIFICAR: 'verify', DECISIONES: 'decisions', PENDIENTE: 'pending' };
// "¿Qué texto usar? | A) Hola y nombre | B) Solo Hola | RECOMIENDO: B | ELEGIDA: B" -> { q, options: [{ k, text }], rec, chosen }
// The agent takes the recommended option and carries on; ELEGIDA says which one it implemented (the recommended one when it does not say).
export function parseDecision(str) {
  const parts = String(str).split('|').map((x) => x.trim()).filter(Boolean);
  const options = []; let rec = ''; let picked = '';
  parts.slice(1).forEach((p) => {
    const o = /^([A-Za-z0-9])[).:]\s*(.+)$/.exec(p);
    if (o) { options.push({ k: o[1].toUpperCase(), text: o[2] }); return; }
    const r = /^RECOMIEND[AO]\s*:?\s*([A-Za-z0-9])\b/i.exec(p);
    if (r) { rec = r[1].toUpperCase(); return; }
    const c = /^ELEGID[AO]\s*:?\s*([A-Za-z0-9])\b/i.exec(p);
    if (c) picked = c[1].toUpperCase();
  });
  const has = (k) => options.some((o) => o.k === k);
  const recommended = has(rec) ? rec : '';
  return { q: parts[0] || String(str), options, rec: recommended, chosen: has(picked) ? picked : recommended };
}
export function parseReport(raw = '') {
  const out = { summary: '', done: [], verify: [], decisions: [], pending: [], branch: '', commit: '', structured: false };
  const text = String(raw || '');
  const lines = text.split('\n');
  let cur = null; let hits = 0;
  lines.forEach((line) => {
    const m = SECTION.exec(line);
    if (m) {
      hits += 1;
      const k = m[1].toUpperCase();
      if (k === 'RAMA' || k === 'COMMIT') {
        const b = /RAMA\s*:\s*([^\s·|,;]+)/i.exec(line); const c = /COMMIT\s*:\s*([0-9a-f]{6,40})/i.exec(line);
        if (b) out.branch = b[1]; if (c) out.commit = c[1]; cur = null; return;
      }
      cur = KEY[k];
      if (m[2].trim()) { if (cur === 'summary') out.summary = m[2].trim(); else out[cur].push(bullet(m[2])); }
      return;
    }
    const t = bullet(line);
    if (!t || !cur) return;
    if (cur === 'summary') out.summary += (out.summary ? ' ' : '') + t; else out[cur].push(t);
  });
  out.decisionQs = [];
  if (hits >= 2) { out.structured = true; out.decisionQs = out.decisions.map(parseDecision); return out; }
  // free text: sentences, sorted by what they talk about
  const b = /rama(?: local)?\s+([\w./-]{3,})/i.exec(text); const c = /commit\s+([0-9a-f]{7,40})/i.exec(text);
  if (b) out.branch = b[1]; if (c) out.commit = c[1];
  const sentences = text.replace(/\r/g, '').split(/\n\s*\n|(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑ¿(«"\d])/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  sentences.forEach((x) => {
    if (/(^|\W)(pendiente|falta|no pude|no se pudo|no pudo|bloquead|denegad|sin hacer)/i.test(x)) out.pending.push(x);
    else if (/decisi[oó]n|decid|conflicto|elige|a elegir|queda para/i.test(x)) out.decisions.push(x);
    else if (/^(RESPUESTA A LA PREGUNTA)/i.test(x)) { /* routing noise, not content */ } else out.done.push(x);
  });
  out.summary = (out.done[0] || sentences[0] || '').slice(0, 160);
  return out;
}

// What a batch is doing, for its header: waiting, running, finished with everything done, or run finished with features left open.
export function batchStatus(sts) {
  const mains = sts.map((x) => x.main);
  const open = mains.filter((m) => !m.done);
  if (!open.length) return { key: 'done', label: 'terminado' };
  const lead = mains[0].iris || {};
  if (lead.state === 'pending') return { key: 'pending', label: 'pendiente' };
  if (lead.state === 'missed') return { key: 'missed', label: 'perdido' };
  if (open.every((m) => m.iris && m.iris.ended)) return { key: 'ended', label: `la ejecución terminó · ${open.length} ${open.length === 1 ? 'quedó abierta' : 'quedaron abiertas'}` };
  return { key: 'running', label: 'en marcha' };
}

// Adds features to a batch that has NOT started yet. They run after the ones already in it. Returns { plan, error }.
export function addToBatch(plan, batchId, stackIds, now = new Date().toISOString()) {
  const members = plan.items.filter((i) => i.iris && i.iris.batch === batchId);
  if (!members.length) return { plan, error: 'Ese lote ya no existe.' };
  if (members.some((m) => m.iris.state !== 'pending')) return { plan, error: 'Ese lote ya empezó: no se le pueden añadir features. Déjala para el siguiente.' };
  const ids = [...new Set(stackIds)].filter((id) => !members.some((m) => m.id === id));
  const add = ids.map((id) => plan.items.find((i) => i.id === id)).filter((i) => i && isDev(i) && i.dev.r === 'build' && !i.done && !(i.iris && i.iris.state === 'launched'));
  if (!add.length) return { plan, error: 'Marca primero las features que quieres añadir (que no estén hechas ni en otro lote en marcha).' };
  if (add.some((i) => i.area !== members[0].area)) return { plan, error: 'Un lote es de una sola área.' };
  if (members.length + add.length > 5) return { plan, error: 'Un lote admite hasta 5 features.' };
  const day = members[0].day;
  const last = members.slice().sort((a, b) => (a.at || 0) - (b.at || 0)).pop();
  let at = (last.at || 0) + (last.dur || 60);
  let next = plan;
  add.forEach((it) => {
    next = moveDevStack(next, it.id, day);
    next = { ...next, items: next.items.map((i) => (i.id === it.id ? { ...i, at, dur: i.dur || 60, iris: { launch: true, state: 'pending', batch: batchId } } : i)) };
    at += it.dur || 60;
    next = addNotes(next, [{ area: it.area, dir: 'to_area', kind: 'order', from: 'boceto', item: it.id, text: devBrief(next, it.id) }], now);
  });
  return { plan: next, error: '' };
}

// ---- lifecycle: pendiente -> agendado -> en marcha -> completado -> validado -> deployado en main ----
const deployItems = (plan, stackId) => plan.items.filter((i) => i.deploy && i.deploy.stack === stackId && !i.deploy.failed);
function baseStatus(plan, st) {
  const m = st.main; const iris = m.iris || {};
  const dep = deployItems(plan, st.id);
  if (m.dev.deployed) return { key: 'deployed', label: 'deployado en main' };
  const open = dep.find((i) => !i.done);
  if (open) return open.iris && open.iris.ended ? { key: 'deployfail', label: 'el deploy no terminó', action: 'retry' } : { key: 'deploying', label: 'subiendo a main…' };
  if (m.done && m.dev.v) return needsDeploy(m) ? { key: 'validated', label: 'validado · falta subir a main', action: 'deploy' } : { key: 'validated', label: 'validado' };
  if (m.done) return { key: 'done', label: 'completado · por validar', action: 'validate' };
  if (iris.launch && iris.state === 'missed' && !m.done) return { key: 'missed', label: 'se perdió', action: 'schedule' };
  if (iris.launch && iris.state === 'launched') return { key: 'running', label: iris.ended ? 'ejecución terminada · abierto' : 'en marcha' };
  if (iris.launch && iris.state === 'pending' && /^\d{4}-/.test(m.day || '') && typeof m.at === 'number') return { key: 'scheduled', label: 'agendado', action: 'now' };
  return { key: 'pending', label: 'pendiente', action: 'schedule' };
}

// Colour of each state: gray = pending, black = booked / running, orange = waiting for the user, red = error, green = closed (in main).
const TONES = { pending: 'gray', scheduled: 'black', running: 'black', deploying: 'black', done: 'orange', validated: 'green', deployed: 'green', missed: 'red', deployfail: 'red' };
const LABELS = { pending: 'Pendiente', scheduled: 'Agendado', running: 'En marcha', deploying: 'Subiendo a main', done: 'Esperando revisión', validated: 'Cerrado', deployed: 'En main', missed: 'Se perdió', deployfail: 'Falló la subida' };
export function ticketStatus(plan, st) {
  const r = baseStatus(plan, st);
  let tone = TONES[r.key]; let label = LABELS[r.key];
  if (r.key === 'running' && st.main.iris && st.main.iris.ended) { tone = 'orange'; label = 'Esperando · abierto'; }
  if (r.key === 'validated' && r.action === 'deploy') { tone = 'orange'; label = 'Falta subir a main'; }
  // waiting in the queue (its conversation was busy): say so instead of "running"
  if (r.key === 'deploying') { const open = deployItems(plan, st.id).find((i) => !i.done); if (open && open.iris && open.iris.state === 'pending') label = 'En cola para subir a main'; }
  if (r.key === 'scheduled' && st.main.iris && st.main.iris.notified) label = 'En cola';
  return { ...r, tone, label };
}

// "Lanzar ahora": today, this minute; the launcher picks it up on its next pass.
export function launchNow(plan, stackId, now = new Date()) {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const moved = moveDevStack(plan, stackId, day);
  return setDevLaunch(setDevTime(moved, stackId, now.getHours() * 60 + now.getMinutes()), stackId, true, now.toISOString());
}

export const setNoDeploy = (plan, stackId, on = true) => ({ ...plan, items: plan.items.map((i) => (i.id === stackId && isDev(i) ? { ...i, dev: { ...i.dev, nodeploy: !!on } } : i)) });

// The order for the area's conversation: merge the feature branch into main, push, check the deploy. Only runs because the user clicked.
export function requestDeploy(plan, stackId, now = new Date()) {
  const main = plan.items.find((i) => i.id === stackId);
  if (!main || !isDev(main) || !main.done || !main.dev.v) return { plan, error: 'Solo se sube a main lo que está hecho y validado.' };
  if (main.dev.deployed) return { plan, error: 'Ya está en main.' };
  if (deployItems(plan, stackId).some((i) => !i.done && !(i.iris && i.iris.ended))) return { plan, error: 'Ya se está subiendo a main.' };
  const label = main.dev.code || main.text;
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const id = uid();
  const item = { id, area: main.area, text: `Subir ${label} a main`, done: false, day, at: now.getHours() * 60 + now.getMinutes(), dur: 30, src: 'desarrollo', deploy: { stack: stackId }, iris: { launch: true, state: 'pending', deploy: true } };
  const retired = plan.items.map((i) => (i.deploy && i.deploy.stack === stackId && !i.done ? { ...i, done: true, deploy: { ...i.deploy, failed: true } } : i));
  const brief = [
    `SUBIR A MAIN: ${label} · ${main.text}`,
    main.dev.code ? (/^[A-Z]\d{4}\.\d+$/.test(main.dev.code)
      ? `La rama de este ticket empieza por iris/${main.dev.code.split('.')[0]}. Búscala con git branch --list "iris/${main.dev.code.split('.')[0]}*" (si hay varias versiones, la del número más alto).`
      : `La rama de este ticket empieza por iris/${main.dev.code}-. Búscala con git branch --list "iris/${main.dev.code}*".`) : 'Busca la rama iris/… de este ticket (git branch --list "iris/*").',
    'Pasos: 1) git status limpio salvo los cambios ajenos del usuario (no los toques ni los incluyas). 2) git checkout main y git pull. 3) git merge --no-ff de la rama del ticket. 4) Corre las pruebas / build que tenga el proyecto; si fallan o hay conflictos, PARA y cuéntalo en PENDIENTE sin forzar nada. 5) git push origin main. 6) Comprueba que el despliegue de producción salió bien (vercel o el estado del commit) y da su URL.',
    'Si el chequeo de seguridad previo al push del repo lo bloquea, el comando permitido para esta subida es exactamente `SKIP_SEGURIDAD=1 git push origin main`; úsalo solo después de comprobar que lo que subes no toca nada sensible, y cuéntalo en DECISIONES.',
    'Nunca uses --force ni borres ramas. Informa con report_progress (done=true solo si main quedó subido y el despliegue salió bien) con el formato RESUMEN / HECHO / VERIFICAR / DECISIONES / PENDIENTE / RAMA · COMMIT.'
  ].join('\n');
  const next = addNotes({ ...plan, items: [...retired, item] }, [{ area: main.area, dir: 'to_area', kind: 'order', from: 'boceto', item: id, text: brief }], now.toISOString());
  return { plan: next, id, error: '' };
}

// When a deploy block is done, its feature is "deployado en main". Same plan object when nothing changes.
export function applyDeploys(plan, now = new Date().toISOString()) {
  const ready = plan.items.filter((i) => i.deploy && i.done && !i.deploy.failed && !i.deploy.applied);
  if (!ready.length) return plan;
  const stacks = new Set(ready.map((i) => i.deploy.stack));
  return { ...plan, items: plan.items.map((i) => {
    if (stacks.has(i.id) && isDev(i)) return { ...i, dev: { ...i.dev, deployed: now } };
    if (ready.includes(i)) return { ...i, deploy: { ...i.deploy, applied: true } };
    return i;
  }) };
}

// What each view of the Desarrollo tab shows:
//  'work'   (default) everything not validated yet, plus what is being pushed to main; validated work is hidden
//  'deploy' validated work whose branch still has to reach main (and pushes in progress)
//  'all'    everything, validated and deployed included
export function stackVisible(plan, st, mode = 'work') {
  if (mode === 'all') return true;
  const key = ticketStatus(plan, st).key;
  const pushing = key === 'deploying' || key === 'deployfail';
  if (mode === 'deploy') return pushing || (key === 'validated' && needsDeploy(st.main));
  const pieces = [st.plan, st.check].every((p) => !p || isValidated(p) || !p.done);
  return pushing || !(isValidated(st.main) && pieces);
}

// One click: validate the feature and ask for it to be pushed to main (only when IRIS built a branch for it).
export function validateAndDeploy(plan, stackId, now = new Date()) {
  const validated = setDevValid(plan, stackId, true);
  const main = validated.items.find((i) => i.id === stackId);
  if (!needsDeploy(main)) return { plan: validated, error: '' };
  return requestDeploy(validated, stackId, now);
}

// ---- dates of a ticket (for the list and the side panel) ----
const notesOfItem = (plan, id) => ((plan.iris && plan.iris.notes) || []).filter((n) => n.item === id);
// When it arrived: stamped on creation; for older tickets, the time of its first order note (or nothing).
export const arrivedAt = (plan, st) => st.main.dev.created || notesOfItem(plan, st.id).map((n) => n.t).filter(Boolean).sort()[0] || '';
// When the area finished it: stamped when it was ticked; else its last report from the area, else the end of the run.
export function finishedAt(plan, st) {
  const m = st.main;
  if (!m.done) return '';
  const rep = notesOfItem(plan, st.id).filter((n) => n.dir === 'to_hub' && n.from !== 'launcher' && n.kind === 'report').map((n) => n.t).filter(Boolean).sort().pop();
  return m.dev.doneAt || rep || (m.iris && m.iris.ended) || '';
}
// Local "YYYY-MM-DDTHH:MM" of the block's day and time ('' when it has no exact day, date only when it has no time).
export function scheduledISO(m) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.day || '')) return '';
  if (typeof m.at !== 'number') return m.day;
  return `${m.day}T${String(Math.floor(m.at / 60)).padStart(2, '0')}:${String(m.at % 60).padStart(2, '0')}`;
}
// Steps of the ticket's life with their dates: { key, label, at, done, planned }. The first step not done is the one it is in now.
export function ticketTimeline(plan, st) {
  const m = st.main; const iris = m.iris || {};
  const sched = scheduledISO(m);
  const launchedAt = iris.state && iris.state !== 'pending' && iris.state !== 'missed' ? iris.at || '' : '';
  const fin = finishedAt(plan, st);
  const validated = !!(m.done && m.dev.v);
  return [
    { key: 'arrived', label: 'Llegó', at: arrivedAt(plan, st), done: true },
    { key: 'scheduled', label: 'Agendado para', at: sched, done: !!sched && !!iris.launch, planned: !!sched && !launchedAt },
    { key: 'launched', label: 'Lanzado', at: launchedAt, done: !!launchedAt },
    { key: 'finished', label: 'Terminó', at: fin, done: !!m.done },
    { key: 'validated', label: 'Validado', at: m.dev.vAt || '', done: validated },
    { key: 'main', label: 'En main', at: m.dev.deployed || '', done: !!m.dev.deployed }
  ];
}

// ---- how a date reads: today = just the time, tomorrow = "Mañana", this week = weekday + day ("mié. 24") ----
const WD = ['dom.', 'lun.', 'mar.', 'mié.', 'jue.', 'vie.', 'sáb.'];
const MO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export function fmtWhen(iso, now = new Date()) {
  if (!iso) return '';
  const hasTime = String(iso).includes('T');
  const d = hasTime ? new Date(iso) : new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const diff = Math.round((dayStart(d) - dayStart(now)) / 864e5);
  let day;
  if (diff === 0) day = '';
  else if (diff === 1) day = 'Mañana';
  else if (diff === -1) day = 'Ayer';
  else if (Math.abs(diff) <= 6) day = `${WD[d.getDay()]} ${d.getDate()}`;
  else day = `${d.getDate()} ${MO[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
  if (!hasTime) return day || 'Hoy';
  return day ? `${day} · ${time}` : time;
}

// Quick answers to "¿cuándo?": now, tonight, tomorrow morning, tomorrow night. { key, label, day, at } (at = minutes, or 'now')
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function whenOptions(now = new Date()) {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = isoDay(now);
  const tomorrow = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const out = [{ key: 'now', label: 'Ahora', day: today, at: 'now' }];
  if (nowMin < 21 * 60 + 30) out.push({ key: 'tonight', label: 'Esta noche · 22:00', day: today, at: 22 * 60 });
  out.push({ key: 'tm-am', label: 'Mañana · 09:00', day: tomorrow, at: 9 * 60 });
  out.push({ key: 'tm-pm', label: 'Mañana · 22:00', day: tomorrow, at: 22 * 60 });
  return out;
}

// Puts the ticket on the launcher's calendar: day, time and the automatic start. at = minutes, or 'now'.
export function scheduleStack(plan, stackId, { day, at }, now = new Date()) {
  if (at === 'now') return launchNow(plan, stackId, now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || typeof at !== 'number') return plan;
  return setDevLaunch(setDevTime(moveDevStack(plan, stackId, day), stackId, at), stackId, true, now.toISOString());
}

// ---- the user pushed it to main by hand ----
// The ticket closes as validated and in main, and any launch still waiting (a block that would open the conversation again) is cancelled.
export function markDeployed(plan, stackId, now = new Date().toISOString()) {
  const main = plan.items.find((i) => i.id === stackId);
  if (!main || !isDev(main) || main.dev.r !== 'build') return { plan, error: 'No es un paso de proyecto.' };
  if (main.dev.deployed) return { plan, error: 'Ya está marcado como subido a main.' };
  const items = plan.items.map((i) => {
    if (i.id === stackId) {
      const iris = i.iris && i.iris.launch && i.iris.state === 'pending' ? { ...i.iris, launch: false, state: 'skipped' } : i.iris;
      return { ...i, done: true, ...(iris ? { iris } : {}), dev: { ...i.dev, v: true, vAt: i.dev.vAt || now, doneAt: i.dev.doneAt || now, deployed: now, deployedBy: 'user' } };
    }
    // a pending deploy block of this ticket has nothing left to do
    if (i.deploy && i.deploy.stack === stackId && !i.done) return { ...i, done: true, deploy: { ...i.deploy, failed: true }, iris: { ...(i.iris || {}), launch: false, state: 'skipped' } };
    return i;
  });
  return { plan: { ...plan, items }, error: '' };
}

// ---- corrections: the ticket goes back to work as its next version (v2, v3…), with the user's comment ----
export function requestCorrection(plan, stackId, { text, day, at }, now = new Date()) {
  const main = plan.items.find((i) => i.id === stackId);
  const comment = String(text || '').trim();
  if (!main || !isDev(main) || main.dev.r !== 'build') return { plan, error: 'No es un paso de proyecto.' };
  if (!comment) return { plan, error: 'Escribe qué hay que corregir.' };
  if (at !== 'now' && (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || typeof at !== 'number')) return { plan, error: 'Elige cuándo.' };
  // New-style code (M0012.1): the correction is the next version of the same order, so the code changes its suffix (M0012.2) and the old code keeps working as a reference.
  const np = /^([A-Z])(\d{4})\.(\d+)$/.exec(main.dev.code || '');
  let rev = (main.dev.rev || 1) + 1;
  let newCode = main.dev.code || '';
  if (np) {
    const maxV = plan.items.reduce((m, i) => [i.dev && i.dev.code, ...((i.dev && i.dev.codeHistory) || [])].reduce((mm, c) => { const x = /^([A-Z])(\d{4})\.(\d+)$/.exec(c || ''); return x && x[1] === np[1] && x[2] === np[2] ? Math.max(mm, Number(x[3])) : mm; }, m), 0);
    rev = maxV + 1; newCode = `${np[1]}${np[2]}.${rev}`;
  }
  const code = np ? newCode : (main.dev.code || main.text);
  const prev = parseReport(reportOf(plan, stackId));
  const { v, vAt, doneAt, deployed, ...dev } = main.dev;
  const reopened = { ...plan, items: plan.items.map((i) => (i.id === stackId ? { ...i, done: false, dev: { ...dev, ...(np ? { code: newCode, codeHistory: [...(main.dev.codeHistory || [main.dev.code]), newCode] } : {}), rev, revisions: [...(main.dev.revisions || []), { n: rev, at: now.toISOString(), text: comment }] }, iris: { launch: true, state: 'pending' } } : i)) };
  const brief = [
    `CORRECCIÓN v${rev} de ${code}: ${main.text}`,
    `Lo que Franco pide corregir:\n${comment}`,
    main.note && main.note.trim() ? `Encargo original:\n${main.note.trim()}` : '',
    prev.summary ? `Resumen de tu informe anterior: ${prev.summary}` : '',
    prev.branch ? `Trabaja sobre la MISMA rama (${prev.branch}) con commits nuevos encima; no abras otra rama.` : 'Trabaja sobre la misma rama del ticket con commits nuevos encima; no abras otra rama.',
    'Informa con el formato RESUMEN / HECHO / VERIFICAR / DECISIONES / PENDIENTE / RAMA · COMMIT.'
  ].filter(Boolean).join('\n\n');
  const scheduled = scheduleStack(reopened, stackId, { day, at }, now);
  return { plan: addNotes(scheduled, [{ area: main.area, dir: 'to_area', kind: 'order', from: 'boceto', item: stackId, text: brief }], now.toISOString()), error: '', rev };
}

// The user's review of the decisions the agent took. answers: [{ opt: 'A' | 'otra' | '', text }] (one per question).
// Only what changes is sent; everything else stays as the agent implemented it.
export function decisionChanges(qs, answers) {
  return qs.map((d, i) => ({ d, i, a: answers[i] || {} })).filter(({ d, a }) => (a.opt === 'otra' ? !!(a.text || '').trim() : !!a.opt && a.opt !== d.chosen));
}
export function decisionsBrief(qs, answers, note = '') {
  const lines = decisionChanges(qs, answers).map(({ d, i, a }) => {
    const opt = d.options.find((o) => o.k === a.opt);
    const before = d.options.find((o) => o.k === d.chosen);
    const reply = a.opt === 'otra' ? (a.text || '').trim() : `${opt.k}) ${opt.text}`;
    return `${i + 1}. ${d.q}\n   ${before ? `Elegiste ${before.k}) ${before.text}. ` : ''}Cámbialo a: ${reply}`;
  });
  const head = lines.length ? 'CAMBIOS A TUS DECISIONES (solo estos; todo lo demás queda como lo dejaste):' : 'SIN CAMBIOS EN TUS DECISIONES.';
  return `${head}${lines.length ? `\n${lines.join('\n')}` : ''}${note.trim() ? `\n\nComentario: ${note.trim()}` : ''}`;
}

// ---- news and attention: what is unread (bold) and what needs an answer (notification) ----
// When something new happened that the user should look at: the area's report, the end of its run, finishing, validating, a lost block.
export function newsAt(plan, st) {
  const m = st.main; const iris = m.iris || {};
  const reports = ((plan.iris && plan.iris.notes) || []).filter((n) => n.item === st.id && n.dir === 'to_hub' && n.from !== 'launcher' && n.kind === 'report').map((n) => n.t);
  const lost = iris.launch && iris.state === 'missed' ? iris.at : '';
  return [...reports, m.dev.doneAt, iris.ended, lost, m.dev.vAt, m.dev.deployed].filter(Boolean).sort().pop() || '';
}
// A ticket needs the user when it waits for something from them (orange) or failed (red).
export const needsMe = (plan, st) => { const t = ticketStatus(plan, st).tone; return t === 'orange' || t === 'red'; };
// Unread = news the user has not opened yet (and recent: older news does not flood the list).
export function isUnread(plan, st, now = Date.now(), maxAgeMs = 72 * 36e5) {
  const n = Date.parse(newsAt(plan, st));
  if (!n || now - n > maxAgeMs) return false;
  return n > (Date.parse(st.main.dev.seen || '') || 0);
}
export const markSeen = (plan, id, now = new Date().toISOString()) => ({ ...plan, items: plan.items.map((i) => (i.id === id && isDev(i) ? { ...i, dev: { ...i.dev, seen: now } } : i)) });

const WHY = { done: 'espera tu revisión', running: 'terminó y necesita algo de ti', validated: 'falta subirlo a main', missed: 'no llegó a abrirse', deployfail: 'falló la subida a main' };
// Notifications to send now: tickets that need an answer, with news not yet alerted. Old news and what the user already read are marked silently.
export function alertsDue(plan, now = Date.now(), { freshMs = 3 * 36e5 } = {}) {
  const notify = []; const silent = [];
  devStacks(plan).forEach((st) => {
    if (!needsMe(plan, st)) return;
    const news = newsAt(plan, st);
    const t = Date.parse(news);
    if (!t || t <= (Date.parse(st.main.dev.alertedAt || '') || 0)) return;
    const seen = t <= (Date.parse(st.main.dev.seen || '') || 0);
    if (seen || now - t > freshMs) { silent.push({ id: st.id, news }); return; }
    const ts = ticketStatus(plan, st);
    notify.push({ id: st.id, news, area: st.main.area, code: st.main.dev.code || '', text: st.main.text, why: WHY[ts.key] || ts.label });
  });
  return { notify, silent };
}
export const markAlerted = (plan, list) => {
  const by = new Map(list.map((x) => [x.id, x.news]));
  return by.size ? { ...plan, items: plan.items.map((i) => (by.has(i.id) && isDev(i) ? { ...i, dev: { ...i.dev, alertedAt: by.get(i.id) } } : i)) } : plan;
};

// The order in which the launcher will open what is due: pushes to main first, then the earliest request. Same rule as the launcher.
// Returns { running: [item ids being worked on now], queue: [item ids in the order they will start] } (items can be tickets or deploy blocks).
export function queueOrder(plan, now = new Date()) {
  const names = {};
  plan.areas.forEach((a) => { names[a.name] = 'x'; });
  const { due } = findDue(plan, now, names);
  const key = (i) => `${i.day}${String(typeof i.at === 'number' ? i.at : 0).padStart(5, '0')}`;
  const queue = due.map((d) => d.item).sort((a, b) => (a.deploy ? 0 : 1) - (b.deploy ? 0 : 1) || key(a).localeCompare(key(b))).map((i) => i.id);
  const running = plan.items.filter((i) => i.iris && i.iris.launch && i.iris.state === 'launched' && !i.done && !i.iris.ended && !(i.dev && i.dev.r === 'build' && i.dev.deployed)).map((i) => i.id);
  return { running, queue };
}

// "Solo cerrar": the ticket is closed as it is, nothing is pushed. Validates it, marks it as needing no deploy and drops any push to main
// that was queued, running or failed (a queued one will never be launched).
export function closeWithoutDeploy(plan, stackId, now = new Date().toISOString()) {
  const main = plan.items.find((i) => i.id === stackId);
  if (!main || !isDev(main) || main.dev.r !== 'build') return plan;
  return { ...plan, items: plan.items.map((i) => {
    if (i.id === stackId) {
      const { doneAt, vAt } = i.dev;
      return { ...i, done: true, dev: { ...i.dev, v: true, vAt: vAt || now, doneAt: doneAt || now, nodeploy: true } };
    }
    // the cancelled push is ticked off (as failed, so it never counts as deployed): it must not stay as a task of the day
    if (i.deploy && i.deploy.stack === stackId && !i.done) return { ...i, done: true, deploy: { ...i.deploy, failed: true }, iris: { ...(i.iris || {}), launch: false, state: 'skipped' } };
    return i;
  }) };
}
