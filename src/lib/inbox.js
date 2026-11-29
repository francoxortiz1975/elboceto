// Inbox: things captured in one line, with no day, hour or area yet. Lives in the plan (plan.inbox) so it syncs with the account.
// Pure helpers: no file or network access.
import { uid, addDays } from './areaPlan';

export const inboxOf = (plan) => (Array.isArray(plan && plan.inbox) ? plan.inbox : []);

// Newest first: what you just wrote is what you want to see.
export const inboxSorted = (plan) => inboxOf(plan).slice().sort((a, b) => (b.at || 0) - (a.at || 0));

export function addInbox(plan, text, now = Date.now()) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return plan;
  return { ...plan, inbox: [...inboxOf(plan), { id: uid(), text: clean, at: now }] };
}

export function editInbox(plan, id, text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return plan; // an empty edit never deletes: deleting is its own button
  return { ...plan, inbox: inboxOf(plan).map((n) => (n.id === id ? { ...n, text: clean } : n)) };
}

export const removeInbox = (plan, id) => ({ ...plan, inbox: inboxOf(plan).filter((n) => n.id !== id) });

// "ahora", "hace 5 min", "hace 3 h", "ayer", "hace 4 d"
export function ago(at, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - at) / 60000));
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} d`;
}

// ── Classify: an inbox note becomes a normal block of an area ────────────────
export const WHENS = [
  { key: 'urgent', label: 'Urgente', long: 'Urgente: hoy, arriba de todo' },
  { key: 'today', label: 'Hoy', long: 'Hoy' },
  { key: 'tomorrow', label: 'Mañana', long: 'Mañana' },
  { key: 'week', label: 'Esta semana', long: 'Esta semana' }
];

// "This week": the least loaded day among the days after tomorrow (today+2 .. today+6); ties go to the earliest.
export function weekDay(plan, todayIso) {
  let best = null;
  for (let n = 2; n <= 6; n += 1) {
    const day = addDays(todayIso, n);
    const load = (plan.items || []).filter((i) => i.day === day && !i.done).length;
    if (!best || load < best.load) best = { day, load };
  }
  return best.day;
}

export const dayFor = (plan, when, todayIso) => (when === 'tomorrow' ? addDays(todayIso, 1) : when === 'week' ? weekDay(plan, todayIso) : todayIso);

// Moves the note out of the inbox into plan.items as an untimed block of `areaId` on `day`. Returns { plan, itemId }, or the same plan when the note or the area is gone.
export function placeInbox(plan, noteId, areaId, day, { urgent = false, newId = uid(), at = 'any', dur } = {}) {
  const note = inboxOf(plan).find((n) => n.id === noteId);
  if (!note || !(plan.areas || []).some((a) => a.id === areaId)) return { plan, itemId: null };
  const item = { id: newId, area: areaId, text: note.text, done: false, day, at, ...(typeof at === 'number' && dur ? { dur } : {}), ...(urgent ? { urgent: true } : {}) };
  return { plan: { ...removeInbox(plan, noteId), hidden: (plan.hidden || []).filter((h) => h !== areaId), items: [...plan.items, item] }, itemId: newId };
}

// Classify with one of the four buttons.
export const classifyInbox = (plan, noteId, when, areaId, todayIso, newId = uid()) => placeInbox(plan, noteId, areaId, dayFor(plan, when, todayIso), { urgent: when === 'urgent', newId });

// Undo: the block goes away and the note comes back with its original id and time.
export function unclassifyInbox(plan, note, itemId) {
  if (inboxOf(plan).some((n) => n.id === note.id)) return plan;
  return { ...plan, items: plan.items.filter((i) => i.id !== itemId), inbox: [...inboxOf(plan), note] };
}

// ── Old notes: after a week nobody classified them, so they are probably not urgent ──────────────
export const STALE_DAYS = 7;
const DAY_MS = 86400000;
export const staleNotes = (plan, now = Date.now(), days = STALE_DAYS) => inboxOf(plan).filter((n) => now - (n.at || 0) >= days * DAY_MS).sort((a, b) => (a.at || 0) - (b.at || 0));
export const freshNotes = (plan, now = Date.now(), days = STALE_DAYS) => inboxSorted(plan).filter((n) => now - (n.at || 0) < days * DAY_MS);

// "Leave it": the note stays in the inbox and starts counting its week again.
export const touchInbox = (plan, id, now = Date.now()) => ({ ...plan, inbox: inboxOf(plan).map((n) => (n.id === id ? { ...n, at: now } : n)) });

const words = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 4);

// A guess from the text alone, with simple rules (no AI): words shared with the area name (strong) or with its existing blocks (weak).
// With no clue it falls back to "Life" (or the first area) and says it is not sure, so the list can flag it.
export function suggestArea(plan, text) {
  const mine = new Set(words(text));
  let best = null;
  for (const a of plan.areas || []) {
    let score = 0;
    for (const w of words(a.name)) if (mine.has(w)) score += 3;
    for (const it of (plan.items || []).filter((i) => i.area === a.id).slice(-80)) for (const w of new Set(words(it.text))) if (mine.has(w)) score += 1;
    if (score > 0 && (!best || score > best.score)) best = { areaId: a.id, score };
  }
  if (best) return { areaId: best.areaId, sure: true };
  const fallback = (plan.areas || []).find((a) => /^life$/i.test(a.name)) || (plan.areas || [])[0];
  return { areaId: fallback ? fallback.id : '', sure: false };
}

// Proposed day for an old note: not urgent, so next week: the least loaded day among today+3 .. today+9. Each proposal counts as load for the next.
export function proposeStale(plan, now, todayIso) {
  const load = {};
  for (const i of plan.items || []) if (!i.done && i.day) load[i.day] = (load[i.day] || 0) + 1;
  return staleNotes(plan, now).map((n) => {
    let best = null;
    for (let k = 3; k <= 9; k += 1) {
      const day = addDays(todayIso, k);
      if (!best || (load[day] || 0) < best.l) best = { day, l: load[day] || 0 };
    }
    load[best.day] = (load[best.day] || 0) + 1;
    const { areaId, sure } = suggestArea(plan, n.text);
    return { note: n, areaId, day: best.day, sure };
  });
}

// Accepts proposals (with the user's area changes in `areaOverride[noteId]`). Returns { plan, placed: [{ note, itemId }] } so the whole thing can be undone.
export function acceptProposals(plan, proposals, areaOverride = {}) {
  let cur = plan;
  const placed = [];
  for (const pr of proposals) {
    const r = placeInbox(cur, pr.note.id, areaOverride[pr.note.id] || pr.areaId, pr.day);
    if (r.itemId) { cur = r.plan; placed.push({ note: pr.note, itemId: r.itemId }); }
  }
  return { plan: cur, placed };
}
