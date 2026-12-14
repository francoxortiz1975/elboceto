// The 30-day grid: which day and cell each block lands in.
import { monthGrid } from '../../src/lib/monthGrid.js';

const check = (name, ok) => console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
const it = (id, day, extra = {}) => ({ id, area: 'm', day, at: 'any', text: id, done: false, ...extra });
const plan = { hideDone: true, items: [
  it('late', '2026-12-10'), it('oldDone', '2026-12-10', { done: true }), it('done', '2026-12-15', { done: true }),
  it('b', '2026-12-14', { at: 900 }), it('a', '2026-12-14', { at: 600, dev: { r: 'build' } }),
  it('last', '2027-01-12'), it('beyond', '2027-01-13'), it('later', 'later')
] };
const rows = monthGrid(plan, '2026-12-14');
const ids = (r) => (r.cells.m || []).map((x) => x.id).join();
check('thirty days from today', rows.length === 30 && rows[29].day === '2027-01-12');
check('timed first in order, leftovers of earlier days today', ids(rows[0]) === 'a,b,late');
check('done hidden, later and past the window left out', ids(rows[1]) === '' && ids(rows[29]) === 'last' && rows.reduce((s, r) => s + r.total, 0) === 4);
check('development counted', rows[0].dev === 1 && monthGrid(plan, '2026-12-14', { devOnly: true })[0].total === 1);
check('done shown when not hidden', monthGrid({ ...plan, hideDone: false }, '2026-12-14')[1].total === 1);
