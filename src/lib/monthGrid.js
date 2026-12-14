// The board seen over many days: one row per day from today, one cell per area. Pure.
import { addDays, hidesDone } from './areaPlan';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const order = (a, b) => (typeof a.at === 'number' ? a.at : 9999) - (typeof b.at === 'number' ? b.at : 9999);

// As on the board, what is left from earlier days shows today (and what was done back then does not).
export function dayShown(item, today) {
  if (!ISO.test(item.day || '')) return '';
  if (item.day >= today) return item.day;
  return item.done ? '' : today;
}

export function monthGrid(plan, today, { days = 30, devOnly = false } = {}) {
  const rows = Array.from({ length: days }, (_, i) => ({ day: addDays(today, i), cells: {}, dev: 0, total: 0 }));
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const hide = hidesDone(plan);
  for (const it of plan.items) {
    if ((hide && it.done) || (devOnly && !it.dev)) continue;
    const row = byDay.get(dayShown(it, today));
    if (!row) continue;
    (row.cells[it.area] = row.cells[it.area] || []).push(it);
    row.total += 1;
    if (it.dev) row.dev += 1;
  }
  rows.forEach((r) => Object.values(r.cells).forEach((list) => list.sort(order)));
  return rows;
}
