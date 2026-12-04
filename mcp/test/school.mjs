import * as S from '../../src/lib/school.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
let p = { areas: [{ id: 'school', name: 'School', c: 1 }], items: [] };
ok(!S.hasSchool(p) && S.schoolOf(p).max === 20 && S.schoolOf(p).pass === 10, 'an empty plan has no courses and the French scale by default');
ok(S.setScale(p, { max: 10, pass: 12 }) === p && S.setScale(p, { max: 0, pass: 0 }) === p, 'an impossible scale is refused');
const q = S.setScale(p, { max: '100', pass: '60' }); ok(S.schoolOf(q).max === 100 && S.schoolOf(q).pass === 60, 'the scale is editable');

ok(S.addCourse(p, { name: ' ' }).id === null && S.addCourse(p, { name: 'X', coef: 0 }).id === null, 'a course needs a name and a positive coefficient');
p = S.addCourse(p, { name: ' Systèmes distribués ', coef: '3' }, 'c1').plan;
p = S.addCourse(p, { name: 'Droit', coef: 2, target: 14 }, 'c2').plan;
ok(S.schoolOf(p).courses.map((c) => c.name).join() === 'Systèmes distribués,Droit' && S.schoolOf(p).courses[1].target === 14, 'courses are added and trimmed; a target is optional');
p = S.editCourse(p, 'c1', { name: 'SD', coef: 4, target: 12 });
ok(S.schoolOf(p).courses[0].name === 'SD' && S.schoolOf(p).courses[0].coef === 4 && S.schoolOf(p).courses[0].target === 12, 'a course is edited');
p = S.editCourse(p, 'c1', { target: '' });
ok(!('target' in S.schoolOf(p).courses[0]), 'clearing the target goes back to the pass mark');

ok(S.addGrade(p, 'nope', { label: 'x', score: 10, weight: 20 }).id === null, 'a grade needs an existing course');
ok(S.addGrade(p, 'c1', { label: 'TP', score: 21, weight: 20 }).id === null && S.addGrade(p, 'c1', { label: 'TP', score: 10, weight: 0 }).id === null && S.addGrade(p, 'c1', { label: '', score: 10, weight: 20 }).id === null, 'a grade above the scale, with no weight or no label is refused');
p = S.addGrade(p, 'c1', { label: 'TP1', score: '14,5', weight: 20 }, 'g1').plan;
p = S.addGrade(p, 'c1', { label: 'Partiel', score: 8, weight: 30 }, 'g2').plan;
let st = S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p));
ok(st.graded === 50 && st.avg === 10.6 && st.banked === 5.3 && st.remaining === 50, 'average over graded work: (14,5·20 + 8·30)/50 = 10,6; 5,3 points banked; 50% to come');
p = S.editCourse(p, 'c1', { target: 12 });
st = S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p));
ok(st.target === 12 && st.needed === 13.4 && st.status === 'open', 'to reach 12 you need (12·100 - 530)/50 = 13,4 on the rest');
ok(st.best === 15.3 && st.worst === 5.3, 'best case (rest perfect) 15,3 and worst case (rest zero) 5,3 bound the final grade');
p = S.editCourse(p, 'c1', { target: 19 });
ok(S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p)).status === 'impossible', 'a target that cannot be reached says so');
p = S.editCourse(p, 'c1', { target: 4 });
ok(S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p)).status === 'secured', 'a target already banked is secured');
p = S.editGrade(p, 'c1', 'g2', { score: 30, weight: 150 });
ok(S.schoolOf(p).courses[0].grades[1].score === 8 && S.schoolOf(p).courses[0].grades[1].weight === 30, 'an invalid edit never overwrites');
p = S.editGrade(p, 'c1', 'g2', { score: 16 });
ok(S.schoolOf(p).courses[0].grades[1].score === 16, 'a grade is edited');
p = S.addGrade(p, 'c1', { label: 'Final', score: 12, weight: 50 }, 'g3').plan;
st = S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p));
ok(st.status === 'closed' && st.final === 13.7 && st.remaining === 0, 'when everything is graded the final grade is fixed: (290+480+600)/100 = 13,7');

// overall average weighted by coefficient, only courses with grades
p = S.addCourse(p, { name: 'Vacío', coef: 5 }, 'c3').plan;
let o = S.overall(p);
ok(o.avg === 13.7 + 0 || o.avg === S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p)).avg, 'courses without grades do not drag the overall down');
p = S.addGrade(p, 'c2', { label: 'Oral', score: 10, weight: 100 }, 'g9').plan;
o = S.overall(p);
const a1 = S.courseStats(S.schoolOf(p).courses[0], S.schoolOf(p)).avg;
ok(o.avg === Math.round((a1 * 4 + 10 * 2) / 6 * 100) / 100 && o.graded === 2 && o.courses === 3, 'overall = average weighted by coefficient (4 and 2)');
p = S.deleteGrade(p, 'c2', 'g9');
ok(S.schoolOf(p).courses[1].grades.length === 0, 'a grade is deleted');
p = S.deleteCourse(p, 'c1');
ok(S.schoolOf(p).courses.map((c) => c.id).join() === 'c2,c3', 'a course is deleted with its grades');

// pending school work
let w = { areas: [{ id: 'school', name: 'School', c: 1 }, { id: 'life', name: 'Life', c: 0 }], items: [
  { id: 'a', area: 'school', text: 'TP', done: false, day: '2026-11-30', at: 600 },
  { id: 'b', area: 'school', text: 'old', done: false, day: '2026-11-20', at: 'any' },
  { id: 'c', area: 'school', text: 'later', done: false, day: 'later', at: 'any' },
  { id: 'd', area: 'school', text: 'done', done: true, day: '2026-11-29', at: 'any' },
  { id: 'e', area: 'life', text: 'other', done: false, day: '2026-11-29', at: 'any' }] };
