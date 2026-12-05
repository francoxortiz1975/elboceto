import { mergePlans } from '../../src/lib/areaPlanMerge.js';
import { savePlan, wipedBy } from '../../src/lib/areaPlanSyncCore.js';
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const it = (id, extra = {}) => ({ id, area: 'l', text: id, done: false, day: '2026-11-18', at: 'any', ...extra });
const note = (id, extra = {}) => ({ id, t: `2026-11-17T23:${id.slice(1).padStart(2, '0')}:00Z`, area: 'l', dir: 'to_area', kind: 'note', text: id, from: 'hub', read: false, ...extra });
const P0 = { areas: [{ id: 'l', name: 'Loginet', c: 5 }], hidden: [], items: [it('a'), it('b'), it('c'), it('d'), it('e')], scheduler: { habits: [], history: [] } };

// the situation from the phone: the app kept an old copy while the MCP wrote notes and ticked a block
const cloud = { ...P0, items: P0.items.map((x) => (x.id === 'a' ? { ...x, done: true } : x)), iris: { notes: [note('n1'), note('n2'), note('n3', { dir: 'to_hub', kind: 'report', from: 'area' })] } };
const local = { ...P0, items: P0.items.map((x) => (x.id === 'b' ? { ...x, day: '2026-11-20', at: 1260, dur: 60 } : x)) };
let m = mergePlans(P0, local, cloud);
ok(m.iris.notes.length === 3, 'the notes the MCP wrote are kept');
ok(m.items.find((x) => x.id === 'a').done === true, 'the block the MCP ticked stays ticked');
ok(m.items.find((x) => x.id === 'b').day === '2026-11-20', 'and the edit made in the app is kept too');
ok(m.items.length === 5 && m.areas.length === 1, 'nothing duplicated');

// both sides changed the same thing: the device in the user's hands wins
m = mergePlans(P0, { ...P0, items: P0.items.map((x) => (x.id === 'a' ? { ...x, text: 'local' } : x)) }, { ...P0, items: P0.items.map((x) => (x.id === 'a' ? { ...x, text: 'cloud' } : x)) });
ok(m.items.find((x) => x.id === 'a').text === 'local', 'same block edited on both sides: local wins');
// additions and deletions
m = mergePlans(P0, { ...P0, items: [...P0.items.filter((x) => x.id !== 'd'), it('new-local')] }, { ...P0, items: [...P0.items.filter((x) => x.id !== 'c'), it('new-cloud')] });
const ids = m.items.map((x) => x.id).sort().join(',');
ok(ids === 'a,b,e,new-cloud,new-local', 'additions from both sides are kept; a block deleted on one side (unchanged on the other) stays deleted');
m = mergePlans(P0, { ...P0, items: P0.items.filter((x) => x.id !== 'e') }, { ...P0, items: P0.items.map((x) => (x.id === 'e' ? { ...x, done: true } : x)) });
ok(m.items.some((x) => x.id === 'e' && x.done), 'deleted here but ticked in the cloud: it is kept (never lose work silently)');
// notes: read is sticky, union by id
m = mergePlans(P0, { ...P0, iris: { notes: [note('n1', { read: false }), note('n9')] } }, { ...P0, iris: { notes: [note('n1', { read: true })] } });
ok(m.iris.notes.length === 2 && m.iris.notes.find((n) => n.id === 'n1').read === true, 'a note read on one side is read after the merge');
// scheduler: history united, lastRollover the most recent, settings by who changed them
const h = (t, id) => ({ t, kind: 'apply', id });
m = mergePlans({ ...P0, scheduler: { habits: [], history: [], areaRules: {} } },
  { ...P0, scheduler: { habits: [{ id: 'g' }], history: [h('2026-11-17T10:00:00Z', 'x')], areaRules: {}, lastRollover: { day: '2026-11-17', t: 'a' } } },
  { ...P0, scheduler: { habits: [], history: [h('2026-11-17T10:00:00Z', 'x'), h('2026-11-17T11:00:00Z', 'y')], areaRules: { l: { from: '21:00' } }, lastRollover: { day: '2026-11-18', t: 'b' } } });
