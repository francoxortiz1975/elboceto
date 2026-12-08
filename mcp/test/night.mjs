import { quota, bringForward, nightQueue, setNightMode, nightModeOf } from '../../src/lib/nightPlan.js';
import { weekBrief, todayStatus } from '../../src/lib/weekBrief.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const NOW = new Date(2026, 11, 11, 0, 30); // Friday 00:30
const mac = (weekPct, resetDay, sessionPct = 10, t = NOW) => ({ t: t.toISOString(), usage: { week: { pct: weekPct, reset: { mon: 11, d: resetDay, min: 120 } }, session: { pct: sessionPct, reset: { mon: 11, d: 11, min: 300 } } } });
const start = new Date(2026, 11, 10, 2, 5); // right after a weekly reset: 7 days left
const at = (pct, mode) => quota({ mac: mac(pct, 17, 10, start) }, mode, start).ok;
ok(at(69, 'agresivo') && !at(71, 'agresivo') && at(49, 'normal') && !at(51, 'normal') && at(29, 'suave') && !at(31, 'suave'), 'at the start of the week the modes are 70 / 50 / 30');
ok(quota({ mac: mac(80, 12) }, 'suave', NOW).ok, 'with one day left the same mode lets more be used');
ok(!quota({ mac: mac(10, 17, 90) }, 'normal', NOW).ok && !quota({}, 'normal', NOW).ok && !quota({ mac: mac(10, 17) }, 'off', NOW).ok && !quota({ mac: mac(10, 17, 10, new Date(2026, 11, 10, 20, 0)) }, 'normal', NOW).ok, 'a full window, no reading, an old reading or off: no');
const run = (id, day, atMin, extra = {}) => ({ id, area: 'm', text: id, done: false, day, at: atMin, dur: 30, iris: { launch: true, state: 'pending' }, ...extra });
const plan = { areas: [{ id: 'm', name: 'MediLyft', c: 1 }], nightMode: 'normal', mac: mac(10, 17), items: [run('late', '2026-12-14', 1380), run('first', '2026-12-12', 1380), run('noon', '2026-12-12', 720), run('push', '2026-12-12', 1380, { deploy: { stack: 'x' } })] };
ok(nightQueue(plan, NOW).map((i) => i.id).join() === 'first,late', 'only queued night work, never pushes or daytime blocks');
const out = bringForward(plan, NOW);
ok(out.moved.id === 'first' && out.plan.items[1].day === '2026-12-11' && out.plan.items[1].at === 30 && out.plan.nightLast === '2026-12-11', 'the first one is brought to now');
ok(bringForward(out.plan, NOW).moved === null && bringForward(plan, new Date(2026, 11, 11, 3, 0)).moved === null && bringForward(setNightMode(plan, 'off'), NOW).moved === null, 'once a night, not after 02:30, not when off');
const tonight = { ...plan, items: [run('eve', '2026-12-11', 1380)] };
ok(bringForward(tonight, NOW).moved.id === 'eve', "tonight's 23:00 work can run at 00:30 instead of waiting all day");
ok(bringForward({ ...plan, items: [...plan.items, run('due', '2026-12-11', 60)] }, NOW).moved === null, 'nothing is added when something is already due in these hours');
ok(nightModeOf({ nightMode: 'x' }) === 'off' && nightModeOf({}) === 'off', 'off unless chosen');
const w = {
  areas: [{ id: 's', name: 'School', c: 1 }, { id: 'l', name: 'Life', c: 0 }],
  items: [
    { id: 'c', area: 's', kind: 'meeting', src: 'captura del horario', text: 'Cours', day: '2026-12-07', at: 600, dur: 120, done: false },
    { id: 'g', area: 'l', text: 'GYM', day: '2026-12-09', at: 1080, dur: 60, done: false },
    { id: 't', area: 'l', text: 'Tren a Grenoble', day: '2026-12-12', at: 600, dur: 60, done: false },
    { id: 'p', area: 'l', text: 'old', day: '2026-12-01', at: 600, dur: 480, done: true }
  ], savings: [{ id: '1', date: '2026-12-01', amount: 800 }], savingsTarget: 1000
};
const text = weekBrief(w, { now: new Date(2026, 11, 8, 9, 0) });
ok(/más tranquila/.test(text) && /Clases: lun · sin clase: mar, mié, jue, vie/.test(text) && /GYM mié 9 dic 18:00/.test(text) && /Tren a Grenoble/.test(text) && /800 € de 1000 € \(faltan 200 €\)/.test(text), 'the week brief says load, classes, sport, trips and savings');
const eve = todayStatus({ areas: w.areas, items: [{ id: 'a', area: 'l', text: 'GYM', day: '2026-12-08', at: 1140, dur: 60, done: false }, { id: 'b', area: 'l', text: 'Kpi', day: '2026-12-08', at: 1410, dur: 30, done: false }] }, new Date(2026, 11, 8, 23, 44));
ok(/AHORA son las 23:44/.test(eve) && /sin marcar \(está atrasado; pregunta si se hizo\): GYM 19:00\./.test(eve) && /En marcha ahora: Kpi 23:30/.test(eve) && /por delante hoy: nada\./.test(eve), 'at night, what already went by is not told as still to come');
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