const pt = S.pendingTasks(w, '2026-11-29');
ok(pt.map((i) => i.id).join() === 'b,a,c' && pt[0].overdue && !pt[1].overdue, 'pending: only open school items, overdue first, later last');
ok(S.pendingTasks({ areas: [], items: [] }, '2026-11-29').length === 0, 'no school area, no tasks');
ok(S.schoolAreaId({ areas: [{ id: 'x', name: 'Universidad', c: 0 }] }) === 'x', 'the school area is found by name');

// ── deadlines, references, seed ──
let d = { areas: [{ id: 'school', name: 'School', c: 1 }], items: [] };
d = S.addCourse(d, { name: 'Programmation objet avancée', code: '26_S1_POO', mode: 'mixto', coef: 3 }, 'poo').plan;
d = S.addCourse(d, { name: 'Marketing', code: ' 26 S1/MARKETING ', mode: 'nope' }, 'mk').plan;
ok(S.schoolOf(d).courses[0].code === '26_S1_POO' && S.schoolOf(d).courses[0].mode === 'mixto', 'a course keeps its folder code and mode');
ok(S.schoolOf(d).courses[1].code === '26S1MARKETING' && !('mode' in S.schoolOf(d).courses[1]), 'a code is cleaned to safe characters; an unknown mode is ignored');
d = S.editCourse(d, 'mk', { code: '26_S1_MARKETING', mode: 'examen' });
ok(S.schoolOf(d).courses[1].code === '26_S1_MARKETING' && S.schoolOf(d).courses[1].mode === 'examen', 'code and mode are editable');
ok(S.courseByRef(d, '26_S1_POO').id === 'poo' && S.courseByRef(d, 'poo').id === 'poo' && S.courseByRef(d, 'Marketing').id === 'mk' && S.courseByRef(d, 'marketing').id === 'mk' && S.courseByRef(d, 'MARKETING').id === 'mk', 'a course is found by code, id or name, in any case');
ok(S.courseByRef(d, 'objet').id === 'poo' && S.courseByRef(d, 'zzz') === null && S.courseByRef(d, '') === null, 'by part of the name; unknown or empty gives null');

ok(S.addDeadline(d, 'nope', { label: 'x', date: '2026-12-10' }).id === null && S.addDeadline(d, 'poo', { label: '', date: '2026-12-10' }).id === null, 'a deadline needs a course and a label');
ok(S.addDeadline(d, 'poo', { label: 'Final', date: '2026-02-30x' }).id === null && S.addDeadline(d, 'poo', { label: 'Final', date: '2026-13-01' }).id === null && S.addDeadline(d, 'poo', { label: 'Final', date: '10/12/2026' }).id === null, 'a bad date is refused');
ok(S.addDeadline(d, 'poo', { label: 'Final', date: '2026-12-10', kind: 'party' }).id === null, 'an unknown kind is refused');
d = S.addDeadline(d, 'poo', { label: 'Examen final', date: '2026-12-10', kind: 'exam', note: ' sin documentos ' }, 'd1').plan;
d = S.addDeadline(d, 'poo', { label: 'Entrega MapApp', date: '2026-12-02', kind: 'delivery' }, 'd2').plan;
d = S.addDeadline(d, 'mk', { label: 'Parcial', date: '2026-11-20', kind: 'exam' }, 'd3').plan;
ok(S.schoolOf(d).courses[0].deadlines.length === 2 && S.schoolOf(d).courses[0].deadlines[0].note === 'sin documentos', 'deadlines are added; the note is trimmed');
ok(S.daysUntil('2026-12-10', '2026-11-29') === 11 && S.daysUntil('2026-11-29', '2026-11-29') === 0 && S.daysUntil('2026-11-20', '2026-11-29') === -9 && S.daysUntil('2027-01-01', '2026-12-31') === 1, 'days until: across months and years');
ok(S.daysText(0) === 'hoy' && S.daysText(1) === 'mañana' && S.daysText(11) === 'en 11 días' && S.daysText(-3) === 'hace 3 d', 'days text');
let up = S.upcoming(d, '2026-11-29');
ok(up.map((x) => x.deadline.id).join() === 'd2,d1' && up[0].days === 3, 'upcoming: soonest first, the past one is left out');
ok(S.upcoming(d, '2026-11-29', { withPast: true }).map((x) => x.deadline.id).join() === 'd3,d2,d1', 'upcoming with the past: oldest first');
ok(S.nextDeadline(S.schoolOf(d).courses[0], '2026-11-29').deadline.id === 'd2' && S.nextDeadline(S.schoolOf(d).courses[1], '2026-11-29') === null, 'the next deadline of a course (none when everything is past)');
d = S.editDeadline(d, 'poo', 'd1', { date: '2026-12-12', label: 'Final POO', note: '' });
ok(S.schoolOf(d).courses[0].deadlines[0].date === '2026-12-12' && S.schoolOf(d).courses[0].deadlines[0].label === 'Final POO' && !('note' in S.schoolOf(d).courses[0].deadlines[0]), 'a deadline is edited; an empty note clears it');
d = S.editDeadline(d, 'poo', 'd1', { date: 'mañana', kind: 'x' });
ok(S.schoolOf(d).courses[0].deadlines[0].date === '2026-12-12' && S.schoolOf(d).courses[0].deadlines[0].kind === 'exam', 'an invalid edit never overwrites');
d = S.deleteDeadline(d, 'poo', 'd2');
ok(S.schoolOf(d).courses[0].deadlines.map((x) => x.id).join() === 'd1', 'a deadline is deleted');