ok(m.scheduler.history.length === 2, 'history is united without duplicates');
ok(m.scheduler.lastRollover.day === '2026-11-18', 'lastRollover keeps the most recent run');
ok(m.scheduler.habits.length === 1 && m.scheduler.areaRules.l.from === '21:00', 'settings: what only the app changed (habits) and what only the cloud changed (area rules) both survive');
ok(JSON.stringify(mergePlans(P0, cloud, cloud)) === JSON.stringify(cloud), 'merging identical copies changes nothing');
// first sync of a device (no base): nothing from either side is lost
m = mergePlans(null, { ...P0, items: [it('only-local')] }, { ...P0, items: [it('only-cloud')], iris: { notes: [note('n1')] } });
ok(m.items.length === 2 && m.iris.notes.length === 1, 'first sync (no common ancestor): items from both sides and the notes are kept');

// a fake cloud row with a version, written by two parties
const mkCloud = (plan) => { const c = { plan, v: 1 }; return {
  c,
  api: {
    push: async (p, expected) => { if (expected && expected !== `v${c.v}`) return { ok: false, conflict: true }; c.plan = p; c.v += 1; return { ok: true, updatedAt: `v${c.v}` }; },
    pull: async () => ({ plan: c.plan, updatedAt: `v${c.v}` })
  },
  mcpWrite: (fn) => { c.plan = fn(c.plan); c.v += 1; }
}; };
{
  const f = mkCloud(P0);                                   // app and cloud agree at v1
  f.mcpWrite((p) => ({ ...p, iris: { notes: [note('n1'), note('n2')] }, items: p.items.map((x) => (x.id === 'a' ? { ...x, done: true } : x)) })); // the MCP writes (v2)
  const edited = { ...P0, items: P0.items.map((x) => (x.id === 'c' ? { ...x, text: 'editado en la app' } : x)) };
  let r = await savePlan({ plan: edited, expected: 'v1', base: P0, api: f.api });
  ok(r.status === 'merged' && f.c.v === 2, 'the app saves with an old copy: it is NOT written over the cloud; it gets a merge instead');
  ok(r.plan.iris.notes.length === 2 && r.plan.items.find((x) => x.id === 'a').done && r.plan.items.find((x) => x.id === 'c').text === 'editado en la app', 'the merge has the MCP notes, the ticked block and the app edit');
  r = await savePlan({ plan: r.plan, expected: r.cloudUpdatedAt, base: P0, api: f.api });
  ok(r.status === 'pushed' && f.c.plan.iris.notes.length === 2 && f.c.plan.items.find((x) => x.id === 'c').text === 'editado en la app', 'saving the merge succeeds and the cloud ends with everything');
}
{
  const f = mkCloud(P0);
  let r = await savePlan({ plan: P0, expected: 'v1', base: P0, api: f.api });
  ok(r.status === 'pushed', 'no conflict: a plain save');
  const gone = { c: { plan: null, v: 1 }, api: { push: async (p, e) => (e ? { ok: false, conflict: true } : { ok: true, updatedAt: 'v2' }), pull: async () => null } };
  r = await savePlan({ plan: P0, expected: 'v1', base: P0, api: gone.api });
  ok(r.status === 'pushed', 'the cloud row is gone: it is created again, nothing is lost');
}

// a new device (never synced) with a starter plan must not overwrite the real one
const FULL = { ...P0, items: Array.from({ length: 40 }, (_, i) => it(`r${i}`)), school: { courses: [{ id: 'c1', name: 'POO', grades: [], deadlines: [], parts: [] }] } };
const STARTER = { ...P0, items: [it('s1'), it('s2')] };
{
  const f = mkCloud(FULL);
  const r = await savePlan({ plan: STARTER, expected: null, base: null, api: f.api });
  ok(r.status === 'adopt' && f.c.v === 1 && f.c.plan.items.length === 40 && r.plan.items.length === 40, 'a new device takes the cloud plan and writes nothing');
}
{
  const f = mkCloud({ ...STARTER, mac: { t: 'now' } });
  let r = await savePlan({ plan: FULL, expected: 'v0', base: FULL, api: f.api });
  ok(r.status === 'merged' && r.plan.items.length === 40 && r.plan.school && r.plan.mac.t === 'now', 'a damaged cloud copy does not delete what this device has');
  r = await savePlan({ plan: r.plan, expected: r.cloudUpdatedAt, base: r.cloudPlan, api: f.api });
  ok(r.status === 'pushed' && f.c.plan.items.length === 40 && !!f.c.plan.school, 'and it puts everything back');
}
ok(!wipedBy(FULL, { ...FULL, items: FULL.items.slice(0, 5) }) && !wipedBy(STARTER, FULL) && wipedBy(FULL, STARTER), 'only a copy without school and most blocks counts as damaged');

