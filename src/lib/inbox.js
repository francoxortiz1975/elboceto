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

// Moves the note out of the inbox into plan.items (untimed block). Returns { plan, itemId }, or the same plan when the note is gone.
export function classifyInbox(plan, noteId, when, areaId, todayIso, newId = uid()) {
  const note = inboxOf(plan).find((n) => n.id === noteId);
  if (!note || !(plan.areas || []).some((a) => a.id === areaId)) return { plan, itemId: null };
  const item = { id: newId, area: areaId, text: note.text, done: false, day: dayFor(plan, when, todayIso), at: 'any', ...(when === 'urgent' ? { urgent: true } : {}) };
  return { plan: { ...removeInbox(plan, noteId), hidden: (plan.hidden || []).filter((h) => h !== areaId), items: [...plan.items, item] }, itemId: newId };
}

// Undo: the block goes away and the note comes back with its original id and time.
export function unclassifyInbox(plan, note, itemId) {
  if (inboxOf(plan).some((n) => n.id === note.id)) return plan;
  return { ...plan, items: plan.items.filter((i) => i.id !== itemId), inbox: [...inboxOf(plan), note] };
}
