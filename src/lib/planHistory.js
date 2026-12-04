// Undo / redo for the plan (tasks, areas, school, finances…). It does not restore old snapshots: it reverts only what that edit changed,
// on top of whatever the plan is now, so changes that arrived meanwhile (sync, IRIS) are never lost. Pure apart from the history object itself.
import { mergePlans } from './areaPlanMerge';

export const createHistory = () => ({ past: [], future: [] });
const LIMIT = 60;
const JOIN_MS = 1200;

// Which things an edit touched: used to join the keystrokes (or drag steps) of one edit into a single undo step.
export function touched(before, after) {
  const keys = [];
  const a = new Map((before.items || []).map((i) => [i.id, i]));
  const b = new Map((after.items || []).map((i) => [i.id, i]));
  new Set([...a.keys(), ...b.keys()]).forEach((id) => { if (a.get(id) !== b.get(id)) keys.push(`${id}:${!a.has(id) ? 'new' : !b.has(id) ? 'gone' : 'edit'}`); });
  Object.keys({ ...before, ...after }).forEach((k) => { if (k !== 'items' && before[k] !== after[k]) keys.push(`@${k}`); });
  return keys.sort().join('|');
}

export function record(history, before, after, now = Date.now()) {
  if (before === after) return history;
  const last = history.past[history.past.length - 1];
  const key = touched(before, after);
  if (!key) return history;
  if (last && last.before === before) { last.after = after; last.key = key; return history; } // the same edit computed twice
  const editsOnly = !/:(new|gone)/.test(key);
  if (last && editsOnly && last.key === key && now - last.t < JOIN_MS) { last.after = after; last.t = now; }
  else history.past.push({ before, after, key, t: now });
  if (history.past.length > LIMIT) history.past.shift();
  history.future = [];
  return history;
}

// Takes the step out of the history; apply it with revert / reapply on the current plan.
export function takeUndo(history, now = Date.now()) { const e = history.past.pop(); if (e) history.future.push({ ...e, undoneAt: now }); return e || null; }
export function takeRedo(history) { const e = history.future.pop(); if (e) history.past.push({ before: e.before, after: e.after, key: e.key, t: Date.now() }); return e || null; }
export const revert = (current, e) => mergePlans(e.after, e.before, current);
export const reapply = (current, e) => mergePlans(e.before, e.after, current);
