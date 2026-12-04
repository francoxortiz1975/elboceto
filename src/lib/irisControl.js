// The control panel of IRIS: every block that has (or had) an order to open on its own, and what can be done with each.
import { isAutoStart, stateOf } from './irisLaunch';
import { isDev, launchNow } from './devStacks';
import { addNotes, notesOf, whenText } from './iris';
import { isoOf, addDays } from './areaPlan';
import { rollover } from './scheduler/rollover';
import { undoResolve, resolveItem } from './scheduler/overdue';
import { getScheduler } from './scheduler/config';

export const KINDS = ['queued', 'paused', 'open', 'ok', 'manual', 'missed'];
export function kindOf(it) {
  const s = stateOf(it);
  if (it.iris.paused && !it.done) return 'paused';
  if (isAutoStart(it) && s === 'pending' && !it.done) return 'queued';
  if (s === 'missed' && !it.done) return 'missed';
  if (it.iris.at && s !== 'pending') return it.done ? 'ok' : 'open';
  return it.done ? 'manual' : 'missed';
}

// Blocks whose automatic start was switched off by hand and never ran are only listed while paused here.
const listed = (it) => !!it.iris && (isAutoStart(it) || it.iris.paused || it.iris.at || it.iris.state);
const slot = (it) => `${it.day}${String(typeof it.at === 'number' ? it.at : 0).padStart(5, '0')}`;

export function runs(plan) {
  const rank = { queued: 0, paused: 1, open: 2, missed: 3, ok: 4, manual: 4 };
  return plan.items.filter(listed).map((item) => ({ item, kind: kindOf(item) }))
    .sort((a, b) => rank[a.kind] - rank[b.kind] || (a.kind === 'queued' ? slot(a.item).localeCompare(slot(b.item)) : slot(b.item).localeCompare(slot(a.item))));
}
export const nextRun = (plan) => runs(plan).find((r) => r.kind === 'queued') || null;
export const runMinutes = (it) => (it.iris && it.iris.at && it.iris.ended ? Math.max(1, Math.round((Date.parse(it.iris.ended) - Date.parse(it.iris.at)) / 60000)) : null);

// Everything recorded about one run, oldest first: notes linked to the block, plus the opening and the end.
export function timeline(plan, it) {
  const ev = notesOf(plan).filter((n) => n.item === it.id).map((n) => ({ t: n.t, who: n.from, text: n.text }));
  if (it.iris && it.iris.at && stateOf(it) !== 'pending') ev.push({ t: it.iris.at, who: 'iris', text: 'Se abrió la conversación.' });
  if (it.iris && it.iris.ended) ev.push({ t: it.iris.ended, who: 'iris', text: `La conversación terminó (${runMinutes(it)} min).` });
  return ev.sort((a, b) => a.t.localeCompare(b.t));
}

// Runs opened per day over the last n days, split by whether the block ended up done.
export function perDay(plan, today, n = 14) {
  const days = Array.from({ length: n }, (_, k) => addDays(today, k - n + 1));
  return days.map((day) => {
    const x = plan.items.filter((i) => i.iris && i.iris.at && stateOf(i) !== 'pending' && isoOf(new Date(i.iris.at)) === day);
    return { day, ok: x.filter((i) => i.done).length, open: x.filter((i) => !i.done).length };
  });
}

const patch = (plan, id, fn) => ({ ...plan, items: plan.items.map((i) => (i.id === id ? fn(i) : i)) });
const note = (plan, it, text, now) => addNotes(plan, [{ area: it.area, dir: 'to_hub', kind: 'change', from: 'user', item: it.id, text, read: true }], now.toISOString());
const find = (plan, id) => plan.items.find((i) => i.id === id);

