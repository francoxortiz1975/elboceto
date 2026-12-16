// Weekend trips with MAX JEUNE: which weekends, which trains have a free seat, what is booked and when it must be confirmed.
// Availability is SNCF's public open data (no account, refreshed about once a day). Nothing is booked from here.
import { addDays, fromIso, isoOf, dayLabel } from './areaPlan.js';

export const DEFAULTS = { from: 'PARIS', to: 'GRENOBLE', fromName: 'París', toName: 'Grenoble', start: '2027-01-08', every: 14 };
export const OPEN_DAYS = 30; // seats open this many days ahead
export const DUR = 190; // minutes, only to draw the block
export const BOOK_URL = 'https://www.sncf-connect.com/';
export const CONFIRM_URL = 'https://www.sncf-connect.com/app/trips';
const DATASET = 'https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/tgvmax/records';

// The hours that work: out from Friday `outFrom` to Saturday `outTo`; back on Sunday between `backFrom` and `backTo`.
export const HOURS = { outFrom: '19:00', outTo: '14:00', backFrom: '07:00', backTo: '20:00' };
export const tripsOf = (plan) => ({ ...DEFAULTS, ...(plan.trips || {}), hours: { ...HOURS, ...((plan.trips || {}).hours || {}) }, booked: (plan.trips && plan.trips.booked) || [] });

// The next weekends to travel, each named by its Friday.
export function weekends(trips, today, count = 5) {
  let fri = trips.start;
  while (addDays(fri, 2) < today) fri = addDays(fri, trips.every);
  return Array.from({ length: count }, (_, i) => addDays(fri, i * trips.every));
}
export const daysOf = (fri) => ({ out: [fri, addDays(fri, 1)], back: [addDays(fri, 2)] });
export const opensOn = (fri) => addDays(fri, -OPEN_DAYS);

const min = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
// Smaller is better. Out: Saturday morning, then Friday night, then Saturday midday. Back: Sunday afternoon, then morning, then night.
export function rank(leg, fri, t) {
  const m = min(t.time);
  if (leg === 'out') return m < 12 * 60 ? (t.date === fri ? 0 : 1) : t.date === fri && m >= 18 * 60 ? 2 : 3;
  return m >= 12 * 60 && m < 19 * 60 ? 0 : m < 12 * 60 ? 1 : 2;
}
export function inHours(leg, fri, t, hours = HOURS) {
  if (!daysOf(fri)[leg].includes(t.date)) return false;
  if (leg === 'back') return t.time >= hours.backFrom && t.time <= hours.backTo;
  return t.date === fri ? t.time >= hours.outFrom : t.time <= hours.outTo;
}
export const options = (leg, fri, seats, hours = HOURS) => seats[leg].filter((t) => inHours(leg, fri, t, hours))
  .sort((a, b) => rank(leg, fri, a) - rank(leg, fri, b) || (a.date + a.time).localeCompare(b.date + b.time));

export async function fetchSeats(trips, fetchFn = fetch) {
  const one = async (from, to) => {
    const q = new URLSearchParams({ limit: '100', where: `origine like "${from}" and destination like "${to}" and od_happy_card="OUI"`, order_by: 'date,heure_depart' });
    const r = await fetchFn(`${DATASET}?${q}`);
    if (!r.ok) throw new Error(`SNCF respondió ${r.status}`);
    return ((await r.json()).results || []).map((x) => ({ date: x.date, time: x.heure_depart, arrive: x.heure_arrivee, train: x.train_no }));
  };
  const [out, back] = await Promise.all([one(trips.from, trips.to), one(trips.to, trips.from)]);
  return { out, back };
}

export const bookedLeg = (trips, fri, leg) => trips.booked.find((b) => b.weekend === fri && b.leg === leg) || null;
const itemIds = (b) => [`trip_${b.id}`, `trip_c_${b.id}`];
const routeText = (trips, leg) => (leg === 'out' ? `${trips.fromName} → ${trips.toName}` : `${trips.toName} → ${trips.fromName}`);

