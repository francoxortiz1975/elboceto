// Every task has a time. Whatever arrives without one ("cuando sea", a band, "más adelante") is placed by the
// scheduling engine with the person's own rules (meals, fixed events, area hours, what is already in the calendar).
// Pure functions: the app, the phone sheets and the MCP all use these.
import { addDays, durOf, isoOf, fromIso, isAuto } from './areaPlan';
import { getScheduler, attrsOf, areaWindow, kindDur, isMeeting, nowMinutes } from './scheduler/config';
import { runEngine, HORIZON } from './scheduler/engine';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const BAND_WIN = { am: [8 * 60, 13 * 60], pm: [13 * 60, 19 * 60], ev: [19 * 60, 23 * 60] };
const BACKLOG_PER_DAY = 2; // undated tasks are spread out instead of filling tonight
const AHEAD = 28; // how far the engine looks before giving up

export const daysFrom = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));

// The day choices of the phone sheets.
export function whenOptions(today) {
  const dow = fromIso(today).getDay(); // 0 = Sunday
  const sat = dow === 0 ? today : addDays(today, 6 - dow);
  const weekend = dow === 0 ? [today] : [sat, addDays(sat, 1)];
  const monday = addDays(today, ((8 - dow) % 7) || 7);
  return [
    { id: 'today', label: 'Hoy', days: [today] },
    { id: 'tomorrow', label: 'Mañana', days: [addDays(today, 1)] },
    { id: 'after', label: 'Pasado mañana', days: [addDays(today, 2)] },
    { id: 'weekend', label: 'Fin de semana', days: weekend },
    { id: 'nextweek', label: 'La otra semana', days: daysFrom(monday, 7) }
  ];
}

export const durFor = (cfg, item) => {
  const kind = isMeeting(item) ? 'meeting' : 'task';
  return attrsOf(cfg, item.id).dur || kindDur(cfg, item.area, kind) || item.dur || (item.dev ? 30 : 60);
};

const blocksFor = (plan, days, skipId) => {
  const set = new Set(days);
  const cfg = getScheduler(plan);
  return plan.items
    .filter((i) => i.id !== skipId && set.has(i.day) && typeof i.at === 'number' && !isAuto(i))
    .map((i) => { const place = attrsOf(cfg, i.id).place; return { day: i.day, from: i.at, to: i.at + durOf(i), name: i.text, area: i.area, place: place === 'Casa' ? '' : place }; });
};

// One engine run over at most HORIZON days, keeping only the days asked for.
function tryDays(plan, cfg, item, dur, days, now, win) {
  const today = isoOf(now);
  for (let start = 0; start < days.length; start += HORIZON) {
    const slice = days.slice(start, start + HORIZON);
    const first = slice[0];
    const a = attrsOf(cfg, item.id);
    const task = {
      id: item.id, title: item.text, area: item.area, kind: isMeeting(item) ? 'meeting' : 'task', prio: a.prio, effort: a.effort, dur,
      orig: first, dl: a.dl || '', dlHard: false, place: a.place, notBefore: a.notBefore && a.notBefore <= first ? a.notBefore : '',
      win: win || null, winLabel: '', onlyDays: slice
    };
    const res = runEngine(cfg, [task], { today: first, nowMin: first === today ? nowMinutes(now) : 0, blocks: blocksFor(plan, daysFrom(first, HORIZON), item.id) });
    if (res.placed.length) return { day: res.G.days[res.placed[0].choice.d], at: res.placed[0].choice.start, dur };
  }
  return null;
}

// Where a task goes among `days` (in order of preference). Rules first; if the chosen days are closed or full,
// the same days with any hour from 08:00 to 23:00; only then null.
export function findSlot(plan, item, days, now = new Date(), { band } = {}) {
  const today = isoOf(now);
  const list = days.filter((d) => d >= today);
  if (!list.length) return null;
  const cfg = getScheduler(plan);
  const dur = durFor(cfg, item);
  const areaWin = areaWindow(cfg, item.area, isMeeting(item) ? 'meeting' : 'task');
  const bandWin = BAND_WIN[band] || null;
  const strict = tryDays(plan, cfg, item, dur, list, now, bandWin || areaWin);
  if (strict) return strict;
  const open = { ...cfg, profile: { ...cfg.profile, open: [true, true, true, true, true, true, true], window: { from: '08:00', to: '23:00' } } };
  return tryDays(plan, open, item, dur, list, now, bandWin) || (bandWin ? tryDays(plan, open, item, dur, list, now, null) : null);
}

// A time the person typed: the first of the days where nothing overlaps it (or the first one).
export function atTime(plan, item, days, at) {
  const cfg = getScheduler(plan);
  const dur = durFor(cfg, item);
  const free = (day) => !plan.items.some((i) => i.id !== item.id && !isAuto(i) && i.day === day && typeof i.at === 'number' && i.at < at + dur && at < i.at + durOf(i));
  return { day: days.find(free) || days[0], at, dur };
}

// The slot for a choice of the sheets: never nothing.
export function placeFor(plan, item, days, at, now = new Date()) {
  if (typeof at === 'number') return atTime(plan, item, days, at);
  const found = findSlot(plan, item, days, now);
  if (found) return found;
  return { day: days[0], at: Math.min(22 * 60, Math.max(19 * 60, days[0] === isoOf(now) ? nowMinutes(now) : 0)), dur: durFor(getScheduler(plan), item) };
}

// Reels and stories of the content plan keep their own "that day" form (the content sync writes them).
export const needsTime = (i) => !i.done && typeof i.at !== 'number' && !!(i.text || '').trim() && !(i.reel && i.stackId);

export function settleTimes(plan, now = new Date()) {
  const pending = (plan.items || []).filter(needsTime);
  if (!pending.length) return plan;
  const today = isoOf(now);
  const rank = (i) => (ISO.test(i.day || '') ? (i.day < today ? today : i.day) : '9999');
  const order = pending.slice().sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0));
  let cur = plan;
  const backlog = {}; // day -> undated tasks placed there in this run
  const flex = [];
  for (const it of order) {
    const dated = ISO.test(it.day || '');
    const from = dated && it.day > today ? it.day : dated ? today : addDays(today, 1);
    const later = daysFrom(from, AHEAD).filter((d) => dated || (backlog[d] || 0) < BACKLOG_PER_DAY);
    // A day the person chose comes first; only if it cannot fit there does it move on.
    const slot = (dated && findSlot(cur, it, [from], now, { band: it.at })) || findSlot(cur, it, later, now, { band: it.at });
    if (!slot) continue;
    if (!dated) backlog[slot.day] = (backlog[slot.day] || 0) + 1;
    flex.push(it.id);
    cur = { ...cur, items: cur.items.map((i) => (i.id === it.id ? { ...i, day: slot.day, at: slot.at, dur: slot.dur } : i)) };
  }
  if (!flex.length) return plan;
  // Marked movable, so a later replan of the engine may still move them.
  const scheduler = cur.scheduler || {};
  const attrs = { ...(scheduler.attrs || {}) };
  flex.forEach((id) => { attrs[id] = { ...(attrs[id] || {}), flex: true }; });
  return { ...cur, scheduler: { ...scheduler, attrs } };
}
