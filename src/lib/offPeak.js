// Electricity and EDF Tempo: on a red or white day the daytime rate (06:00-22:00) is expensive, so whatever uses a lot of
// power and was planned for today or tomorrow moves to 22:00, or to the next day when 22:00 is not free. Pure functions.
// plan.tempo = { 'AAAA-MM-DD': 'azul' | 'blanco' | 'rojo' } (kept up to date by the app and the nightly job)
import { addDays, durOf, isoOf, isLocked, isAuto } from './areaPlan';
import { getScheduler, attrsOf, isMeeting } from './scheduler/config';
import { findSlot } from './settle';

export const PEAK = [6 * 60, 22 * 60];
const OFF = [22 * 60, 22 * 60 + 30];
const EXPENSIVE = ['rojo', 'blanco'];
const WORDS = /(lavadora|lavavajillas|secadora|\bhorno\b|\bplanchar?\b|aspirador|\baspirar\b|\bcolada\b|lavar\b.*\b(ropa|sabanas|toallas|cortinas|cobijas|edredon))/;
const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const looksPowered = (text) => WORDS.test(plain(text));

// What the person said on the task or its habit wins; otherwise the words in its name.
export function usesPower(plan, item) {
  const set = attrsOf(getScheduler(plan), item.id).power;
  if (typeof set === 'boolean') return set;
  const habit = item.gen && item.gen.startsWith('hb:') ? getScheduler(plan).habits.find((h) => `hb:${h.id}` === item.gen) : null;
  if (habit && typeof habit.power === 'boolean') return habit.power;
  return looksPowered(item.text);
}

// The planned tasks that are sitting in an expensive hour.
export function peakItems(plan, now = new Date()) {
  const colors = plan.tempo || {};
  const today = isoOf(now);
  const days = [today, addDays(today, 1)].filter((d) => EXPENSIVE.includes(colors[d]));
  if (!days.length) return [];
  const min = now.getHours() * 60 + now.getMinutes();
  const attrs = (plan.scheduler && plan.scheduler.attrs) || {};
  return (plan.items || []).filter((i) => !i.done && days.includes(i.day) && typeof i.at === 'number' && i.at >= PEAK[0] && i.at < PEAK[1]
    && !(i.day === today && i.at + durOf(i) <= min) // its time already went by: nothing to save
    && !isLocked(i) && !isMeeting(i) && !isAuto(i) && !(i.reel && i.stackId)
    && (attrs[i.id] || {}).offPeak !== i.day // moved once and put back by the person: their call
    && usesPower(plan, i));
}

export function applyOffPeak(plan, now = new Date()) {
  const list = peakItems(plan, now);
  if (!list.length) return plan;
  const colors = plan.tempo || {};
  let cur = plan;
  const moves = [];
  for (const it of list) {
    const dur = durOf(it);
    const free = (day, at) => !cur.items.some((i) => i.id !== it.id && !isAuto(i) && i.day === day && typeof i.at === 'number' && i.at < at + dur && at < i.at + durOf(i));
    const next = addDays(it.day, 1);
    let to = null;
    const tonight = OFF.find((at) => free(it.day, at));
    if (tonight !== undefined) to = { day: it.day, at: tonight };
    else if (EXPENSIVE.includes(colors[next])) { const at = OFF.find((a) => free(next, a)); if (at !== undefined) to = { day: next, at }; }
    else if (free(next, it.at)) to = { day: next, at: it.at };
    else { const s = findSlot(cur, it, [next], now); if (s) to = { day: s.day, at: s.at }; }
    if (!to) continue;
    moves.push({ it, to });
    cur = { ...cur, items: cur.items.map((i) => (i.id === it.id ? { ...i, day: to.day, at: to.at } : i)) };
  }
  if (!moves.length) return plan;
  const scheduler = cur.scheduler || {};
  const attrs = { ...(scheduler.attrs || {}) };
  moves.forEach(({ it }) => { attrs[it.id] = { ...(attrs[it.id] || {}), offPeak: it.day }; });
  const history = [...(scheduler.history || []), ...moves.map(({ it, to }) => ({ t: now.toISOString(), kind: 'offpeak', id: it.id, title: it.text, from: { day: it.day, at: it.at }, to }))].slice(-500);
  return { ...cur, scheduler: { ...scheduler, attrs, history } };
}

export const withTempo = (plan, days) => (!days || !Object.keys(days).length || JSON.stringify(plan.tempo || {}) === JSON.stringify(days) ? plan : { ...plan, tempo: days });