// Keeps a leg and puts it on the calendar: booked (with the task to confirm it) or only planned (with the task to book it).
export function book(plan, fri, leg, t, today = isoOf(new Date()), planned = false) {
  const trips = tripsOf(plan);
  const b = { id: `${fri}_${leg}`, weekend: fri, leg, date: t.date, time: t.time, train: t.train || '', confirmed: false, ...(planned ? { planned: true } : {}) };
  const area = (plan.areas.find((a) => a.id === 'life') || plan.areas[0]).id;
  const ask = addDays(t.date, -2) < today ? today : addDays(t.date, -2);
  const [ride, confirm] = itemIds(b);
  const items = [
    ...plan.items.filter((i) => !itemIds(b).includes(i.id)),
    { id: ride, area, text: `🚄 ${routeText(trips, leg)} · ${t.time}${planned ? ' (por reservar)' : ''}`, day: t.date, at: min(t.time), dur: DUR, done: false, lock: true, src: 'viajes' },
    { id: confirm, area, text: planned ? `Reservar en SNCF: ${routeText(trips, leg)} del ${dayLabel(t.date)} a las ${t.time}` : `Confirmar MAX Jeune: ${routeText(trips, leg)} del ${dayLabel(t.date)} (antes de las 17:00 de la víspera)`, day: planned ? today : ask, at: 9 * 60, dur: 15, done: false, src: 'viajes' }
  ];
  return { ...plan, items, trips: { ...(plan.trips || {}), booked: [...trips.booked.filter((x) => x.id !== b.id), b] } };
}
export function confirmLeg(plan, id) {
  const trips = tripsOf(plan);
  return { ...plan, items: plan.items.map((i) => (i.id === `trip_c_${id}` ? { ...i, done: true } : i)), trips: { ...(plan.trips || {}), booked: trips.booked.map((b) => (b.id === id ? { ...b, confirmed: true } : b)) } };
}
export function unbook(plan, id) {
  const trips = tripsOf(plan);
  return { ...plan, items: plan.items.filter((i) => !itemIds({ id }).includes(i.id)), trips: { ...(plan.trips || {}), booked: trips.booked.filter((b) => b.id !== id) } };
}

// SNCF asks to confirm from two days before until 17:00 the day before. Three nudges inside that window.
export function confirmNudges(b) {
  const at = (days, h) => { const d = fromIso(addDays(b.date, -days)); d.setHours(h, 0, 0, 0); return d; };
  return [at(2, 9), at(1, 9), at(1, 15)];
}
export const confirmDeadline = (b) => { const d = fromIso(addDays(b.date, -1)); d.setHours(17, 0, 0, 0); return d; };

// The runs of each weekend: on which days before travelling Claude is asked to look for what is still unbooked.
// Nothing is a fixed date: every weekend gets its own from its Friday, and can have its own list or be switched off.
export const RUN_DAYS = [30, 20, 15, 10, 7, 5, 4, 3, 2];
export const cleanDays = (list) => [...new Set((list || []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= OPEN_DAYS))].sort((a, b) => b - a);
export function runPlan(trips, fri) {
  const own = (trips.plans || {})[fri] || {};
  return { off: !!own.off, days: own.days ? cleanDays(own.days) : RUN_DAYS };
}
export const setRunPlan = (plan, fri, patch) => {
  const trips = plan.trips || {};
  return { ...plan, trips: { ...trips, plans: { ...(trips.plans || {}), [fri]: { ...((trips.plans || {})[fri] || {}), ...patch } } } };
};
// Out counts to the Friday, back to the Sunday.
export const runDates = (trips, fri, leg) => runPlan(trips, fri).days.map((n) => ({ n, date: addDays(daysOf(fri)[leg][0], -n) }));

// What there is to do today: legs to look for (a run day of theirs, today or missed within the last two days and not yet done)
// and booked trains inside the confirmation window.
export function dueRuns(trips, now, ran = {}) {
  const today = isoOf(now);
  const book = [];
  for (const fri of weekends(trips, today)) {
    if (runPlan(trips, fri).off) continue;
    for (const leg of ['out', 'back']) {
      const b = bookedLeg(trips, fri, leg);
      if ((b && !b.planned) || daysOf(fri)[leg].every((d) => d < today)) continue;
      const hit = runDates(trips, fri, leg).filter((r) => r.date <= today && r.date >= addDays(today, -2)).pop();
      if (hit && (ran[`${fri}_${leg}`] || '') < hit.date) book.push({ weekend: fri, leg, days: hit.n, mark: hit.date, planned: b || null });
    }
  }
  const confirm = trips.booked.filter((b) => !b.planned && !b.confirmed && today >= addDays(b.date, -2) && confirmDeadline(b) > now && ran[`c_${b.id}`] !== today);
  return { book, confirm };
}
