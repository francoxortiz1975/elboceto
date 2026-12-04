// The objectives on a calendar: each one is a bar from its start to its target date. Pure helpers for the view.
import { addDays, isoOf } from './areaPlan';
import { allGoals, editGoal } from './goals';

const day = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Start and end as drawn. A goal with only a target starts the day it was written; with only a start it lasts a month. null = not placed yet.
export function spanOf(g) {
  if (!g.date && !g.start) return null;
  const created = g.created ? isoOf(new Date(g.created)) : g.date;
  const start = g.start || (created < g.date ? created : g.date);
  return { start, end: g.date || addDays(start, 30) };
}

// From the first day of this month, at least 8 months, stretched (up to 18) when a goal ends later.
export function timeRange(plan, today) {
  const [y, m] = today.split('-').map(Number);
  const latest = allGoals(plan).map(spanOf).filter(Boolean).map((s) => s.end).sort().pop() || today;
  const [ly, lm] = latest.split('-').map(Number);
  const count = Math.min(18, Math.max(8, (ly - y) * 12 + (lm - m) + 1));
  const first = (k) => { const t = m - 1 + k; return `${y + Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-01`; };
  const from = first(0); const to = first(count);
  const days = day(to) - day(from);
  const pct = (iso) => ((day(iso) - day(from)) / days) * 100;
  return { from, to, days, pct, today: pct(today), months: Array.from({ length: count }, (_, k) => ({ key: first(k), label: MONTHS[(m - 1 + k) % 12], left: pct(first(k)), width: pct(first(k + 1)) - pct(first(k)) })) };
}

// Left and width in % of the track, cut at its edges. The end day counts.
export function barOf(span, range) {
  const left = Math.max(0, Math.min(100, range.pct(span.start)));
  const right = Math.max(0, Math.min(100, range.pct(addDays(span.end, 1))));
  return { left, width: Math.max(1.2, right - left), before: span.start < range.from, after: span.end >= range.to };
}

// mode 'move' slides the whole bar; 'start' and 'end' stretch one side (never past the other).
export function dragSpan(span, mode, delta) {
  if (mode === 'move') return { start: addDays(span.start, delta), end: addDays(span.end, delta) };
  if (mode === 'start') { const s = addDays(span.start, delta); return { start: s > span.end ? span.end : s, end: span.end }; }
  const e = addDays(span.end, delta);
  return { start: span.start, end: e < span.start ? span.start : e };
}

export const setSpan = (plan, id, span) => editGoal(plan, id, { start: span.start, date: span.end });
export const placeGoal = (plan, id, today) => editGoal(plan, id, { start: today, date: addDays(today, 30) });

// Rows in the order of the areas, then by start.
export function timelineRows(plan) {
  const placed = []; const unplaced = [];
  plan.areas.forEach((area) => {
    allGoals(plan).filter((g) => g.area === area.id).forEach((goal) => { const span = spanOf(goal); (span ? placed : unplaced).push({ area, goal, span }); });
  });
  const order = Object.fromEntries(plan.areas.map((a, i) => [a.id, i]));
  placed.sort((a, b) => order[a.area.id] - order[b.area.id] || a.span.start.localeCompare(b.span.start));
  return { placed, unplaced };
}
