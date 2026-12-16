// Calls Claude (with Chrome) only on the days each weekend's program says, or to confirm a train. The other days cost nothing:
// the dates are worked out here. The mission names exactly what to do, so Claude does not have to look for it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tripsOf, dueRuns, daysOf, options, fetchSeats, book, confirmLeg, BOOK_URL } from '../../src/lib/trips.js';
import { isoOf, dayLabel } from '../../src/lib/areaPlan.js';

const DIR = path.join(os.homedir(), '.config', 'boceto-mcp', 'viajes');
const HOUR = 8;

// Short and concrete: the Mac already knows the trips, so Claude opens SNCF only, and notes the result with one command.
export function mission(trips, due, seats, cmd) {
  const route = (leg) => (leg === 'out' ? `Paris Gare de Lyon → ${trips.toName}` : `${trips.toName} → Paris Gare de Lyon`);
  const train = (x) => `${dayLabel(x.date)} (${x.date}) ${x.time}${x.train ? ` tren ${x.train}` : ''}`;
  const lines = [`Usa Chrome, solo ${BOOK_URL} (mi sesión ya está iniciada, abono MAX Jeune). No abras otras webs ni leas archivos. Sin preguntarme:`];
  for (const x of due.confirm) lines.push('', `CONFIRMA ${route(x.leg)}, ${train(x)}. Solo si queda confirmado, ejecuta: ${cmd} confirmado ${x.id}`);
  for (const t of due.book) {
    const h = trips.hours;
    const found = seats ? options(t.leg, t.weekend, seats, h) : [];
    const list = [...(t.planned ? [t.planned] : []), ...found.filter((x) => !t.planned || x.date !== t.planned.date || x.time !== t.planned.time)].slice(0, 3);
    const window = t.leg === 'out' ? `entre ${daysOf(t.weekend).out[0]} ${h.outFrom} y ${daysOf(t.weekend).out[1]} ${h.outTo}` : `el ${daysOf(t.weekend).back[0]} entre ${h.backFrom} y ${h.backTo}`;
    lines.push('', `RESERVA uno a 0 €, directo, ${route(t.leg)}, ${window}.`);
    if (list.length) lines.push(`Prueba en este orden: ${list.map(train).join('; ')}. Si ninguno está, el mejor de esa franja.`);
    lines.push(`Si ya tengo una reserva para ese trayecto, no reserves otra. Cuando quede reservado, ejecuta (con la fecha, hora y tren reales): ${cmd} reservado ${t.weekend} ${t.leg} AAAA-MM-DD HH:MM TREN`);
  }
  lines.push('', 'Nunca pagues, canceles ni cambies reservas, ni escribas contraseñas. Ante captcha, sesión cerrada o algo raro, para. Responde en dos líneas.');
  return lines.join('\n');
}

// What Claude runs after booking or confirming, so it does not have to drive the page.
export function note(plan, args) {
  const [what, a, leg, date, time, train] = args;
  if (what === 'confirmado' && tripsOf(plan).booked.some((x) => x.id === a && !x.planned)) return confirmLeg(plan, a);
  if (what === 'reservado' && ['out', 'back'].includes(leg) && /^\d{4}-\d{2}-\d{2}$/.test(a || '') && /^([01]\d|2[0-3]):[0-5]\d$/.test(time || '') && daysOf(a)[leg].includes(date)) {
    return book(plan, a, leg, { date, time, train: /^\w{1,8}$/.test(train || '') ? train : '' });
  }
  throw new Error(`No entiendo: ${args.join(' ')}`);
}

export async function runTrips(plan, { now = new Date(), log = () => {}, open, force = false, dir = DIR, seats = fetchSeats, cmd = '' } = {}) {
  if (!plan.trips || (!force && now.getHours() < HOUR)) return null;
  const file = path.join(dir, 'runs.json');
  let ran = {};
  try { ran = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
  const trips = tripsOf(plan);
  const due = dueRuns(trips, now, ran);
  if (!due.book.length && !due.confirm.length) return null;
  fs.mkdirSync(dir, { recursive: true });
  const prompt = path.join(dir, 'mision.txt');
  const free = due.book.length ? await seats(trips).catch(() => null) : null; // public data; without it the mission still goes
  fs.writeFileSync(prompt, mission(trips, due, free, cmd), { mode: 0o600 });
  await open(prompt);
  for (const t of due.book) ran[`${t.weekend}_${t.leg}`] = t.mark;
  for (const b of due.confirm) ran[`c_${b.id}`] = isoOf(now);
  fs.writeFileSync(file, JSON.stringify(ran));
  log(`viajes: Claude llamado (${due.book.length} por reservar, ${due.confirm.length} por confirmar)`);
  return due;
}

// A rehearsal the user starts by hand: it checks Claude reaches SNCF and the page, and books nothing.
export async function rehearse(open, dir = DIR) {
  fs.mkdirSync(dir, { recursive: true });
  const prompt = path.join(dir, 'prueba.txt');
  fs.writeFileSync(prompt, `PRUEBA de viajes. Usa Chrome: abre solo ${BOOK_URL}. No reserves, confirmes ni cambies nada. Dime en una línea si tengo la sesión iniciada.`, { mode: 0o600 });
  await open(prompt);
}
