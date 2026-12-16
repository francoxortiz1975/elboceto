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

// Each weekend can be switched off or have its own hours. A train that failed or was full is left alone for two days.
export const weekendPlan = (trips, fri) => { const own = (trips.plans || {})[fri] || {}; return { off: !!own.off, hours: { ...(trips.hours || HOURS), ...(own.hours || {}) } }; };
export const setWeekend = (plan, fri, patch) => {
  const trips = plan.trips || {};
  return { ...plan, trips: { ...trips, plans: { ...(trips.plans || {}), [fri]: { ...((trips.plans || {})[fri] || {}), ...patch } } } };
};
export const TRIES = 5;
export const skipped = (trips, key, t, today) => { const k = (trips.skip || {})[key]; return !!k && k.train === `${t.date} ${t.time}` && today <= k.until; };
// A found train that cannot be booked: the leg goes back to searching.
export function release(plan, id, today = isoOf(new Date())) {
  const b = tripsOf(plan).booked.find((x) => x.id === id && x.planned);
  if (!b) return plan;
  const next = unbook(plan, id);
  return { ...next, trips: { ...next.trips, skip: { ...(next.trips.skip || {}), [id]: { train: `${b.date} ${b.time}`, until: addDays(today, 2) } } } };
}
export const countTry = (plan, id, at) => ({ ...plan, trips: { ...plan.trips, booked: plan.trips.booked.map((b) => (b.id === id ? { ...b, tries: (b.tries || 0) + 1, lastTry: at } : b)) } });
// "Run now" on a leg: the Mac sees it within a minute (an old request is ignored).
export const askNow = (plan, weekend, leg, at = Date.now()) => ({ ...plan, trips: { ...(plan.trips || {}), now: { weekend, leg, at } } });
export const NOW_VALID_MS = 3600000;
