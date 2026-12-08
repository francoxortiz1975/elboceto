// The night controller. While the user sleeps (00:00–07:30) IRIS may bring forward night work that is already queued, so the
// 5-hour window is used then and is fresh again in the morning. It only does so while the weekly quota allows it, measured as a
// pace: what is left of the week divided by the days left must stay above the reserve of the chosen mode.
//   suave 30 · normal 50 · agresivo 70  = at the start of a week, run automatically while less than that % is used.
//   The same rule relaxes as the weekly reset gets closer, because what is not used then is lost.
import { isAutoStart, stateOf } from './irisLaunch';
import { isoOf } from './areaPlan';
import { macOf, resetDate } from './macStatus';

export const NIGHT_MODES = { off: 0, suave: 30, normal: 50, agresivo: 70 };
export const NIGHT_LABEL = { off: 'Apagado', suave: 'Suave', normal: 'Normal', agresivo: 'Agresivo' };
export const START_FROM = 5; // 00:05
export const START_UNTIL = 150; // 02:30: a 5-hour window opened by then is fresh again at 07:30
const SESSION_FULL = 85;
const STALE_MS = 30 * 60000;

export const nightModeOf = (plan) => (NIGHT_MODES[plan && plan.nightMode] !== undefined ? plan.nightMode : 'off');
export const setNightMode = (plan, mode) => (NIGHT_MODES[mode] === undefined ? plan : { ...plan, nightMode: mode });

// Can IRIS bring work forward now, as far as the quota goes? Without a recent reading the answer is no.
export function quota(plan, mode = nightModeOf(plan), now = new Date()) {
  const mac = macOf(plan);
  const week = mac && mac.usage && mac.usage.week;
  const reset = week && resetDate(week.reset, now);
  if (mode === 'off') return { ok: false, why: 'apagado' };
  if (!reset || now - Date.parse(mac.t) > STALE_MS) return { ok: false, why: 'sin lectura reciente de la cuota' };
  const daysLeft = Math.max(0.25, (reset - now) / 86400000);
  const used = reset <= now ? 0 : week.pct;
  const rate = (100 - used) / Math.min(7, daysLeft);
  const floor = (100 - NIGHT_MODES[mode]) / 7;
  const session = mac.usage.session;
  const sessionReset = session && resetDate(session.reset, now);
  const sessionFull = !!session && !!sessionReset && sessionReset > now && session.pct >= SESSION_FULL;
  const info = { used, daysLeft: Math.round(daysLeft * 10) / 10, rate: Math.round(rate * 10) / 10, floor: Math.round(floor * 10) / 10 };
  if (rate <= floor) return { ...info, ok: false, why: 'la cuota semanal que queda se guarda para el día' };
  if (sessionFull) return { ...info, ok: false, why: 'la ventana de 5 horas está casi llena' };
  return { ...info, ok: true, why: 'hay cuota' };
}

const isNightSlot = (it) => typeof it.at === 'number' && (it.at >= 21 * 60 || it.at < 7 * 60);
const slotKey = (it) => `${it.day}${String(it.at).padStart(5, '0')}`;
// What may be brought forward: queued night work for a later night (tonight's 23:00 counts: at 00:05 it is still a day away).
// Pushes to main and daytime blocks are never touched.
export const nightQueue = (plan, now = new Date()) => plan.items
  .filter((i) => isAutoStart(i) && stateOf(i) === 'pending' && !i.done && !i.deploy && !i.course && isNightSlot(i) && /^\d{4}-\d{2}-\d{2}$/.test(i.day || '') && (i.day > isoOf(now) || (i.day === isoOf(now) && i.at >= 21 * 60)))
  .sort((a, b) => slotKey(a).localeCompare(slotKey(b)));

// Run by the launcher on every pass. Once a night, between 00:05 and 02:30, it moves the first queued piece to this minute
// (its batch and neighbours ride with it, as always). Returns the same plan object when there is nothing to do.
export function bringForward(plan, now = new Date()) {
  const min = now.getHours() * 60 + now.getMinutes();
  const today = isoOf(now);
  if (min < START_FROM || min > START_UNTIL || plan.nightLast === today) return { plan, moved: null };
  if (!quota(plan, nightModeOf(plan), now).ok) return { plan, moved: null };
  const queue = nightQueue(plan, now);
  // something already due in these hours: leave the night to it
  const busy = plan.items.some((i) => isAutoStart(i) && !i.done && i.day === today && stateOf(i) === 'pending' && typeof i.at === 'number' && i.at < 7 * 60);
  if (!queue.length || busy) return { plan, moved: null };
  const lead = queue[0];
  const mates = queue.filter((i) => i.id === lead.id || (lead.iris.batch && i.iris.batch === lead.iris.batch));
  const ids = new Set(mates.map((i) => i.id));
  const items = plan.items.map((i) => (ids.has(i.id) ? { ...i, day: today, at: min } : i));
  return { plan: { ...plan, items, nightLast: today }, moved: lead };
}