ok(S.courseDir(S.schoolOf(d).courses[0], '/Users/x/_26_MASTER') === '/Users/x/_26_MASTER/26_S1_POO' && S.courseDir(S.schoolOf(d).courses[0], '/Users/x/_26_MASTER/') === '/Users/x/_26_MASTER/26_S1_POO', 'the course folder is the courses root plus the code (a trailing slash is fine)');
ok(S.courseDir({ name: 'x' }, '/r') === '' && S.courseDir(S.schoolOf(d).courses[0], '') === '', 'no code or no root means no folder');

let sd = S.seedCourses({ areas: [], items: [] });
ok(sd.added === 19 && S.schoolOf(sd.plan).courses.length === 19 && S.schoolOf(sd.plan).courses.every((c) => c.code && c.mode), 'the seed loads the 19 courses of the year with code and mode');
ok(S.schoolOf(sd.plan).courses.find((c) => c.code === '26_S1_POO').mode === 'mixto', 'POO is exam + project');
const again = S.seedCourses(sd.plan);
ok(again.added === 0 && S.schoolOf(again.plan).courses.length === 19, 'seeding twice adds nothing');
const edited = S.editCourse(sd.plan, S.courseByRef(sd.plan, '26_S1_ML').id, { name: 'ML (mi nombre)', coef: 4 });
const re = S.seedCourses(S.deleteCourse(edited, S.courseByRef(edited, '26_S1_DROIT').id));
ok(re.added === 1 && S.courseByRef(re.plan, '26_S1_ML').name === 'ML (mi nombre)', 'seeding only brings back the missing course and never overwrites an edited one');

// ── semesters ──
ok(S.semOf({ code: '26_S1_POO' }) === 'S1' && S.semOf({ code: '26_S2_WEB' }) === 'S2' && S.semOf({ code: '26_ANUAL_MEMOIRE' }) === 'anual' && S.semOf({ name: 'x' }) === 'S1', 'the semester is read from the folder code (S1 by default)');
ok(S.semOf({ code: '26_S1_POO', sem: 'S2' }) === 'S2' && S.semOf({ code: '26_S1_POO', sem: 'nope' }) === 'S1', 'a semester set on the course wins; an invalid one is ignored');
ok(S.currentSemester(new Date(2026, 10, 29)) === 'S1' && S.currentSemester(new Date(2027, 0, 10)) === 'S1' && S.currentSemester(new Date(2027, 1, 2)) === 'S2' && S.currentSemester(new Date(2027, 6, 30)) === 'S2' && S.currentSemester(new Date(2026, 8, 5)) === 'S1', 'which semester to show first by date');
let sm = S.seedCourses({ areas: [], items: [] }).plan;
ok(S.coursesOf(sm, 'S1').length === 9 && S.coursesOf(sm, 'S2').length === 9 && S.coursesOf(sm, 'anual').length === 1 && S.coursesOf(sm).length === 19, 'the seed splits into 9 + 9 + 1');
ok(S.schoolOf(sm).courses.every((c) => S.SEMESTERS.includes(c.sem)), 'the seed stores each course semester');
sm = S.editCourse(sm, S.courseByRef(sm, '26_S1_ML').id, { sem: 'S2' });
ok(S.coursesOf(sm, 'S2').length === 10 && S.coursesOf(sm, 'S1').length === 8, 'a course can be moved to another semester');
let so = S.addGrade(sm, S.courseByRef(sm, '26_S1_SGBD').id, { label: 'E', score: 16, weight: 100 }).plan;
so = S.addGrade(so, S.courseByRef(so, '26_S2_WEB').id, { label: 'E', score: 6, weight: 100 }).plan;
ok(S.overall(so, 'S1').avg === 16 && S.overall(so, 'S2').avg === 6 && S.overall(so).avg === 11 && S.overall(so, 'S1').courses === 8, 'the overall average is per semester (and over everything without one)');

