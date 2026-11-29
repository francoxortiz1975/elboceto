// Inbox: things captured in one line, with no day, hour or area yet. Lives in the plan (plan.inbox) so it syncs with the account.
// Pure helpers: no file or network access.
import { uid } from './areaPlan';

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