export function runNow(plan, id, now = new Date()) {
  const it = find(plan, id);
  if (!it || it.deploy) return plan;
  const day = isoOf(now); const at = now.getHours() * 60 + now.getMinutes();
  let next = patch(plan, id, (i) => ({ ...i, done: false }));
  next = isDev(it) && it.dev.s === it.id ? launchNow(next, id, now) : patch(next, id, (i) => ({ ...i, day, at, iris: { launch: true, state: 'pending' } }));
  return note(next, it, `“${it.text}” se puso a correr ahora.`, now);
}
export function pause(plan, id, now = new Date()) {
  const it = find(plan, id);
  if (!it) return plan;
  return note(patch(plan, id, (i) => { const { batch: _b, ...iris } = i.iris || {}; return { ...i, iris: { ...iris, launch: false, paused: true } }; }), it, `“${it.text}” quedó en pausa: no se abre sola.`, now);
}
export function resume(plan, id, now = new Date()) {
  const it = find(plan, id);
  if (!it) return plan;
  return note(patch(plan, id, (i) => { const { paused: _p, ...iris } = i.iris || {}; return { ...i, iris: { ...iris, launch: true, state: 'pending' } }; }), it, `“${it.text}” vuelve a la cola.`, now);
}
export function reschedule(plan, id, day, at, now = new Date()) {
  const it = find(plan, id);
  if (!it || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(at)) return plan;
  const next = patch(plan, id, (i) => ({ ...i, day, at, iris: i.iris.paused ? i.iris : { launch: true, state: 'pending' } }));
  return note(next, it, `“${it.text}” pasó de ${whenText(it.day, it.at)} a ${whenText(day, at)}.`, now);
}
export function markDone(plan, id, now = new Date()) {
  const it = find(plan, id);
  if (!it) return plan;
  return note(patch(plan, id, (i) => ({ ...i, done: true })), it, `“${it.text}” se marcó como hecha.`, now);
}

// ---- the nightly reschedule ----
export const lastNight = (plan) => getScheduler(plan).lastRollover || null;

const setLast = (plan, last) => ({ ...plan, scheduler: { ...getScheduler(plan), lastRollover: last } });

export function undoMove(plan, id, now = new Date()) {
  const last = lastNight(plan);
  const undo = last && (last.undos || []).find((u) => u.id === id);
  const move = last && (last.moves || []).find((m) => m.id === id);
  if (!undo || !move) return plan;
  const next = undoResolve(plan, undo, now.toISOString());
  const kept = setLast(next, { ...last, t: now.toISOString(), moves: last.moves.filter((m) => m.id !== id), undos: last.undos.filter((u) => u.id !== id) });
  return addNotes(kept, [{ area: move.area, kind: 'change', from: 'user', item: id, text: `“${move.title}” volvió a ${whenText(move.from.day, move.from.at)}: deshecho a mano.` }], now.toISOString());
}

// Runs the reschedule again right now. What the earlier run of the same day moved stays listed, so it can still be undone.
export function replanNow(plan, now = new Date()) {
  const today = isoOf(now);
  const before = lastNight(plan);
  const out = rollover(plan, today, { force: true, by: 'user', now: now.toISOString() });
  if (!out.ran) return { plan, moved: 0 };
  const last = lastNight(out.plan);
  const moved = last.moves.length;
  if (!before || before.day !== today) return { plan: out.plan, moved };
  const again = new Set(last.moves.map((m) => m.id));
  const keep = (list) => (list || []).filter((x) => !again.has(x.id));
  return { plan: setLast(out.plan, { ...last, moves: [...keep(before.moves), ...last.moves], undos: [...keep(before.undos), ...last.undos] }), moved };
}

// What the last reschedule could not move and is still waiting.
export function stillLeft(plan, today) {
  const last = lastNight(plan);
  return ((last && last.left) || []).filter((l) => { const i = find(plan, l.id); return i && !i.done && i.day < today; });
}
export function leftTomorrow(plan, id, now = new Date()) {
  const it = find(plan, id);
  if (!it) return plan;
  const today = isoOf(now);
  return resolveItem(plan, id, { action: 'move', via: 'accept', target: { day: addDays(today, 1), at: it.at, dur: it.dur }, today, by: 'user', now: now.toISOString() }).plan;
}
export function leftDone(plan, id, now = new Date()) {
  return resolveItem(plan, id, { action: 'done', today: isoOf(now), by: 'user', now: now.toISOString() }).plan;
}

export const nextMidnight = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