// ── evaluation scheme (parts) ──
let ps = S.addCourse({ areas: [], items: [] }, { name: 'ML' }, 'ml').plan;
ok(S.addPart(ps, 'nope', { label: 'Examen', weight: 60 }).id === null && S.addPart(ps, 'ml', { label: '', weight: 60 }).id === null && S.addPart(ps, 'ml', { label: 'Examen', weight: 0 }).id === null && S.addPart(ps, 'ml', { label: 'Examen', weight: 101 }).id === null, 'a part needs a course, a label and a weight from 1 to 100');
ps = S.addPart(ps, 'ml', { label: 'Examen', weight: '60' }, 'p1').plan;
ps = S.addPart(ps, 'ml', { label: 'TP', weight: 40 }, 'p2').plan;
ok(S.partsTotal(S.schoolOf(ps).courses[0]) === 100, 'the parts add up to their total');
ps = S.editPart(ps, 'ml', 'p2', { weight: 30, label: 'Projet' });
ok(S.schoolOf(ps).courses[0].parts[1].weight === 30 && S.schoolOf(ps).courses[0].parts[1].label === 'Projet' && S.partsTotal(S.schoolOf(ps).courses[0]) === 90, 'a part is edited');
ps = S.editPart(ps, 'ml', 'p2', { weight: 500, label: ' ' });
ok(S.schoolOf(ps).courses[0].parts[1].weight === 30 && S.schoolOf(ps).courses[0].parts[1].label === 'Projet', 'an invalid edit never overwrites');
ok(S.addGrade(ps, 'ml', { label: 'x', score: 10, weight: 10, part: 'nope' }).id === null, 'a grade cannot point at a part that does not exist');
const g1 = S.addGrade(ps, 'ml', { label: 'Examen final', score: 12 , part: 'p1' }, 'g1');
ok(g1.id === 'g1' && S.schoolOf(g1.plan).courses[0].grades[0].weight === 60 && S.schoolOf(g1.plan).courses[0].grades[0].part === 'p1', 'a grade on a part takes the part weight when none is given');
ps = S.addGrade(g1.plan, 'ml', { label: 'Projet rendu', score: 15, weight: '', part: 'p2' }, 'g2').plan;
ok(S.schoolOf(ps).courses[0].grades[1].weight === 30, 'a blank weight also falls back to the part');
let st2 = S.partsStatus(S.schoolOf(ps).courses[0]);
ok(st2.length === 2 && st2[0].score === 12 && st2[1].score === 15 && st2[0].grades.length === 1, 'each part shows its grade');
const cs = S.courseStats(S.schoolOf(ps).courses[0], S.schoolOf(ps));
ok(cs.graded === 90 && cs.remaining === 10 && cs.avg === 13, 'the stats read the grades as before (90% graded)');
ps = S.addPart(ps, 'ml', { label: 'Oral', weight: 10 }, 'p3').plan;
st2 = S.partsStatus(S.schoolOf(ps).courses[0]);
ok(st2[2].score === null && st2[2].grades.length === 0, 'a part with no grade yet is pending');
ps = S.editGrade(ps, 'ml', 'g2', { part: '' });
ok(!('part' in S.schoolOf(ps).courses[0].grades[1]) && S.partsStatus(S.schoolOf(ps).courses[0])[1].score === null, 'a grade can be unlinked from its part');
ps = S.editGrade(ps, 'ml', 'g2', { part: 'p3' });
ok(S.schoolOf(ps).courses[0].grades[1].part === 'p3', 'or moved to another part');
ps = S.deletePart(ps, 'ml', 'p3');
ok(S.schoolOf(ps).courses[0].parts.length === 2 && S.schoolOf(ps).courses[0].grades.length === 2 && !('part' in S.schoolOf(ps).courses[0].grades[1]), 'deleting a part keeps its grades, unlinked');

// ── the 2026-27 regulation (MCC): ECTS as coefficients and the evaluation parts ──
const mcc = S.seedCourses({ areas: [], items: [] }).plan;
const byCode = (pl, c) => S.courseByRef(pl, c);
ok(S.schoolOf(mcc).courses.filter((c) => S.semOf(c) === 'S1').reduce((x, c) => x + c.coef, 0) === 30 && S.schoolOf(mcc).courses.filter((c) => S.semOf(c) === 'S2').reduce((x, c) => x + c.coef, 0) === 27 && byCode(mcc, '26_ANUAL_MEMOIRE').coef === 3, 'the ECTS add up to the official 30 + 27 + 3');
ok(S.schoolOf(mcc).courses.filter((c) => (c.parts || []).length).every((c) => S.partsTotal(c) === 100), 'every course with parts adds up to 100%');
const pw = (code) => S.partsStatus(byCode(mcc, code)).map((x) => `${x.part.label.split(' ')[0]} ${x.part.weight}`).join(', ');
ok(pw('26_S1_POO') === 'Contrôle 40, Examen 60' && pw('26_S1_ML') === 'Projet 50, Examen 50' && pw('26_S2_WEB') === 'Contrôle 20, Projet 80' && pw('26_S2_SECURITE') === 'Contrôle 60, Examen 40' && pw('26_S2_IA') === 'Projet 30, Examen 70', 'the parts follow the regulation');
ok(pw('26_S1_SIA1') === 'Examen 100' && byCode(mcc, '26_S1_SIA1').coef === 5, 'Systèmes d\'information avancés 1 is 100% exam (the user\'s correction) and keeps its 5 ECTS');
ok(pw('26_S1_SGBD') === 'Examen 100' && pw('26_S1_SAR') === 'Examen 100' && pw('26_S2_SIA2') === 'Projet 100' && pw('26_S1_ANGLAIS1') === 'Contrôle 100', 'single-part courses');
ok((byCode(mcc, '26_ANUAL_MEMOIRE').parts || []).length === 0, 'the Mémoire has no parts (the regulation gives no split)');
// applying to courses that already exist
let old = { areas: [], items: [] };
old = S.addCourse(old, { name: 'Programmation objet avancée', code: '26_S1_POO', coef: 1 }, 'poo').plan;       // default coef, no parts
old = S.addCourse(old, { name: 'ML', code: '26_S1_ML', coef: 2.5 }, 'ml').plan;                               // user set its own coef
old = S.addPart(old, 'ml', { label: 'Mi examen', weight: 100 }, 'mp').plan;                                    // and its own parts
old = S.addCourse(old, { name: 'Libre', code: 'otra' }, 'x').plan;                                              // not in the regulation
ok(S.mccPending(old) === 1, 'only the course that still lacks its ECTS or parts counts as pending');
const ap = S.applyMcc(old);
ok(ap.changed === 1 && byCode(ap.plan, 'poo').coef === 3 && S.partsTotal(byCode(ap.plan, 'poo')) === 100, 'the course gets its ECTS and parts');
ok(byCode(ap.plan, 'ml').coef === 2.5 && byCode(ap.plan, 'ml').parts.length === 1 && byCode(ap.plan, 'ml').parts[0].label === 'Mi examen', 'what the user already set is never overwritten');
ok(byCode(ap.plan, 'x').coef === 1 && (byCode(ap.plan, 'x').parts || []).length === 0, 'a course outside the regulation is left alone');
ok(S.applyMcc(ap.plan).changed === 0 && S.mccPending(ap.plan) === 0, 'applying twice changes nothing');
ok(S.mccPending(mcc) === 0, 'a freshly seeded plan has nothing pending');

