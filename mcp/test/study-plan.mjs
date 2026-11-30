import * as P from '../../src/lib/studyPlan.js';
import * as S from '../../src/lib/school.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const T = '2026-11-30'; // a Monday
// the rule
ok(P.daysNeeded(100, 5) === 5 && P.daysNeeded(100, 3) === 4 && P.daysNeeded(80, 3) === 4 && P.daysNeeded(70, 3) === 3 && P.daysNeeded(50, 4) === 4 && P.daysNeeded(50, 3) === 3 && P.daysNeeded(40, 3) === 2 && P.daysNeeded(30, 4) === 3 && P.daysNeeded(20, 3) === 1 && P.daysNeeded(20, 5) === 2, 'days: by weight in the course, plus one when the coefficient is over 3');
let p = S.seedCourses({ areas: [{ id: 'school', name: 'School', c: 1 }, { id: 'work', name: 'Work', c: 2 }, { id: 'ml', name: 'MediLyft', c: 4 }], items: [] }).plan;
const c = (code) => S.courseByRef(p, code);
const part = (code, re) => c(code).parts.find((x) => re.test(x.label)).id;
ok(P.weightOf(c('26_S1_POO'), { kind: 'cc' }) === 40 && P.weightOf(c('26_S1_POO'), { kind: 'exam' }) === 60 && P.weightOf(c('26_S1_ML'), { kind: 'exam', part: part('26_S1_ML', /Projet/) }) === 50 && P.weightOf(c('26_S1_SGBD'), { kind: 'cc' }) === 100 && P.weightOf({ parts: [] }, { kind: 'exam' }) === 50, 'the weight: its part, else the parts of that type, else the only part, else 50');

p = S.addDeadline(p, c('26_S1_MARKETING').id, { label: 'CC Marketing', date: '2026-12-11', time: '10:15', kind: 'cc' }, 'mk').plan;
let st = P.studyStatus(p, T, c('26_S1_MARKETING'), c('26_S1_MARKETING').deadlines[0]);
ok(st.need === 3 && st.have === 0 && st.missing === 3, 'status: 50% and coef 3 need 3 days, none yet');
let r = P.propose(p, T, 8 * 60, ['mk']);
ok(r.proposals.length === 3 && r.proposals.map((x) => x.date).join() === '2026-12-06,2026-12-08,2026-12-10', 'backwards from the date: the day before and then every other day');
ok(r.proposals.at(-1).dur === 60 && r.proposals[0].dur === 90, 'the day before is a 60 min review, the rest 90 min');
ok(r.proposals.find((x) => x.date === '2026-12-06').at === 600 && r.proposals.find((x) => x.date === '2026-12-08').at === 18 * 60, 'weekends from 10:00, weekdays from 18:00');
ok(r.proposals[0].text === 'Estudiar MARKETING: sesión 1/3 · CC Marketing' && r.groups[0].placed === 3, 'each session says course, number and for what');

// it never steps on classes, fixed events or other blocks; IRIS runs do not count as busy
let q = { ...p, scheduler: { fixed: [{ id: 'f', days: [0, 1, 2, 3, 4], from: '08:00', to: '19:00', start: '2026-10-01', end: '2027-08-31', cycle: 1, skip: [] }] }, items: [
  { id: 'cl', area: 'school', day: '2026-12-08', at: 19 * 60 + 15, dur: 90, text: 'Clase', kind: 'meeting', done: true },
  { id: 'ir', area: 'ml', day: '2026-12-10', at: 19 * 60 + 15, dur: 60, text: 'IRIS', done: false, iris: { launch: true, state: 'pending' } }
] };
r = P.propose(q, T, 8 * 60, ['mk']);
const on = (d) => r.proposals.find((x) => x.date === d);
ok(on('2026-12-10').at === 19 * 60 + 15, 'after the fixed event ends (19:00 + a short gap); an IRIS run at that time does not block');
ok(!on('2026-12-08') || on('2026-12-08').at + on('2026-12-08').dur <= 22 * 60 && (on('2026-12-08').at >= 19 * 60 + 15 + 105 || on('2026-12-08').at + 90 <= 19 * 60), 'a day with a class: no overlap, or another day instead');
ok(r.proposals.every((x) => !P.overlaps(P.busyOn(q, x.date), x.at, x.dur)), 'no proposal overlaps anything');

