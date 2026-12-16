// The Mac searches SNCF's public data once a day, marks the train it finds and only then calls Claude (with Chrome) to book that one;
// later to confirm it. Searching costs nothing: Claude is only called with a concrete train.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tripsOf, weekends, weekendPlan, daysOf, options, fetchSeats, bookedLeg, book, confirmLeg, confirmDeadline, release, skipped, countTry, TRIES, OPEN_DAYS, NOW_VALID_MS, BOOK_URL } from '../../src/lib/trips.js';
import { isoOf, dayLabel, addDays, fromIso } from '../../src/lib/areaPlan.js';
import { addReminder } from './tripsWatch.mjs';

const DIR = path.join(os.homedir(), '.config', 'boceto-mcp', 'viajes');
const SEARCH_FROM = 7 * 60 + 30;
const RETRY_MS = 3 * 3600000;
const GAP_MS = 20 * 60000; // one mission at a time: two would fight over Chrome

// One short mission for one train: Claude opens SNCF only and notes the result with a command.
export function mission(trips, job, cmd) {
  const head = `Usa Chrome, solo ${BOOK_URL} (mi sesión ya está iniciada, abono MAX Jeune). No abras otras webs ni leas archivos. Sin preguntarme:`;
  const tail = 'Nunca pagues, canceles ni cambies reservas, ni escribas contraseñas. Ante captcha, sesión cerrada o algo raro, para. Responde en dos líneas.';
  if (job.kind === 'search') { // asked by hand with no train found yet: Claude looks in SNCF itself
    const { weekend, leg } = job;
    const h = weekendPlan(trips, weekend).hours;
    const d = daysOf(weekend)[leg];
    const way = leg === 'out' ? `Paris Gare de Lyon → ${trips.toName}, entre el ${d[0]} a las ${h.outFrom} y el ${d[1]} a las ${h.outTo}. Prefiere el ${d[1]} por la mañana, luego el ${d[0]} por la noche` : `${trips.toName} → Paris Gare de Lyon, el ${d[0]} entre ${h.backFrom} y ${h.backTo}. Prefiere la tarde, luego la mañana`;
    return [head, '', `Busca trenes directos ${way}. RESERVA el mejor que esté a 0 €; si no hay ninguno, no reserves nada y dilo.`, `Si ya tengo una reserva para ese trayecto, no reserves otra: anota esa. Cuando quede reservado, ejecuta (con fecha, hora y tren reales): ${cmd} reservado ${weekend} ${leg} AAAA-MM-DD HH:MM TREN`, '', tail].join('\n');
  }
  const b = job.train;
  const route = b.leg === 'out' ? `Paris Gare de Lyon → ${trips.toName}` : `${trips.toName} → Paris Gare de Lyon`;
  const what = `${route}, ${dayLabel(b.date)} (${b.date}) a las ${b.time}${b.train ? `, tren ${b.train}` : ''}`;
  const lines = [`Usa Chrome, solo ${BOOK_URL} (mi sesión ya está iniciada, abono MAX Jeune). No abras otras webs ni leas archivos. Sin preguntarme:`, ''];
  if (job.kind === 'confirm') lines.push(`CONFIRMA mi reserva: ${what}. Solo si queda confirmada, ejecuta: ${cmd} confirmado ${b.id}`);
  else lines.push(`RESERVA solo este tren, a 0 €: ${what}.`, `Si ya tengo una reserva para ese trayecto, no reserves otra: anota esa. Cuando quede reservado, ejecuta: ${cmd} reservado ${b.weekend} ${b.leg} ${b.date} ${b.time} ${b.train || ''}`.trim(), `Si ese tren ya no tiene plaza a 0 €, no reserves otro y ejecuta: ${cmd} sinplaza ${b.id}`);
  lines.push('', 'Nunca pagues, canceles ni cambies reservas, ni escribas contraseñas. Ante captcha, sesión cerrada o algo raro, para. Responde en dos líneas.');
  return lines.join('\n');
}

// What Claude runs after booking or confirming, so it does not have to drive the page.
export function note(plan, args) {
  const [what, a, leg, date, time, train] = args;
  if (what === 'sinplaza' && tripsOf(plan).booked.some((x) => x.id === a && x.planned)) return release(plan, a);
  if (what === 'confirmado' && tripsOf(plan).booked.some((x) => x.id === a && !x.planned)) return confirmLeg(plan, a);
  if (what === 'reservado' && ['out', 'back'].includes(leg) && /^\d{4}-\d{2}-\d{2}$/.test(a || '') && /^([01]\d|2[0-3]):[0-5]\d$/.test(time || '') && daysOf(a)[leg].includes(date)) {
    return book(plan, a, leg, { date, time, train: /^\w{1,8}$/.test(train || '') ? train : '' });
  }
  throw new Error(`No entiendo: ${args.join(' ')}`);
}

// Two days before the train, from 7:30 every 3 h; if none worked, one last try early the day before (it closes at 17:00).
function confirmSlot(b, now) {
  if (now >= confirmDeadline(b)) return -1;
  const day = isoOf(now);
  const min = now.getHours() * 60 + now.getMinutes();
  if (day === addDays(b.date, -2)) return min < SEARCH_FROM ? -1 : Math.floor((min - SEARCH_FROM) / 180);
  return day === addDays(b.date, -1) && min >= SEARCH_FROM ? 99 : -1;
}