// ── order by coefficient ──
const oc = S.byCoef(S.coursesOf(mcc, 'S1')).map((c) => `${c.coef}`).join();
ok(oc === '5,4,4,3,3,3,3,3,2', 'S1 courses go from the highest coefficient to the lowest');
ok(S.byCoef(S.coursesOf(mcc, 'S1')).filter((c) => c.coef === 3).map((c) => c.code).join() === '26_S1_MARKETING,26_S1_DROIT,26_S1_ORGA_COM,26_S1_POO,26_S1_SGBD', 'equal coefficients keep their order');
ok(S.byCoef([]).length === 0 && S.coursesOf(mcc, 'S1')[0].coef === 2, 'it does not modify the original list');

// ── slots: the percentage lives on the part, the grade is typed into it ──
let sl = S.addCourse({ areas: [], items: [] }, { name: 'MAT', coef: 4 }, 'm').plan;
sl = S.addPart(sl, 'm', { label: 'Examen', weight: 50 }, 'e').plan;
sl = S.addPart(sl, 'm', { label: 'Contrôle continu', weight: 50 }, 'c').plan;
const cm = (pl) => S.schoolOf(pl).courses[0];
sl = S.setPartScore(sl, 'm', 'e', '10');
ok(cm(sl).grades.length === 1 && cm(sl).grades[0].score === 10 && cm(sl).grades[0].weight === 50 && cm(sl).grades[0].part === 'e' && cm(sl).grades[0].label === 'Examen', 'typing a grade into a slot creates it with the slot weight and name');
sl = S.setPartScore(sl, 'm', 'c', '12,5');
ok(cm(sl).grades.length === 2 && S.partScore(cm(sl), 'c') === 12.5, 'a comma decimal works');
ok(S.courseStats(cm(sl), S.schoolOf(sl)).avg === 11.25 && S.courseStats(cm(sl), S.schoolOf(sl)).status === 'closed', 'both slots filled: the course is closed with its final grade');
sl = S.setPartScore(sl, 'm', 'e', 14);
ok(cm(sl).grades.length === 2 && S.partScore(cm(sl), 'e') === 14, 'typing again changes the same grade, it does not add another');
ok(S.setPartScore(sl, 'm', 'e', '25') === sl && S.setPartScore(sl, 'm', 'e', 'abc') === sl && S.setPartScore(sl, 'm', 'e', '-1') === sl, 'an invalid grade never overwrites');
sl = S.setPartScore(sl, 'm', 'c', '');
ok(cm(sl).grades.length === 1 && S.partScore(cm(sl), 'c') === null, 'emptying the box removes the grade (the slot is pending again)');
ok(S.setPartScore(sl, 'm', 'c', '') === sl && S.setPartScore(sl, 'm', 'nope', 5) === sl && S.setPartScore(sl, 'nope', 'e', 5) === sl, 'emptying an empty slot, or an unknown slot or course, does nothing');
sl = S.editPart(sl, 'm', 'e', { weight: 70 });
ok(cm(sl).parts[0].weight === 70 && cm(sl).grades[0].weight === 70, 'changing the percentage of a slot updates the grade that is in it');
ok(S.courseStats(cm(sl), S.schoolOf(sl)).graded === 70 && S.courseStats(cm(sl), S.schoolOf(sl)).remaining === 30, 'and the course stats follow (70% graded)');
sl = S.editPart(sl, 'm', 'c', { weight: 30 });
ok(S.partsTotal(cm(sl)) === 100, 'a 70 / 30 split adds up to 100');
let multi = S.addGrade(sl, 'm', { label: 'TP1', score: 10, weight: 15, part: 'c' }, 'tp1').plan;
multi = S.addGrade(multi, 'm', { label: 'TP2', score: 14, weight: 15, part: 'c' }, 'tp2').plan;
ok(S.setPartScore(multi, 'm', 'c', 18) === multi && S.partGradeCount(cm(multi), 'c') === 2 && S.partScore(cm(multi), 'c') === 12, 'a slot with several grades is not overwritten from the slot; it shows their average');
ok(S.isExamOnly({ parts: [{ label: 'Examen', weight: 100 }] }) && S.isExamOnly({ parts: [{ label: 'Examen final', weight: 100 }] }) && !S.isExamOnly({ parts: [{ label: 'Projet', weight: 100 }] }) && !S.isExamOnly({ parts: [{ label: 'Examen', weight: 60 }, { label: 'CC', weight: 40 }] }) && !S.isExamOnly({}), 'exam-only means one part and it is the exam');
ok(S.splitText({ parts: [{ label: 'Contrôle continu', weight: 40 }, { label: 'Examen', weight: 60 }] }) === 'Contrôle continu 40% · Examen 60%' && S.splitText({ parts: [{ label: 'Contrôle continu (cuenta solo si te favorece)', weight: 40 }] }) === 'Contrôle continu 40%' && S.splitText({ parts: [{ label: 'X', weight: 33.5 }] }) === 'X 33.5%' && S.splitText({}) === '', 'the split text');

