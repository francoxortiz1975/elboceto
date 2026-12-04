// The pending shelf of the planner: what has no time yet, grouped by area, so the calendar below only shows what is scheduled.
// In it: undated blocks (backlog), today's blocks without an hour, and anything from past days still not done. Pure: it only reads.
import { hidesDone } from './areaPlan';

const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
export function shelfKind(item, today) {
  if (item.done || item.deploy || (item.gen && item.gen.startsWith('fx:'))) return null;
  if (item.day === 'later') return 'later';
  if (!isDay(item.day)) return null;
  if (item.day < today) return 'late';
  if (item.day === today && typeof item.at !== 'number') return 'today';
  return null;
}
const ORDER = { late: 0, today: 1, later: 2 };
// [{ area, items: [{ item, kind }], late, today }] for the visible areas that have something, most urgent first inside each.
export function shelfGroups(plan, today) {
  const hidden = new Set(plan.hidden || []);
  return plan.areas.filter((a) => !hidden.has(a.id)).map((area) => {
    const items = plan.items.filter((i) => i.area === area.id).map((item) => ({ item, kind: shelfKind(item, today) })).filter((x) => x.kind)
      .sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
    return { area, items, late: items.filter((x) => x.kind === 'late').length, today: items.filter((x) => x.kind === 'today').length };
  }).filter((g) => g.items.length);
}
export const shelfTotals = (groups) => ({
  later: groups.reduce((n, g) => n + g.items.filter((x) => x.kind === 'later').length, 0),
  today: groups.reduce((n, g) => n + g.today, 0),
  late: groups.reduce((n, g) => n + g.late, 0)
});
export { hidesDone };
