// Recurring blocks die in their own week, the electricity rule on red/white days, and automatic blocks.
import { runGenerators } from '../../src/lib/scheduler/generate.js';
import { rollover } from '../../src/lib/scheduler/rollover.js';
import { buildEngineInput } from '../../src/lib/scheduler/config.js';
import { applyOffPeak, usesPower, looksPowered } from '../../src/lib/offPeak.js';
import { nowNext } from '../../src/lib/mando.js';

const check = (name, ok) => console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
const areas = [{ id: 'life', name: 'Life', c: 0 }];
const gym = { id: 'g', name: 'GYM', area: 'life', perWeek: 3, on: true, dur: 60, prefer: [] };
const block = (day, extra = {}) => ({ id: `hb:g:${day}`, area: 'life', text: 'GYM', done: false, day, at: 1140, dur: 60, gen: 'hb:g', ...extra });
const base = (items, extra = {}) => ({ areas, items, scheduler: { habits: [gym], profile: { window: { from: '08:00', to: '23:00' }, open: [true, true, true, true, true, true, true] }, ...extra } });

// Monday 14 Dec 2026: Friday's and Sunday's gym of last week were not done
const monday = '2026-12-14';
const r = rollover(base([block('2026-12-11'), block('2026-12-13')]), monday, { nowMin: 0 });
const week = r.plan.items.filter((i) => i.gen === 'hb:g');
check('what was not done last week is gone', !week.some((i) => i.day < monday));
check('this week has exactly its three', week.length === 3 && week.every((i) => i.day >= monday && i.day <= '2026-12-20'));
check('nothing of it is moved as overdue work', r.summary.moves.length === 0);
const late = runGenerators(base([block('2026-12-14')]), '2026-12-19', { nowMin: 0 }).plan.items.filter((i) => i.gen === 'hb:g');
check('late in the week only what still fits, never into the next', late.every((i) => i.day >= '2026-12-19' && i.day <= '2026-12-20') && late.length === 2);

const action = (id, day) => ({ id, area: 'life', text: 'Gym', done: false, day, at: 930, dur: 45, goalAction: 'a' });
const g = runGenerators({ areas, items: [action('old', '2026-12-11'), action('now', '2026-12-15')] }, monday).plan.items;
check('a weekly action of a finished week is removed', g.length === 1 && g[0].id === 'now');
check('a weekly action cannot leave its week', buildEngineInput({ areas, items: [action('x', '2026-12-14')] }, '2026-12-16').tasks[0].dl === '2026-12-20');

// electricity
check('knows what uses power', ['Lavadora (ropa)', 'Lavar sábanas', 'poner el lavavajillas'].every(looksPowered) && !looksPowered('Limpiar la casa') && !looksPowered('Lavar el carro'));
const wash = (id, day, at) => ({ id, area: 'life', text: 'Lavadora', done: false, day, at, dur: 30 });
const now = new Date('2026-12-14T09:00:00');
const tempo = { '2026-12-14': 'rojo', '2026-12-15': 'blanco' };
const off = (items, t = tempo) => applyOffPeak({ areas, items, tempo: t }, now);
const one = off([wash('w', '2026-12-14', 900)]).items[0];
check('red day: to 22:00 the same day', one.day === '2026-12-14' && one.at === 1320);
const busy = off([wash('w', '2026-12-14', 900), { id: 'b', area: 'life', text: 'cena', done: false, day: '2026-12-14', at: 1320, dur: 60 }]).items[0];
check('22:00 taken: the next day, at night because it is white', busy.day === '2026-12-15' && busy.at === 1320);
check('blue day: it stays', off([wash('w', '2026-12-14', 900)], { '2026-12-14': 'azul' }).items[0].at === 900);
check('further than tomorrow is left alone', off([wash('w', '2026-12-16', 900)], { ...tempo, '2026-12-16': 'rojo' }).items[0].at === 900);
const moved = off([wash('w', '2026-12-14', 900)]);
const back = { ...moved, items: [{ ...moved.items[0], at: 900 }] };
check('put back by hand: respected', applyOffPeak(back, now) === back);
check('can be switched off per task', !usesPower({ areas, items: [], scheduler: { attrs: { w: { power: false } } } }, wash('w', monday, 900)));

// automatic blocks
const auto = { id: 'c', area: 'life', text: 'Claude', done: false, day: monday, at: 540, dur: 60, iris: { launch: true, state: 'pending' } };
check('automatic is not my "now"', nowNext({ areas, items: [auto] }, now).current === null);
check('automatic takes none of my time', buildEngineInput({ areas, items: [auto] }, monday).blocks.length === 0);