// ── dates with a time, a type and a part (the wizard and the slot calendar) ──
let dw = S.addCourse({ areas: [], items: [] }, { name: 'ML', coef: 4 }, 'ml').plan;
dw = S.addPart(dw, 'ml', { label: 'Examen', weight: 60 }, 'e').plan;
dw = S.addPart(dw, 'ml', { label: 'Contrôle continu', weight: 40 }, 'c').plan;
const dls = () => S.schoolOf(dw).courses[0].deadlines;
ok(S.kindForPart('Examen final') === 'exam' && S.kindForPart('Contrôle continu') === 'cc' && S.kindForPart('Projet') === 'delivery' && S.kindForPart('Rapport') === 'delivery' && S.kindForPart('Oral') === 'other', 'the kind of date follows the name of the part');
ok(S.validTime('09:30') && S.validTime('23:59') && S.validTime('00:00') && !S.validTime('24:00') && !S.validTime('9:30') && !S.validTime('10:60') && !S.validTime('') && !S.validTime('abc'), 'times are HH:MM, 24 hours');
ok(S.addDeadline(dw, 'ml', { label: 'x', date: '2026-12-10', time: '25:00' }).id === null && S.addDeadline(dw, 'ml', { label: 'x', date: '2026-12-10', part: 'nope' }).id === null, 'a bad time or an unknown part is refused');
dw = S.addDeadline(dw, 'ml', { label: 'Examen ML', date: '2026-12-10', time: '09:00', kind: 'exam', part: 'e' }, 'd1').plan;
dw = S.addDeadline(dw, 'ml', { label: 'CC 1', date: '2026-12-03', kind: 'cc', part: 'c' }, 'd2').plan;
dw = S.addDeadline(dw, 'ml', { label: 'Otra cosa', date: '2026-12-03', time: '08:00' }, 'd3').plan;
ok(dls()[0].time === '09:00' && dls()[0].part === 'e' && !('time' in dls()[1]) && dls()[1].kind === 'cc', 'a date keeps its time (optional), its type and the part it belongs to');
ok(S.upcoming(dw, '2026-11-29').map((x) => x.deadline.id).join() === 'd3,d2,d1', 'upcoming: same day orders by time (the one with a time before the one without)');
ok(S.partDeadline(S.schoolOf(dw).courses[0], 'e', '2026-11-29').deadline.id === 'd1' && S.partDeadline(S.schoolOf(dw).courses[0], 'c', '2026-11-29').days === 4 && S.partDeadline(S.schoolOf(dw).courses[0], 'nope', '2026-11-29') === null, 'the date of a part, for its slot');
dw = S.addDeadline(dw, 'ml', { label: 'Examen ML (antes)', date: '2026-11-20', part: 'e' }, 'd4').plan;
ok(S.partDeadline(S.schoolOf(dw).courses[0], 'e', '2026-11-29').deadline.id === 'd1', 'with a past and a future date, the slot shows the future one');
dw = S.deleteDeadline(dw, 'ml', 'd1');
ok(S.partDeadline(S.schoolOf(dw).courses[0], 'e', '2026-11-29').deadline.id === 'd4' && S.partDeadline(S.schoolOf(dw).courses[0], 'e', '2026-11-29').days === -9, 'when only past dates are left, the latest one shows');
dw = S.editDeadline(dw, 'ml', 'd2', { time: '14:30', part: '', kind: 'delivery' });
ok(dls().find((d) => d.id === 'd2').time === '14:30' && !('part' in dls().find((d) => d.id === 'd2')) && dls().find((d) => d.id === 'd2').kind === 'delivery', 'a date is edited: time set, part unlinked, type changed');
dw = S.editDeadline(dw, 'ml', 'd2', { time: '' });
ok(!('time' in dls().find((d) => d.id === 'd2')), 'an empty time removes it');
dw = S.editDeadline(dw, 'ml', 'd2', { time: '99:99', part: 'nope', kind: 'zzz' });
ok(!('time' in dls().find((d) => d.id === 'd2')) && dls().find((d) => d.id === 'd2').kind === 'delivery', 'an invalid edit never overwrites');
dw = S.deletePart(dw, 'ml', 'e');
ok(dls().find((d) => d.id === 'd4') && !('part' in dls().find((d) => d.id === 'd4')), 'deleting a part keeps its dates, unlinked');