// ── finance, inbox and widget colors merge line by line (the phone and IRIS both write them) ──
const fl = (id, extra = {}) => ({ id, cat: 'c1', label: id, amount: 10, ...extra });
const FB = { areas: [], items: [], finance: { rates: { USD: 0.86 }, cats: [{ id: 'c1', name: 'Comida', icon: 'utensils', kind: 'expense' }], months: { '2026-11': { items: [fl('f1'), fl('f2')], incomes: [{ id: 'n1', name: 'Work', amount: 1000, cur: 'EUR' }] } }, wish: [{ id: 'w1', name: 'Teclado', price: 85, icon: 'keyboard' }] }, inbox: [{ id: 'i1', text: 'uno', at: 1 }], ui: { widgets: { 'fin.hero': 'azul' } } };
const withF = (p, fn) => ({ ...p, finance: fn(p.finance) });
const phone = withF(FB, (f) => ({ ...f, months: { '2026-11': { ...f.months['2026-11'], items: [...f.months['2026-11'].items, fl('f-phone', { amount: 7 })] } } }));
const iris = withF(FB, (f) => ({ ...f, months: { '2026-11': { ...f.months['2026-11'], items: [...f.months['2026-11'].items, fl('f-iris', { amount: 12 })], incomes: [...f.months['2026-11'].incomes, { id: 'n2', name: 'MediLyft', amount: 300, cur: 'USD' }] } } }));
m = mergePlans(FB, phone, iris);
ok(m.finance.months['2026-11'].items.map((x) => x.id).sort().join() === 'f-iris,f-phone,f1,f2', 'finance: a line added on the phone and one added by IRIS in the same month both survive');
ok(m.finance.months['2026-11'].incomes.length === 2, 'finance: the income IRIS added is kept');
m = mergePlans(FB, withF(FB, (f) => ({ ...f, months: { '2026-11': { ...f.months['2026-11'], items: f.months['2026-11'].items.filter((x) => x.id !== 'f1') } } })), withF(FB, (f) => ({ ...f, months: { '2026-11': { ...f.months['2026-11'], items: f.months['2026-11'].items.map((x) => (x.id === 'f2' ? { ...x, amount: 99 } : x)) } } })));
ok(m.finance.months['2026-11'].items.length === 1 && m.finance.months['2026-11'].items[0].amount === 99, 'finance: delete on one side and edit of another line on the other side both apply');
m = mergePlans(FB, withF(FB, (f) => ({ ...f, cats: [], months: { '2026-11': { items: [], incomes: f.months['2026-11'].incomes } } })), withF(FB, (f) => f));
ok(m.finance.cats.length === 0 && m.finance.months['2026-11'].items.length === 0, 'finance: a category deleted on the phone (with its lines) stays deleted');
m = mergePlans(FB, withF(FB, (f) => ({ ...f, rates: { USD: 0.9 } })), withF(FB, (f) => ({ ...f, wish: [...f.wish, { id: 'w2', name: 'Mochila', price: 70, icon: 'backpack' }] })));
ok(m.finance.rates.USD === 0.9 && m.finance.wish.length === 2, 'finance: a rate changed here and a wish added in the cloud are both kept');
m = mergePlans(FB, withF(FB, (f) => ({ ...f, months: { ...f.months, '2026-12': { items: [fl('d1')], incomes: [] } } })), withF(FB, (f) => ({ ...f, months: { ...f.months, '2027-01': { items: [fl('e1')], incomes: [] } } })));
ok(Object.keys(m.finance.months).sort().join() === '2026-11,2026-12,2027-01', 'finance: new months from both sides are kept');
m = mergePlans(FB, { ...FB, inbox: [...FB.inbox, { id: 'i-phone', text: 'x', at: 2 }] }, { ...FB, inbox: [...FB.inbox, { id: 'i-iris', text: 'y', at: 3 }] });
ok(m.inbox.map((x) => x.id).sort().join() === 'i-iris,i-phone,i1', 'inbox: a note written on the phone and one by IRIS both survive');
m = mergePlans(FB, { ...FB, inbox: [] }, { ...FB, inbox: [{ id: 'i1', text: 'uno', at: 1 }] });
ok(m.inbox.length === 0, 'inbox: a note placed (removed) on one side stays gone');
m = mergePlans(FB, { ...FB, ui: { widgets: { 'fin.hero': 'verde' } } }, { ...FB, ui: { widgets: { 'fin.hero': 'azul', 'fin.gastado': 'rojo' } } });
ok(m.ui.widgets['fin.hero'] === 'verde' && m.ui.widgets['fin.gastado'] === 'rojo', 'widget colors: each widget merges on its own');
m = mergePlans({ areas: [], items: [] }, { areas: [], items: [] , finance: FB.finance }, { areas: [], items: [] });
ok(m.finance.cats.length === 1 && !('inbox' in m), 'finance created on one side only is kept and nothing extra appears');

