// What could be better: overlaps, rules, gaps.
import { reviewAgenda } from '../../src/lib/agendaReview.js';

const check = (name, ok) => console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
const it = (id, day, at, extra = {}) => ({ id, area: 'm', day, at, dur: 60, text: id, done: false, ...extra });
const plan = { areas: [{ id: 'm', name: 'Life' }], items: [
  it('uno', '2026-12-16', 600), it('dos', '2026-12-16', 630),
  it('comida', '2026-12-16', 780), it('tarde', '2026-12-16', 23 * 60),
  it('robot', '2026-12-16', 600, { iris: { launch: true } }),
  it('viejo', '2026-12-01', 600)
] };
const out = reviewAgenda(plan, { now: new Date(2026, 11, 15, 9, 0) });
const part = (title) => out.split('\n\n').find((p) => p.trimStart().startsWith(title)) || '';
check('one overlap, the automatic block does not count', part('CHOQUES').includes('CHOQUES (1)') && !out.includes('robot'));
check('lunch and late hour are against the rules', part('CONTRA').includes('comida (Almuerzo)') && part('CONTRA').includes('tus horas despierto'));
check('gaps of today start from now', /HUECOS LIBRES\n[^\n]*: 09:00–13:00/.test(part('HUECOS')));
check('overdue listed', part('ATRASADO').includes('ATRASADO (1)') && part('ATRASADO').includes('viejo'));