// ── pending tasks tied to a course ──
let tk = S.seedCourses({ areas: [{ id: 'school', name: 'School', c: 1 }, { id: 'life', name: 'Life', c: 0 }], items: [] }).plan;
const it2 = (id, text, extra = {}) => ({ id, area: 'school', text, done: false, day: '2026-11-30', at: 'any', ...extra });
const idOf = (code) => S.courseByRef(tk, code).id;
const sg = (txt) => { const c = S.suggestCourse(tk, txt); return c ? c.code : null; };
ok(sg('TP ML pt.1') === '26_S1_ML' && sg('Derecho pt.2') === '26_S1_DROIT' && sg('POO') === '26_S1_POO' && sg('Derecho') === '26_S1_DROIT', 'a task text suggests its course (code, alias or a word of the name)');
ok(sg('English press review') === null, 'when two courses fit equally (Anglais 1 and 2) there is no suggestion');
ok(sg('Systèmes distribués') === '26_S1_SAR' && sg('estudiar bases de datos') === '26_S1_SGBD' && sg('Programmation web: TP') === '26_S2_WEB', 'accents and aliases');
ok(sg('Send factura') === null && sg('') === null && sg('   ') === null, 'nothing clear means no suggestion');
ok(sg('Firmar stage professionnel') === null, 'a word shared by nothing is not forced');
tk = { ...tk, items: [it2('a', 'TP ML pt.1'), it2('b', 'Derecho pt.1', { day: 'later' }), it2('c', 'Mil cosas'), it2('d', 'hecha', { done: true }), it2('e', 'Vida', { area: 'life' })] };
let g0 = S.tasksByCourse(tk, '2026-11-29');
ok(g0.groups.length === 0 && g0.loose.map((x) => x.id).join() === 'a,c,b', 'with no course set, everything is loose (soonest first)');
tk = S.setTaskCourse(tk, 'a', idOf('26_S1_ML'));
tk = S.setTaskCourse(tk, 'b', idOf('26_S1_DROIT'));
ok(S.setTaskCourse(tk, 'a', 'nope') === tk && S.setTaskCourse(tk, 'nada', idOf('26_S1_ML')) === tk, 'an unknown course or task changes nothing');
g0 = S.tasksByCourse(tk, '2026-11-29');
ok(g0.groups.map((g) => g.course.code).join() === '26_S1_ML,26_S1_DROIT' && g0.groups[0].tasks[0].id === 'a' && g0.loose.map((x) => x.id).join() === 'c', 'tasks are grouped by course, the higher coefficient first, and the rest stay loose');
tk = S.setTaskCourse(tk, 'a', '');
ok(!('course' in tk.items.find((i) => i.id === 'a')) && S.tasksByCourse(tk, '2026-11-29').loose.length === 2, 'a task can be untied');
tk = S.deleteCourse(tk, idOf('26_S1_DROIT'));
ok(S.tasksByCourse(tk, '2026-11-29').loose.some((x) => x.id === 'b') && S.tasksByCourse(tk, '2026-11-29').groups.length === 0, 'a task whose course was deleted becomes loose again');

// ── weight inside the semester ──
const shp = S.seedCourses({ areas: [], items: [] }).plan;
const shOf = (code) => S.semShare(shp, S.courseByRef(shp, code));
ok(shOf('26_S1_SIA1').num === 5 && shOf('26_S1_SIA1').den === 30 && shOf('26_S1_SIA1').pct === 16.7 && shOf('26_S1_SIA1').scope === 'semestre', 'SIA1 is 5/30 of the first semester (16,7%)');
ok(shOf('26_S2_IA').den === 27 && shOf('26_S2_IA').pct === 14.8, 'a second-semester course is measured over the 27 of its semester');
ok(shOf('26_ANUAL_MEMOIRE').den === 60 && shOf('26_ANUAL_MEMOIRE').pct === 5 && shOf('26_ANUAL_MEMOIRE').scope === 'año', 'the Mémoire is 3/60 of the year (5%)');
ok(S.coursesOf(shp, 'S1').reduce((x, c) => x + S.semShare(shp, c).pct, 0) > 99.5 && S.coursesOf(shp, 'S1').reduce((x, c) => x + S.semShare(shp, c).pct, 0) < 100.5, 'the shares of a semester add up to about 100%');

// ── the Fechas view (timeline and month) ──
let tl = S.seedCourses({ areas: [{ id: 'school', name: 'School', c: 1 }, { id: 'life', name: 'Life', c: 0 }], items: [] }).plan;
const cid = (c) => S.courseByRef(tl, c).id;
tl = S.addDeadline(tl, cid('26_S1_POO'), { label: 'CC', date: '2026-12-03', time: '10:15', kind: 'cc' }, 'dpoo').plan;
tl = S.addDeadline(tl, cid('26_S1_MARKETING'), { label: 'CC mkt', date: '2027-01-06', kind: 'cc' }, 'dmkt').plan;
const bl = (id, day, at, text, extra = {}) => ({ id, area: 'school', day, at, dur: 90, text, done: false, ...extra });
tl = { ...tl, items: [
  bl('s1', '2026-12-02', 1080, 'Estudiar Java: sesión 1/2 (CC del jueves)', { course: cid('26_S1_POO') }),
  bl('s2', '2026-12-02', 1200, 'Estudiar Java: sesión 2/2 (CC del jueves)', { course: cid('26_S1_POO') }),
  bl('s3', '2026-12-03', 1200, 'Repaso POO después', { course: cid('26_S1_POO') }),
  bl('k1', '2026-12-01', 1035, 'CONTROL Java project · Programmation Objet avancée (app)', { done: true, kind: 'meeting', note: 'Control del Java project' }),
  bl('k2', '2026-12-03', 615, 'CC: Programmation Objet avancée (app)', { done: true, kind: 'meeting' }),
  bl('c1', '2026-12-01', 615, 'Introduction to Machine Learning (app)', { done: true, kind: 'meeting', note: 'Clase · X' }),
  bl('p0', '2026-11-28', 600, 'tarea pasada'),
  bl('far', '2027-03-01', 600, 'tarea lejana'),
  bl('d0', '2026-12-02', 600, 'tarea hecha', { done: true }),
  { id: 'l1', area: 'life', day: '2026-12-02', at: 600, text: 'Examen médico', done: false }
] };
const before = JSON.stringify(tl);
const days = S.timeline(tl, '2026-11-30');
ok(JSON.stringify(tl) === before, 'the timeline never changes the plan');
ok(days.map((d) => d.date).join() === '2026-12-01,2026-12-02,2026-12-03,2027-01-06', 'one entry per day with something, from today up to the last deadline');
const d1 = days[0]; ok(d1.tests.length === 1 && d1.tests[0].item.id === 'k1' && d1.tests[0].course.code === '26_S1_POO' && d1.deadlines.length === 0, 'a test that is only in the calendar shows up with its course');
const d3 = days[2]; ok(d3.tests.length === 0 && d3.deadlines.length === 1, 'a calendar test that already has its School date is not repeated');
ok(d3.deadlines[0].prep === 2, 'preparation counts the study sessions of that course before the test (not the one after)');
ok(days[3].deadlines[0].prep === 0, 'a date with no sessions says so');
ok(days[1].study.map((s) => s.item.id).join() === 's1,s2', 'study sessions of the day, in time order; classes, done tasks, other areas and tests are left out');
ok(!days.some((d) => d.study.some((s) => ['far', 'p0', 'l1', 'c1'].includes(s.item.id))), 'nothing past, far away or from another area');
ok(S.testKind('CC: x') === 'cc' && S.testKind('CONTROL y') === 'cc' && S.testKind('Examen oral') === 'exam' && S.testKind('Soutenance') === 'delivery', 'the kind of a calendar test');
ok(S.undated(tl, 'S1', '2026-11-30').length === 7 && !S.undated(tl, 'S1', '2026-11-30').some((c) => c.code === '26_S1_POO') && S.undated(tl, 'S1', '2026-11-30')[0].code === '26_S1_SIA1', 'courses with no date ahead, highest coefficient first');
ok(S.timeline({ areas: [], items: [] }, '2026-11-30').length === 0, 'an empty plan gives an empty timeline');
const m = S.monthCells('2026-12');
ok(m.length === 5 && m[0][0] === null && m[0][1] === '2026-12-01' && m[4][3] === '2026-12-31' && m[4][4] === null && m.every((w) => w.length === 7), 'December 2026 starts on a Tuesday (Monday first grid)');
ok(S.monthCells('2027-02')[0][0] === '2027-02-01' && S.monthCells('2027-02').length === 4, 'February 2027 starts on a Monday, four weeks');
ok(S.shiftMonth('2026-12', 1) === '2027-01' && S.shiftMonth('2027-01', -1) === '2026-12', 'moving between months');

