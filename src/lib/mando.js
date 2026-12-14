// The numbers behind the home map: one node per area, today's blocks, and where each node leads.
import { isoOf, durOf, completePastClasses, isClass, isAuto, addDays } from './areaPlan';
import { areaSummary } from './iris';
import { medilyftArea, sumayArea } from './panels';
import { openGoals } from './goals';

const isoRe = /^\d{4}-\d{2}-\d{2}$/;
const slot = (i) => `${i.day}${String(typeof i.at === 'number' ? i.at : 99999).padStart(5, '0')}`;

export function hrefOf(plan, area) {
  const name = area.name.trim().toLowerCase();
  if (name === 'school') return '/school';
  if (name === 'life') return '/finanzas';
  if ((medilyftArea(plan) || {}).id === area.id) return '/medilyft';
  if ((sumayArea(plan) || {}).id === area.id) return '/sumay';
  return '/?view=planner&tab=board';
}

export function mapNodes(raw, now = new Date()) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const summary = Object.fromEntries(areaSummary(plan, today, new Set(), now).map((a) => [a.id, a]));
  return plan.areas.map((a) => {
    const open = plan.items.filter((i) => i.area === a.id && !i.done);
    const min = now.getHours() * 60 + now.getMinutes();
    const upcoming = open.filter((i) => isoRe.test(i.day || '') && i.day >= today && !(i.day === today && typeof i.at === 'number' && i.at + durOf(i) <= min)).sort((x, y) => slot(x).localeCompare(slot(y)));
    const s = summary[a.id];
    return { id: a.id, area: a, name: a.name, open: s.open, today: s.todayCount, next: upcoming[0] || null, upcoming: upcoming.slice(0, 5), goals: openGoals(plan, a.id), href: hrefOf(plan, a) };
  });
}

// Today without the classes (they are a fixed timetable, not something to tick): those are only counted apart.
export function todayBlocks(raw, now = new Date()) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const all = plan.items.filter((i) => i.day === today).sort((a, b) => slot(a).localeCompare(slot(b)));
  const list = all.filter((i) => !isClass(i));
  const classes = all.filter((i) => isClass(i));
  const min = now.getHours() * 60 + now.getMinutes();
  const current = list.find((i) => !i.done && !isAuto(i) && typeof i.at === 'number' && i.at + durOf(i) > min) || null;
  const timed = classes.filter((i) => typeof i.at === 'number');
  return {
    list, done: list.filter((i) => i.done).length, current: current ? current.id : null,
    classes: classes.length, classSpan: timed.length ? [Math.min(...timed.map((i) => i.at)), Math.max(...timed.map((i) => i.at + durOf(i)))] : null
  };
}

// This week, Monday to Sunday: for each area, the blocks of each day in time order.
export function weekGrid(raw, now = new Date()) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const monday = addDays(today, -((now.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const rows = plan.areas.map((area) => ({
    area,
    cells: days.map((day) => plan.items.filter((i) => i.area === area.id && i.day === day).sort((a, b) => slot(a).localeCompare(slot(b))).map((item) => ({ item, cls: isClass(item) })))
  }));
  return { days, today, rows };
}

// At night: how much sleep is left if one went to bed this minute, to get up at `wake` (minutes of the day). null during the day.
export function sleepLeft(now = new Date(), wake = 7 * 60 + 30, from = 21 * 60) {
  const min = now.getHours() * 60 + now.getMinutes();
  if (min >= wake && min < from) return null;
  const up = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (min >= from ? 1 : 0), Math.floor(wake / 60), wake % 60);
  const total = Math.max(0, Math.round((up - now) / 60000));
  return { total, text: `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}` };
}

// What is happening now and what follows, among today's timed blocks that are not done (classes included: they are real time).
export function nowNext(raw, now = new Date()) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const min = now.getHours() * 60 + now.getMinutes();
  const open = plan.items.filter((i) => i.day === today && !i.done && !isAuto(i) && typeof i.at === 'number').sort((a, b) => a.at - b.at);
  const current = open.filter((i) => i.at <= min && min < i.at + durOf(i)).pop() || null;
  const next = open.find((i) => i.at > min && (!current || i.id !== current.id)) || null;
  const past = open.filter((i) => i.at + durOf(i) <= min);
  return {
    current, next, min, past,
    left: current ? current.at + durOf(current) - min : null,
    pct: current ? Math.round(((min - current.at) / durOf(current)) * 100) : 0,
    wait: next ? next.at - min : null,
    fixed: !!current && (isClass(current) || !!current.lock)
  };
}

// Where "Mover" sends a block: in an hour, later today (three hours on, never past 23:00) or tomorrow at the same time.
export function moveTarget(item, how, now = new Date()) {
  const today = isoOf(now);
  const min = now.getHours() * 60 + now.getMinutes();
  const quarter = (m) => Math.ceil(m / 15) * 15;
  if (how === 'tomorrow') return { day: addDays(today, 1), at: item.at, dur: item.dur };
  const at = Math.min(23 * 60, quarter(min + (how === 'hour' ? 60 : 180)));
  return { day: today, at, dur: item.dur };
}

// Positions (in % of the map) around the centre, the first area on top.
export const ringPositions = (n) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return { x: 50 + 37 * Math.cos(a), y: 50 + 40 * Math.sin(a) }; });
