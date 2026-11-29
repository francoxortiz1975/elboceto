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
process.exit(bad ? 1 : 0);