// ── risk warnings ──
let rk = S.seedCourses({ areas: [], items: [] }).plan;
const rid = (c) => S.courseByRef(rk, c).id;
const put = (code, re, score) => { const c = S.courseByRef(rk, code); rk = S.setPartScore(rk, c.id, c.parts.find((x) => re.test(x.label)).id, score); };
const risk = (code) => S.courseRisk(S.courseByRef(rk, code), S.schoolOf(rk));
ok(S.risks(rk).courses.length === 0 && S.risks(rk).semesters.length === 0 && S.risks(rk).year.avg === null && risk('26_S1_POO').level === 'none', 'no grades: no warnings');
ok(risk('26_S1_POO').floor === 6 && risk('26_ANUAL_MEMOIRE').floor === 10, 'the floor is 6/20, and 10/20 for the Mémoire');
put('26_S1_POO', /Contr/, 4);
ok(risk('26_S1_POO').level === 'danger' && risk('26_S1_POO').needFloor === 7.33, 'under 6 today but recoverable: it says what the rest needs to reach 6 ((600-160)/60)');
put('26_S1_POO', /Contr/, 8);
ok(risk('26_S1_POO').level === 'low' && risk('26_S1_POO').needFloor === 4.67, 'between 6 and 10: low, with what avoids being ajourné');
put('26_S1_POO', /Contr/, 16);
ok(risk('26_S1_POO').level === 'ok' && risk('26_S1_POO').needFloor === null, 'safe: nothing needed to avoid the floor');
put('26_S1_SGBD', /Exam/, 5);
ok(risk('26_S1_SGBD').level === 'ajourne' && risk('26_S1_SGBD').needFloor === null, 'a closed course under 6 is ajourné');
put('26_S2_SECURITE', /Contr/, 0);
ok(risk('26_S2_SECURITE').level === 'danger' && risk('26_S2_SECURITE').needFloor === 15, '0 on a 60% part: still possible, 15 needed on the other 40%');
put('26_S2_WEB', /Projet/, 0);
ok(risk('26_S2_WEB').level === 'ajourne', 'when even a perfect rest cannot reach 6 it is lost');
rk = S.addGrade(rk, rid('26_ANUAL_MEMOIRE'), { label: 'Nota', score: 9, weight: 100 }, 'mem').plan;
ok(risk('26_ANUAL_MEMOIRE').level === 'ajourne', 'a Mémoire at 9 is ajourné');
const r = S.risks(rk);
ok(r.courses[0].level === 'ajourne' && r.courses.at(-1).level !== 'ajourne' && r.courses.every((x) => x.level !== 'ok'), 'the worst first, healthy courses are left out');
ok(r.semesters.some((x) => x.sem === 'S2'), 'a semester under 10 is flagged');
ok(S.mentionOf(16) === 'Très Bien' && S.mentionOf(14) === 'Bien' && S.mentionOf(12) === 'Assez Bien' && S.mentionOf(10) === 'Passable' && S.mentionOf(9.99) === null && S.mentionOf(null) === null && S.mentionOf(80, 100) === 'Très Bien', 'mentions');
// the weighted average of everything equals the official formula
let fy = S.seedCourses({ areas: [], items: [] }).plan;
S.schoolOf(fy).courses.forEach((c, i) => { const s = S.semOf(c) === 'S1' ? 12 : S.semOf(c) === 'S2' ? 14 : 16; fy = S.addGrade(fy, c.id, { label: 'n', score: s, weight: 100 }, 'g' + i).plan; });
const official = (57 * ((30 * 12 + 27 * 14) / 57) + 3 * 16) / 60;
ok(Math.abs(S.risks(fy).year.avg - official) < 0.01 && S.risks(fy).year.mention === 'Assez Bien', 'with everything graded the year average is the official formula');
process.exit(bad ? 1 : 0);
