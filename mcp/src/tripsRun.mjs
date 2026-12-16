// Calls Claude (with Chrome) only on the days each weekend's program says, or to confirm a train. The other days cost nothing:
// the dates are worked out here. The mission names exactly what to do, so Claude does not have to look for it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tripsOf, dueRuns, daysOf, BOOK_URL } from '../../src/lib/trips.js';
import { isoOf, dayLabel } from '../../src/lib/areaPlan.js';

const DIR = path.join(os.homedir(), '.config', 'boceto-mcp', 'viajes');
const HOUR = 8;

export function mission(trips, due) {
  const route = (leg) => (leg === 'out' ? `Paris (Gare de Lyon) → ${trips.toName}` : `${trips.toName} → Paris (Gare de Lyon)`);
  const lines = [`Misión de viajes. Usa Chrome: ${BOOK_URL} (SNCF Connect, con mi abono MAX Jeune) y https://elboceto.vercel.app/viajes.`];
  if (due.confirm.length) {
    lines.push('', 'CONFIRMAR (sin preguntarme):');
    for (const b of due.confirm) lines.push(`- ${route(b.leg)}, ${dayLabel(b.date)} (${b.date}) a las ${b.time}${b.train ? `, tren ${b.train}` : ''}. Solo si SNCF lo muestra confirmado, en /viajes toca "Ya confirmé" en ese trayecto.`);
  }
  if (due.book.length) {
    lines.push('', 'RESERVAR (sin preguntarme, solo directos a 0 €, uno por trayecto):');
    for (const t of due.book) {
      const days = daysOf(t.weekend)[t.leg].map((d) => `${dayLabel(d)} (${d})`).join(' o ');
      const h = trips.hours;
      const order = t.leg === 'out' ? `solo salidas entre el viernes ${h.outFrom} y el sábado ${h.outTo}; prioridad: sábado por la mañana, luego viernes noche, luego sábado mediodía` : `solo salidas entre las ${h.backFrom} y las ${h.backTo}; prioridad: tarde, luego mañana, luego noche`;
      const wanted = t.planned ? ` Quiero el de las ${t.planned.time} del ${t.planned.date}${t.planned.train ? ` (tren ${t.planned.train})` : ''}; aunque esté fuera de esas horas; si no tiene plaza a 0 €, sigue las horas y la prioridad.` : '';
      lines.push(`- Finde del ${dayLabel(t.weekend)}, ${t.leg === 'out' ? 'ida' : 'vuelta'}: ${route(t.leg)}, ${days}; ${order}.${wanted}`);
    }
    lines.push('Antes de reservar mira en SNCF que no tenga ya una reserva para ese trayecto. Cuando quede reservado, anótalo en /viajes en ese finde y trayecto ("Lo reservé" o "Anotar uno que ya compré").');
  }
  lines.push('', 'Nunca pagues, canceles ni cambies una reserva. No escribas contraseñas. Si falta una sesión, sale un captcha o algo no coincide, para y dímelo. Termina con un resumen de dos líneas.');
  return lines.join('\n');
}

export async function runTrips(plan, { now = new Date(), log = () => {}, open, force = false, dir = DIR } = {}) {
  if (!plan.trips || (!force && now.getHours() < HOUR)) return null;
  const file = path.join(dir, 'runs.json');
  let ran = {};
  try { ran = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first time */ }
  const trips = tripsOf(plan);
  const due = dueRuns(trips, now, ran);
  if (!due.book.length && !due.confirm.length) return null;
  fs.mkdirSync(dir, { recursive: true });
  const prompt = path.join(dir, 'mision.txt');
  fs.writeFileSync(prompt, mission(trips, due), { mode: 0o600 });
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
  fs.writeFileSync(prompt, `PRUEBA de viajes. Usa Chrome: abre ${BOOK_URL} y https://elboceto.vercel.app/viajes. No reserves, confirmes, cambies ni marques nada. Dime en tres líneas si tengo la sesión iniciada en los dos, cuál es el primer trayecto sin comprar y qué tren a 0 € reservarías.`, { mode: 0o600 });
  await open(prompt);
}