// Every pass: search once a day from 7:30 for the legs that are open and empty, then send Claude for one thing if it is due.
export async function runTrips(plan, { now = new Date(), log = () => {}, open, save, dir = DIR, seats = fetchSeats, notify = addReminder, cmd = '' } = {}) {
  if (!plan.trips) return null;
  const file = path.join(dir, 'runs.json');
  let state = {};
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
  state.confirm = state.confirm || {};
  const keep = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(state)); };
  const today = isoOf(now);
  let cur = plan;
  const change = async (fn) => { cur = fn(cur); await save(fn); };
  const say = (title, body) => notify(title, body, new Date(now.getTime() + 60000)).catch((e) => log(`viajes: ${e.message}`));
  const route = (leg) => (leg === 'out' ? `${tripsOf(cur).fromName} → ${tripsOf(cur).toName}` : `${tripsOf(cur).toName} → ${tripsOf(cur).fromName}`);

  // 1. search
  if (now.getHours() * 60 + now.getMinutes() >= SEARCH_FROM && state.searched !== today && now.getTime() - (state.searchTry || 0) > 1800000) {
    state.searchTry = now.getTime(); keep();
    const trips = tripsOf(cur);
    const open30 = weekends(trips, today).flatMap((fri) => ['out', 'back'].map((leg) => ({ fri, leg })))
      .filter(({ fri, leg }) => !weekendPlan(trips, fri).off && daysOf(fri)[leg].some((d) => d >= today && addDays(d, -OPEN_DAYS) <= today));
    const empty = open30.filter(({ fri, leg }) => { const b = bookedLeg(trips, fri, leg); return !b || b.planned; });
    if (empty.length) {
      const free = await seats(trips); // fails: tried again in half an hour
      for (const { fri, leg } of empty) {
        const id = `${fri}_${leg}`;
        const b = bookedLeg(tripsOf(cur), fri, leg);
        if (b) { // a found train that is gone goes back to searching
          if (free[leg].some((t) => t.date === b.date && t.time === b.time)) continue;
          await change((p) => release(p, id, today));
          log(`viajes: ${id} sin plaza, vuelve a buscar`);
        }
        const best = options(leg, fri, free, weekendPlan(tripsOf(cur), fri).hours).find((t) => t.date >= today && !skipped(tripsOf(cur), id, t, today));
        if (!best) continue;
        await change((p) => (bookedLeg(tripsOf(p), fri, leg) ? p : book(p, fri, leg, best, today, true)));
        await say(`Tren encontrado: ${route(leg)} · ${dayLabel(best.date)} ${best.time}`, 'Claude va a reservarlo en tu Chrome.');
        log(`viajes: encontrado ${id} ${best.date} ${best.time}`);
      }
    }
    state.searched = today; keep();
  }

  // 2. one mission: what was asked by hand, or else what is due
  const trips = tripsOf(cur);
  let job = null;
  const ask = trips.now;
  if (ask && ask.at !== state.asked && now.getTime() - ask.at < NOW_VALID_MS) {
    const b = bookedLeg(trips, ask.weekend, ask.leg);
    job = !b ? { kind: 'search', weekend: ask.weekend, leg: ask.leg } : b.planned ? { kind: 'book', train: b } : !b.confirmed ? { kind: 'confirm', train: b } : null;
    state.asked = ask.at; keep();
  }
  if (!job && now.getTime() - (state.last || 0) < GAP_MS) return null;
  if (!job) for (const b of trips.booked) {
    if (b.planned || b.confirmed || weekendPlan(trips, b.weekend).off) continue;
    const slot = confirmSlot(b, now);
    if (slot >= 0 && state.confirm[b.id] !== `${b.date} ${slot}`) { job = { kind: 'confirm', train: b }; state.confirm[b.id] = `${b.date} ${slot}`; break; }
    if (slot === 99 && state.warned !== b.id) { state.warned = b.id; keep(); await say(`Confirma tú: ${route(b.leg)} · ${dayLabel(b.date)} ${b.time}`, 'Claude sigue sin confirmarlo. El plazo acaba hoy a las 17:00.'); }
  }
  if (!job) {
    for (const b of trips.booked) {
      if (!b.planned || b.date < today || weekendPlan(trips, b.weekend).off || now.getTime() - (b.lastTry || 0) < RETRY_MS) continue;
      if ((b.tries || 0) >= TRIES) {
        await change((p) => release(p, b.id, today));
        await say(`No pude reservar: ${route(b.leg)} · ${dayLabel(b.date)} ${b.time}`, `Fallaron ${TRIES} intentos. Vuelvo a buscar. Si quieres ese tren, resérvalo tú.`);
        log(`viajes: ${b.id} falló ${TRIES} veces`);
        continue;
      }
      job = { kind: 'book', train: b };
      break;
    }
  }
  if (!job) return null;
  fs.mkdirSync(dir, { recursive: true });
  const prompt = path.join(dir, 'mision.txt');
  fs.writeFileSync(prompt, mission(trips, job, cmd), { mode: 0o600 });
  await open(prompt);
  if (job.kind === 'book') await change((p) => countTry(p, job.train.id, now.getTime()));
  state.last = now.getTime(); keep();
  log(`viajes: Claude llamado para ${{ book: 'reservar', confirm: 'confirmar', search: 'buscar y reservar' }[job.kind]} ${job.train ? job.train.id : `${job.weekend}_${job.leg}`}`);
  return job;
}

// A rehearsal the user starts by hand: it checks Claude reaches SNCF and the page, and books nothing.
export async function rehearse(open, dir = DIR) {
  fs.mkdirSync(dir, { recursive: true });
  const prompt = path.join(dir, 'prueba.txt');
  fs.writeFileSync(prompt, `PRUEBA de viajes. Usa Chrome: abre solo ${BOOK_URL}. No reserves, confirmes ni cambies nada. Dime en una línea si tengo la sesión iniciada.`, { mode: 0o600 });
  await open(prompt);
}