// school: a grade added on the phone and another from IRIS in the same course both survive
{
  const sc = (grades) => ({ school: { max: 20, pass: 10, courses: [{ id: 'c1', name: 'SD', coef: 3, grades }] } });
  const g = (id, score) => ({ id, label: id, score, weight: 20 });
  const B = { ...P0, ...sc([g('g1', 10)]) };
  const mm = mergePlans(B, { ...P0, ...sc([g('g1', 10), g('g2', 12)]) }, { ...P0, ...sc([g('g1', 10), g('g3', 15)]) });
  ok(mm.school.courses[0].grades.map((x) => x.id).sort().join() === 'g1,g2,g3', 'school: grades added on both sides are both kept');
  const m2 = mergePlans(B, { ...P0, ...sc([g('g1', 10)]), school: { ...B.school, max: 100, courses: B.school.courses } }, { ...P0, ...sc([g('g1', 10), g('g3', 15)]) });
  ok(m2.school.max === 100 && m2.school.courses[0].grades.length === 2, 'school: the scale changed here and a grade added there both survive');
}

// school deadlines: one added here, another from IRIS in the same course; one deleted on a side
{
  const dl = (id, date = '2026-12-10') => ({ id, label: id, date, kind: 'exam' });
  const sc = (deadlines) => ({ school: { max: 20, pass: 10, courses: [{ id: 'c1', name: 'POO', coef: 1, grades: [], deadlines }] } });
  const B = { ...P0, ...sc([dl('d1'), dl('d2')]) };
  const mm = mergePlans(B, { ...P0, ...sc([dl('d1'), dl('d2'), dl('d3')]) }, { ...P0, ...sc([dl('d1', '2026-12-11'), dl('d2'), dl('d4')]) });
  ok(mm.school.courses[0].deadlines.map((x) => x.id).sort().join() === 'd1,d2,d3,d4', 'school: deadlines added on both sides are both kept');
  ok(mm.school.courses[0].deadlines.find((x) => x.id === 'd1').date === '2026-12-11', 'school: a deadline moved on one side keeps its new date');
  const m3 = mergePlans(B, { ...P0, ...sc([dl('d1')]) }, { ...P0, ...sc([dl('d1'), dl('d2')]) });
  ok(m3.school.courses[0].deadlines.map((x) => x.id).join() === 'd1', 'school: a deadline deleted on one side (untouched on the other) stays deleted');
}

// school parts (the evaluation scheme): both sides add one, both survive
{
  const pt = (id, w = 50) => ({ id, label: id, weight: w });
  const sc = (parts) => ({ school: { max: 20, pass: 10, courses: [{ id: 'c1', name: 'ML', coef: 1, grades: [], parts }] } });
  const B = { ...P0, ...sc([pt('p1')]) };
  const mm = mergePlans(B, { ...P0, ...sc([pt('p1'), pt('p2')]) }, { ...P0, ...sc([pt('p1', 60), pt('p3')]) });
  ok(mm.school.courses[0].parts.map((x) => x.id).sort().join() === 'p1,p2,p3' && mm.school.courses[0].parts.find((x) => x.id === 'p1').weight === 60, 'school: parts added on both sides survive; a reweighted one keeps its new weight');
}

