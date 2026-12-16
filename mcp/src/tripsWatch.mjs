// The Mac's part of the trips: reminders in Apple Reminders (they reach the iPhone through iCloud, with the link inside),
// to confirm each booked train. It never books or confirms.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tripsOf, confirmNudges, confirmDeadline, CONFIRM_URL } from '../../src/lib/trips.js';
import { dayLabel } from '../../src/lib/areaPlan.js';

const exec = promisify(execFile);
const LIST = 'FLDSMDFR';
const STATE = path.join(os.homedir(), '.config', 'boceto-mcp', 'viajes.json');

// arguments are passed to the script, never pasted into it
const ADD = `on run argv
  set {listName, theName, theBody, secs} to argv
  tell application "Reminders"
    if not (exists list listName) then make new list with properties {name:listName}
    set due to (current date) + (secs as integer)
    make new reminder at end of list listName with properties {name:theName, body:theBody, remind me date:due}
  end tell
end run`;
const DONE = `on run argv
  set {listName, mark} to argv
  tell application "Reminders"
    if exists list listName then
      set completed of (reminders of list listName whose body contains mark and completed is false) to true
    end if
  end tell
end run`;
export const addReminder = (name, body, when) => exec('osascript', ['-e', ADD, LIST, name, body, String(Math.max(60, Math.round((when - Date.now()) / 1000)))], { timeout: 60000 });
const complete = (mark) => exec('osascript', ['-e', DONE, LIST, mark], { timeout: 60000 });

export async function watchTrips(plan, { now = new Date(), log = () => {}, add = addReminder, done = complete, file = STATE } = {}) {
  if (!plan.trips) return; // nothing until the Viajes page has been used
  let state = { nudged: {} };
  try { state = { ...state, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* first time */ }
  const save = () => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(state)); };
  const trips = tripsOf(plan);
  const route = (leg) => (leg === 'out' ? `${trips.fromName} → ${trips.toName}` : `${trips.toName} → ${trips.fromName}`);
  // confirmations: the three nudges are made as soon as the booking is known, so they ring even with the Mac asleep
  const bought = trips.booked.filter((b) => !b.planned);
  for (const b of bought) {
    const key = `${b.id}:${b.date} ${b.time}`;
    const mark = `[viaje ${b.id}]`;
    if (b.confirmed) { if (state.nudged[key] === 'set') { await done(mark); state.nudged[key] = 'done'; save(); } continue; }
    if (state.nudged[key] || confirmDeadline(b) <= now) continue;
    const body = `Confirmar antes de las 17:00 de la víspera o SNCF anula la plaza.\n${CONFIRM_URL}\n${mark}`;
    const times = confirmNudges(b).filter((t) => t > now);
    for (const t of times.length ? times : [new Date(now.getTime() + 60000)]) await add(`Confirma tu tren ${route(b.leg)} · ${dayLabel(b.date)} ${b.time}`, body, t);
    state.nudged[key] = 'set'; save();
    log(`viajes: recordatorios de confirmación puestos (${key})`);
  }
  // removed bookings: their reminders are ticked off
  for (const [key, v] of Object.entries(state.nudged)) {
    if (v === 'set' && !bought.some((b) => `${b.id}:${b.date} ${b.time}` === key)) { await done(`[viaje ${key.split(':')[0]}]`); delete state.nudged[key]; save(); }
  }
}
