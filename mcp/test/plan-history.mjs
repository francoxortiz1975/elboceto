import * as H from '../../src/lib/planHistory.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const it = (id, x = {}) => ({ id, area: 'l', text: id, done: false, day: '2026-12-04', at: 'any', ...x });
const P = { areas: [{ id: 'l', name: 'Life', c: 0 }], hidden: [], items: [it('a'), it('b')] };
const del = (p, id) => ({ ...p, items: p.items.filter((i) => i.id !== id) });
const edit = (p, id, x) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...x } : i)) });
const ids = (p) => p.items.map((i) => i.id).sort().join();

let h = H.createHistory();
let cur = del(P, 'a'); H.record(h, P, cur, 1000);
let e = H.takeUndo(h); cur = H.revert(cur, e);
ok(ids(cur) === 'a,b', 'a task deleted by accident comes back');
e = H.takeRedo(h); cur = H.reapply(cur, e);
ok(ids(cur) === 'b', 'redo deletes it again');
cur = H.revert(cur, H.takeUndo(h));
ok(ids(cur) === 'a,b' && H.takeUndo(h) === null, 'and undo once more brings it back; nothing left to undo after that');

h = H.createHistory(); cur = P;
let n = edit(cur, 'a', { done: true }); H.record(h, cur, n, 1000); cur = n;
n = del(cur, 'b'); H.record(h, cur, n, 1100); cur = n;
cur = H.revert(cur, H.takeUndo(h));
ok(cur.items.find((i) => i.id === 'a').done === true && ids(cur) === 'a,b', 'undo goes one step at a time (the last first)');
cur = H.revert(cur, H.takeUndo(h));
ok(cur.items.find((i) => i.id === 'a').done === false, 'then the one before');

// something arrived from IRIS / another device after the edit: undo must keep it
h = H.createHistory(); n = del(P, 'a'); H.record(h, P, n, 1000);
const later = { ...n, items: [...edit(n, 'b', { text: 'cambiado por IRIS' }).items, it('c')], inbox: [{ id: 'x', text: 'nota', at: 1 }] };
cur = H.revert(later, H.takeUndo(h));
ok(ids(cur) === 'a,b,c' && cur.items.find((i) => i.id === 'b').text === 'cambiado por IRIS' && cur.inbox.length === 1, 'undo reverts only that edit; what arrived meanwhile stays');

// typing is one step; separate actions are separate
h = H.createHistory(); cur = P;
['h', 'ho', 'hol', 'hola'].forEach((t, i) => { const nx = edit(cur, 'a', { text: t }); H.record(h, cur, nx, 1000 + i * 200); cur = nx; });
ok(h.past.length === 1 && H.revert(cur, H.takeUndo(h)).items.find((i) => i.id === 'a').text === 'a', 'the keystrokes of one edit are one undo step');
h = H.createHistory(); n = edit(P, 'a', { text: 'x' }); H.record(h, P, n, 1000); const n2 = edit(n, 'a', { text: 'y' }); H.record(h, n, n2, 9000);
ok(h.past.length === 2, 'edits far apart in time are separate steps');
h = H.createHistory(); n = del(P, 'a'); H.record(h, P, n, 1000); H.record(h, P, n, 1001);
ok(h.past.length === 1, 'the same change reported twice is one step');
h = H.createHistory(); n = del(P, 'a'); H.record(h, P, n, 1000); H.takeUndo(h); H.record(h, P, del(P, 'b'), 3000);
ok(h.future.length === 0, 'a new edit clears redo');
ok(H.record(H.createHistory(), P, P).past.length === 0, 'no change, no step');
// other parts of the plan
const F = { ...P, finance: { rates: {}, cats: [{ id: 'c', name: 'X' }], months: { '2026-12': { items: [{ id: 'g', cat: 'c', label: 'g', amount: 5 }], incomes: [] } }, wish: [] } };
const F2 = { ...F, finance: { ...F.finance, months: { '2026-12': { items: [], incomes: [] } } } };
h = H.createHistory(); H.record(h, F, F2, 1000);
ok(H.revert(F2, H.takeUndo(h)).finance.months['2026-12'].items.length === 1, 'a deleted expense comes back too');
process.exit(bad ? 1 : 0);
