// Panels for the two work areas, built from what already exists: MediLyft = the tickets system (dev stacks), Sumay = the social media
// pieces (reels, stories, posts). Pure helpers over the plan: no file or network access.
import { devStacks, ticketStatus } from './devStacks';
import { addDays } from './areaPlan';
import { KIND_LABEL, kindOf } from './contentPlan';

export const areaByName = (plan, re) => (plan.areas || []).find((a) => re.test(a.name)) || null;
export const medilyftArea = (plan) => areaByName(plan, /medilyft/i);
export const sumayArea = (plan) => areaByName(plan, /sumay/i);

// Where each ticket status goes in the panel.
//   attention  waits for the user (review it, push it to main, it failed, it was missed)
//   active     IRIS is on it or it is booked
//   pending    nobody has started it
//   closed     already in main (or validated and settled)
const GROUP = { done: 'attention', validated: 'attention', deployfail: 'attention', missed: 'attention', running: 'active', deploying: 'active', scheduled: 'active', pending: 'pending', deployed: 'closed' };

export function ticketsOverview(plan, areaId) {
  const stacks = areaId ? devStacks(plan, areaId) : [];
  const rows = stacks.map((st) => { const s = ticketStatus(plan, st); return { st, id: st.id, text: st.main.text, day: st.main.day, status: s, group: GROUP[s.key] || 'pending' }; });
  const by = (g) => rows.filter((r) => r.group === g);
  // validated tickets only need attention when something is left to do (push to main)
  const attention = by('attention').filter((r) => r.status.key !== 'validated' || r.status.action === 'deploy');
  const closed = rows.filter((r) => r.group === 'closed' || (r.status.key === 'validated' && r.status.action !== 'deploy'));
  return { total: rows.length, attention, active: by('active'), pending: by('pending'), closed, attentionProjects: new Set(attention.map((r) => r.st.main.proj || r.id)).size, counts: { attention: attention.length, active: by('active').length, pending: by('pending').length, closed: closed.length } };
}

const pieceName = (plan, it) => { const r = plan.stacks && plan.stacks[it.stackId] && plan.stacks[it.stackId].reels && plan.stacks[it.stackId].reels[it.reel]; return (r && (r.short || r.hook || r.title)) || it.text; };

// Social pieces (items that belong to a content stack), optionally of one area.
export function contentOverview(plan, today, areaId) {
  const pieces = plan.items.filter((i) => i.stackId && i.reel && (!areaId || i.area === areaId)).map((i) => ({
    id: i.id, name: pieceName(plan, i), kind: kindOf(plan.stacks && plan.stacks[i.stackId]), day: i.day, at: i.at, posted: !!i.done, overdue: !i.done && /^\d{4}/.test(i.day || '') && i.day < today
  }));
  const dated = (p) => /^\d{4}/.test(p.day || '');
  const open = pieces.filter((p) => !p.posted && dated(p)).sort((a, b) => (a.day + String(typeof a.at === 'number' ? a.at : 9999).padStart(5, '0') < b.day + String(typeof b.at === 'number' ? b.at : 9999).padStart(5, '0') ? -1 : 1));
  const weekEnd = addDays(today, 6);
  const week = pieces.filter((p) => dated(p) && p.day >= today && p.day <= weekEnd);
  const kinds = {};
  open.forEach((p) => { kinds[p.kind] = (kinds[p.kind] || 0) + 1; });
  return {
    total: pieces.length, posted: pieces.filter((p) => p.posted).length, pending: pieces.filter((p) => !p.posted).length,
    overdue: open.filter((p) => p.overdue), next: open.filter((p) => !p.overdue).slice(0, 6),
    weekTotal: week.length, weekPosted: week.filter((p) => p.posted).length, kinds, kindLabel: KIND_LABEL
  };
}
