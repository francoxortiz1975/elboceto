// School: courses, graded work and what a course still needs. Everything is data the user creates and edits (scale, courses, grades, targets).
// Lives in plan.school so it syncs with the account. Pure helpers: no file or network access.
import { uid } from './areaPlan';
import { parseAmount, round2 } from './finance';

// plan.school = {
//   max: 20, pass: 10,                          the grading scale (France: out of 20, pass at 10); both editable
//   courses: [{ id, name, coef, target?, grades: [{ id, label, score, weight }] }]
// }
// coef: how much the course counts in the overall average. weight: percent of the course's final grade this work is worth (0-100).
// target: the course average the user wants (defaults to the pass mark).
// parse a number the way a person types it ("13,5"); NaN when it is not one
export const parseCoef = parseAmount;
export const DEFAULT_SCALE = { max: 20, pass: 10 };
const EMPTY = { ...DEFAULT_SCALE, courses: [] };

export const schoolOf = (plan) => {
  const s = (plan && plan.school) || EMPTY;
  return { max: s.max > 0 ? s.max : 20, pass: s.pass >= 0 ? s.pass : 10, courses: s.courses || [] };
};
export const hasSchool = (plan) => !!(plan && plan.school && (plan.school.courses || []).length);
const put = (plan, patch) => ({ ...plan, school: { ...schoolOf(plan), ...patch } });
const mapCourse = (plan, id, fn) => put(plan, { courses: schoolOf(plan).courses.map((c) => (c.id === id ? fn(c) : c)) });

export function setScale(plan, { max, pass }) {
  const m = parseAmount(max), p = parseAmount(pass);
  if (!(m > 0) || !(p >= 0) || p > m) return plan;
  return put(plan, { max: m, pass: p });
}

// ── courses ──
const cleanCoef = (v) => { const n = parseAmount(v); return n > 0 ? n : NaN; };
export function addCourse(plan, { name, coef = 1, target }, id = uid()) {
  const nm = String(name || '').trim(); const cf = cleanCoef(coef);
  if (!nm || Number.isNaN(cf)) return { plan, id: null };
  const c = { id, name: nm, coef: cf, grades: [] };
  const t = parseAmount(target); if (target !== undefined && target !== '' && t > 0) c.target = t;
  return { plan: put(plan, { courses: [...schoolOf(plan).courses, c] }), id };
}
export function editCourse(plan, id, patch) {
  return mapCourse(plan, id, (c) => {
    const n = { ...c };
    if (patch.name !== undefined && String(patch.name).trim()) n.name = String(patch.name).trim();
    if (patch.coef !== undefined) { const cf = cleanCoef(patch.coef); if (!Number.isNaN(cf)) n.coef = cf; }
    if (patch.target !== undefined) { const t = parseAmount(patch.target); if (t > 0) n.target = t; else if (patch.target === '' || patch.target === null) delete n.target; }
    return n;
  });
}
export const deleteCourse = (plan, id) => put(plan, { courses: schoolOf(plan).courses.filter((c) => c.id !== id) });

// ── grades ──
export function addGrade(plan, courseId, { label, score, weight }, id = uid()) {
  const course = schoolOf(plan).courses.find((c) => c.id === courseId);
  const s = parseAmount(score), w = parseAmount(weight);
  if (!course || !String(label || '').trim() || !(s >= 0) || s > schoolOf(plan).max || !(w > 0) || w > 100) return { plan, id: null };
  return { plan: mapCourse(plan, courseId, (c) => ({ ...c, grades: [...c.grades, { id, label: String(label).trim(), score: s, weight: w }] })), id };
}
export function editGrade(plan, courseId, id, patch) {
  const max = schoolOf(plan).max;
  return mapCourse(plan, courseId, (c) => ({
    ...c,
    grades: c.grades.map((g) => {
      if (g.id !== id) return g;
      const n = { ...g };
      if (patch.label !== undefined && String(patch.label).trim()) n.label = String(patch.label).trim();
      if (patch.score !== undefined) { const s = parseAmount(patch.score); if (s >= 0 && s <= max) n.score = s; }
      if (patch.weight !== undefined) { const w = parseAmount(patch.weight); if (w > 0 && w <= 100) n.weight = w; }
      return n;
    })
  }));
}
export const deleteGrade = (plan, courseId, id) => mapCourse(plan, courseId, (c) => ({ ...c, grades: c.grades.filter((g) => g.id !== id) }));

// ── numbers ──
// avg: the average over the work already graded (what you have today). points: what is already banked toward the final grade.
// remaining: percent of the final grade still to come. needed: the average you must get on that remaining part to reach the target.
// status: 'none' (nothing graded) | 'secured' (target reached whatever happens) | 'impossible' (cannot be reached) | 'open' | 'closed' (everything graded).
export function courseStats(course, school) {
  const { max, pass } = school;
  const graded = course.grades.reduce((s, g) => s + g.weight, 0);
  const sum = course.grades.reduce((s, g) => s + g.score * g.weight, 0);
  const target = course.target > 0 ? course.target : pass;
  const remaining = Math.max(0, round2(100 - graded));
  const avg = graded > 0 ? round2(sum / graded) : null;
  const banked = round2(sum / 100); // points on the final grade already earned
  let needed = null; let status = 'none';
  if (graded > 0) {
    if (remaining <= 0.0001) status = 'closed';
    else {
      needed = round2((target * 100 - sum) / remaining);
      status = needed <= 0 ? 'secured' : needed > max ? 'impossible' : 'open';
    }
  }
  const final = remaining <= 0.0001 && graded > 0 ? round2(sum / 100) : null;
  const best = graded > 0 ? round2((sum + max * remaining) / 100) : null; // if every remaining point is a perfect score
  const worst = graded > 0 ? round2(sum / 100) : null; // if the rest is zero
  return { graded, avg, banked, remaining, target, needed, status, final, best, worst, over: graded > 100.0001 };
}

// The overall average across courses, weighted by coef, over the courses that have grades.
export function overall(plan) {
  const s = schoolOf(plan);
  let num = 0, den = 0, bestN = 0, worstN = 0;
  s.courses.forEach((c) => {
    const st = courseStats(c, s);
    if (st.avg === null) return;
    num += st.avg * c.coef; den += c.coef;
    bestN += st.best * c.coef; worstN += st.worst * c.coef;
  });
  return { avg: den ? round2(num / den) : null, best: den ? round2(bestN / den) : null, worst: den ? round2(worstN / den) : null, graded: s.courses.filter((c) => c.grades.length).length, courses: s.courses.length, pass: s.pass, max: s.max };
}

// Pending work for school: open items of the area that carries the school name.
export const schoolAreaId = (plan) => { const a = (plan.areas || []).find((x) => x.id === 'school' || /school|escuela|colegio|universidad|facultad|cours/i.test(x.name)); return a ? a.id : null; };
export function pendingTasks(plan, today) {
  const id = schoolAreaId(plan);
  if (!id) return [];
  const rank = (i) => (i.day === 'later' ? '9999' : i.day) + String(typeof i.at === 'number' ? i.at : 9999).padStart(5, '0');
  return plan.items.filter((i) => i.area === id && !i.done).map((i) => ({ ...i, overdue: i.day !== 'later' && i.day < today })).sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
}
