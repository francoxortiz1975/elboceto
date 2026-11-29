import { medilyftArea, sumayArea, ticketsOverview, contentOverview } from '../../src/lib/panels.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const stack = (id, area, extra = {}, buildExtra = {}) => [{ id, area, text: `T ${id}`, done: false, day: '2026-11-30', at: 'any', dev: { s: id, r: 'build' }, ...buildExtra, ...extra }];
const plan = {
  areas: [{ id: 'm', name: 'MediLyft', c: 4 }, { id: 's', name: 'Sumay Club', c: 2 }, { id: 'l', name: 'Life', c: 0 }],
  stacks: { r1: { kind: 'reel', reels: { a: { short: 'Hook A' } } }, st1: { kind: 'story', reels: { b: { title: 'Story B' } } } },
  items: [
    ...stack('p1', 'm'),                                                                                  // pending
    ...stack('d1', 'm', { done: true }),                                                                  // done, waiting for review
    ...stack('v1', 'm', { done: true, dev: { s: 'v1', r: 'build', v: true } }),                           // validated, nothing to push (no autostart)
    ...stack('r1x', 'm', { iris: { launch: true, state: 'launched' } }),                                  // running
    ...stack('x1', 'm', { done: true, dev: { s: 'x1', r: 'build', v: true, deployed: true }, iris: { launch: true, state: 'launched' } }), // in main
    ...stack('mi', 'm', { iris: { launch: true, state: 'missed' } }),                                     // missed
    { id: 'life1', area: 'l', text: 'otra cosa', done: false, day: '2026-11-30', at: 'any' },
    { id: 'r1:reel:a', area: 's', text: 'Reel A', done: false, day: '2026-11-28', at: 'any', stackId: 'r1', reel: 'a' },   // overdue
    { id: 'r1:reel:c', area: 's', text: 'Reel C', done: false, day: '2026-12-01', at: 600, stackId: 'r1', reel: 'a' },
    { id: 'st1:reel:b', area: 's', text: 'Story B', done: false, day: '2026-12-03', at: 'any', stackId: 'st1', reel: 'b' },
    { id: 'r1:reel:z', area: 's', text: 'Reel Z', done: true, day: '2026-11-25', at: 'any', stackId: 'r1', reel: 'a' },       // posted
    { id: 'r1:reel:far', area: 's', text: 'Reel far', done: false, day: '2026-12-20', at: 'any', stackId: 'r1', reel: 'a' }
  ]
};
ok(medilyftArea(plan).id === 'm' && sumayArea(plan).id === 's' && sumayArea({ areas: [] }) === null, 'areas are found by name (Sumay Club matches), or null');
const o = ticketsOverview(plan, 'm');
ok(o.total === 6 && o.counts.pending === 1 && o.counts.active === 1, 'tickets: 6 stacks; one pending, one running');
ok(o.attention.map((r) => r.id).sort().join() === 'd1,mi', 'attention: waiting for review and the missed one');
ok(o.closed.map((r) => r.id).sort().join() === 'v1,x1', 'closed: the one in main and the validated one with nothing left to push');
ok(ticketsOverview(plan, null).total === 0 && ticketsOverview({ areas: [], items: [] }, 'm').total === 0, 'no area or no tickets: empty, nothing breaks');
ok(!ticketsOverview(plan, 'm').attention.some((r) => r.id === 'life1'), 'other areas are never mixed in');
const c = contentOverview(plan, '2026-11-29', 's');
ok(c.total === 5 && c.posted === 1 && c.pending === 4, 'content: 5 pieces, 1 posted, 4 pending');
ok(c.overdue.map((p) => p.name).join() === 'Hook A' && c.overdue.length === 1, 'content: one overdue piece, named from its reel');
ok(c.next.map((p) => p.id).join() === 'r1:reel:c,st1:reel:b,r1:reel:far', 'content: next pieces in date order, overdue left out');
ok(c.weekTotal === 2 && c.weekPosted === 0, 'content: this week = today..+6 (the overdue and the far one are outside)');
ok(c.kinds.reel === 3 && c.kinds.story === 1 && c.next[1].kind === 'story' && c.next[1].name === 'Story B', 'content: counts by kind, story named from its title');
ok(contentOverview({ areas: [], items: [] }, '2026-11-29', null).total === 0, 'content: empty plan');
process.exit(bad ? 1 : 0);
