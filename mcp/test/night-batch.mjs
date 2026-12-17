import assert from 'node:assert';
import { nightSlotFor } from '../../src/lib/nightBatch.js';

const now = new Date('2026-12-17T12:00:00');
const it = (id, at, extra = {}) => ({ id, area: 'm', day: '2026-12-18', at, dur: 60, done: false, iris: { launch: true, state: 'pending' }, ...extra });
const plan = (...items) => ({ items });
// a daytime block goes to 21:00 of its day
assert.deepStrictEqual(nightSlotFor(plan(it('a', 600)), it('a', 600), now), { day: '2026-12-18', at: 1260 });
// the next one goes right after
const two = plan(it('a', 1260), it('b', 600));
assert.deepStrictEqual(nightSlotFor(two, two.items[1], now), { day: '2026-12-18', at: 1320 });
// with three already, it takes the next night
const four = plan(it('a', 1260), it('b', 1320), it('c', 1380, { dur: 30 }), it('d', 600));
assert.deepStrictEqual(nightSlotFor(four, four.items[3], now), { day: '2026-12-19', at: 1260 });
// untouched: night blocks, padlock, deploys, courses, meetings, another area
for (const x of [it('n', 1300), it('l', 600, { lock: true }), it('d', 600, { deploy: { stack: 'x' } }), it('c', 600, { course: 'k' }), it('m', 600, { kind: 'meeting' })]) assert.strictEqual(nightSlotFor(plan(x), x, now), null);
const other = plan(it('a', 1260, { area: 'z' }), it('b', 600));
assert.deepStrictEqual(nightSlotFor(other, other.items[1], now), { day: '2026-12-18', at: 1260 });
// tonight, once 21:00 has passed, it goes to tomorrow night
const late = new Date('2026-12-18T22:00:00');
assert.deepStrictEqual(nightSlotFor(plan(it('a', 600)), it('a', 600), late), { day: '2026-12-19', at: 1260 });
console.log('ok   automatic blocks stack at night, up to three per area');