// existing sessions count, once per day
const s = (id, day, at, extra = {}) => ({ id, area: 'school', day, at, dur: 90, text: 'Repaso marketing', done: false, course: c('26_S1_MARKETING').id, ...extra });
q = { ...p, items: [s('a', '2026-12-10', 1080), s('b', '2026-12-10', 1200)] };
st = P.studyStatus(q, T, c('26_S1_MARKETING'), c('26_S1_MARKETING').deadlines[0]);
ok(st.have === 1 && st.missing === 2, 'two sessions on one day count as one day');
r = P.propose(q, T, 8 * 60, ['mk']);
ok(r.proposals.length === 2 && !r.proposals.some((x) => x.date === '2026-12-10') && r.proposals[0].text.includes('sesión 2/3'), 'only the missing ones are proposed, never on a day that has one');
q = { ...p, items: [s('a', '2026-12-05', 600, { done: true })] };
ok(P.studyStatus(q, T, c('26_S1_MARKETING'), c('26_S1_MARKETING').deadlines[0]).have === 1, 'a session already done still counts');

// sessions before an earlier test of the same course do not count for the next one
let two = S.addDeadline(p, c('26_S1_MARKETING').id, { label: 'Examen final', date: '2026-12-18', kind: 'exam' }, 'mk2').plan;
two = { ...two, items: [s('a', '2026-12-05', 600), s('b', '2026-12-14', 1080)] };
const mk2 = S.courseByRef(two, '26_S1_MARKETING').deadlines.find((d) => d.id === 'mk2');
ok(P.studyStatus(two, T, S.courseByRef(two, '26_S1_MARKETING'), mk2).have === 1, 'only what comes after the previous test counts');
r = P.propose(two, T, 8 * 60, ['mk2']);
ok(r.proposals.every((x) => x.date >= '2026-12-11'), 'and proposals stay after the previous test');

// the daily cap and priority between courses
let many = p;
['26_S1_SIA1', '26_S1_SAR', '26_S1_SGBD', '26_S1_DROIT'].forEach((code, i) => { many = S.addDeadline(many, S.courseByRef(many, code).id, { label: 'Examen', date: '2026-12-04', kind: 'exam' }, `x${i}`).plan; });
r = P.propose(many, T, 8 * 60, ['x0', 'x1', 'x2', 'x3']);
const per = {}; r.proposals.forEach((x) => { per[x.date] = (per[x.date] || 0) + x.dur; });
ok(Object.values(per).every((m) => m <= 180), 'never more than 3 hours of study in a day');
ok(r.groups.some((g) => g.placed < g.missing), 'when they do not fit it says so instead of piling them up');
const placed = Object.fromEntries(r.groups.map((g) => [g.deadlineId, g.placed]));
ok(placed.x0 >= placed.x3, 'the heaviest one (SI avancés, 100% × 5) goes first over Droit (50% × 3)');
ok(r.proposals.every((x) => !r.proposals.some((y) => y !== x && y.date === x.date && x.at < y.at + y.dur && x.at + x.dur > y.at)), 'proposals do not overlap each other');

// edges
ok(P.propose(p, T, 8 * 60, ['nope']).proposals.length === 0 && P.propose(S.addDeadline(p, c('26_S1_ML').id, { label: 'hoy', date: T }, 'td').plan, T, 600, ['td']).proposals.length === 0, 'unknown ids and a test that is today give nothing');
let tm = S.addDeadline(p, c('26_S1_ML').id, { label: 'mañana', date: '2026-12-01' }, 'tm').plan;
r = P.propose(tm, T, 20 * 60 + 40, ['tm']);
ok(r.proposals.length === 1 ? r.proposals[0].date === T && r.proposals[0].at >= 21 * 60 + 10 : r.groups[0].placed === 0, 'today only from now on');
ok(P.propose(p, T, 8 * 60, ['mk'], { mk: 1 }).proposals.length === 1 && P.propose(p, T, 8 * 60, ['mk'], { mk: 0 }).proposals.length === 0, 'the number of days can be changed by hand');

// creating them adds blocks and touches nothing else
const base = { ...p, items: [s('a', '2026-12-02', 1080)] };
r = P.propose(base, T, 8 * 60, ['mk']);
const done = P.createSessions(base, r.proposals, (() => { let n = 0; return () => `new${n += 1}`; })());
ok(done.items.length === 1 + r.proposals.length && JSON.stringify(done.items[0]) === JSON.stringify(base.items[0]) && done.school === base.school, 'accepting only adds blocks');
const n1 = done.items[1];
ok(n1.area === 'school' && n1.course === S.courseByRef(base, '26_S1_MARKETING').id && n1.src === 'plan de estudio' && !n1.iris && n1.dur > 0 && /Para CC Marketing del 2026-12-11/.test(n1.note), 'new blocks are tied to the course and never open by themselves');
ok(P.studyStatus(done, T, S.courseByRef(done, '26_S1_MARKETING'), S.courseByRef(done, '26_S1_MARKETING').deadlines[0]).missing === 0, 'after accepting, nothing is missing');
ok(P.createSessions(base, [{ date: 'x', at: 10, dur: 30 }]) === base && P.createSessions({ areas: [], items: [] }, r.proposals).items.length === 0, 'invalid sessions or no School area: nothing happens');
process.exit(bad ? 1 : 0);
