// School: courses, graded work and what a course still needs. Everything is data the user creates and edits (scale, courses, grades, targets).
// Lives in plan.school so it syncs with the account. Pure helpers: no file or network access.
import { uid } from './areaPlan';
import { parseAmount, round2 } from './finance';

// plan.school = {
//   max: 20, pass: 10,                          the grading scale (France: out of 20, pass at 10); both editable
//   courses: [{ id, name, coef, target?, code?, mode?, deadlines?: [{ id, label, date, kind, note? }], grades: [{ id, label, score, weight }] }]
// code: the folder name of the course conversation in the courses repo (for example 26_S1_POO). mode: 'examen' | 'proyecto' | 'mixto'.
// sem: 'S1' | 'S2' | 'anual' (when absent it is read from the code: 26_S1_… / 26_S2_… / 26_ANUAL_…).
// parts: the evaluation scheme set up front, [{ id, label, weight }] (e.g. Examen 60, TP 40); a grade can point at one with `part`.
// deadlines: dates the user must hit (an exam, a delivery). kind: 'exam' | 'delivery' | 'other'.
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
export const MODES = ['examen', 'proyecto', 'mixto'];
export const SEMESTERS = ['S1', 'S2', 'anual'];
export const SEMESTER_ES = { S1: 'Semestre 1', S2: 'Semestre 2', anual: 'Anual' };
// The semester of a course: the one set on it, else read from its folder code, else S1.
export function semOf(course) {
  if (course && SEMESTERS.includes(course.sem)) return course.sem;
  const code = (course && course.code) || '';
  if (/_S2_/i.test(code)) return 'S2';
  if (/_S1_/i.test(code)) return 'S1';
  if (/anual|annuel/i.test(code)) return 'anual';
  return 'S1';
}
export const coursesOf = (plan, sem) => schoolOf(plan).courses.filter((c) => !sem || semOf(c) === sem);
// Highest coefficient (ECTS) first; courses with the same coefficient keep the order they have.
export const byCoef = (courses) => courses.map((c, i) => ({ c, i })).sort((a, b) => b.c.coef - a.c.coef || a.i - b.i).map((x) => x.c);
// The semester to show first: September to January is S1, February to July is S2.
export const currentSemester = (d = new Date()) => (d.getMonth() >= 1 && d.getMonth() <= 7 ? 'S2' : 'S1');
const cleanCode = (v) => String(v || '').trim().replace(/[^\w.-]/g, '');
export function addCourse(plan, { name, coef = 1, target, code, mode, sem }, id = uid()) {
  const nm = String(name || '').trim(); const cf = cleanCoef(coef);
  if (!nm || Number.isNaN(cf)) return { plan, id: null };
  const c = { id, name: nm, coef: cf, grades: [] };
  if (cleanCode(code)) c.code = cleanCode(code);
  if (MODES.includes(mode)) c.mode = mode;
  if (SEMESTERS.includes(sem)) c.sem = sem;
  const t = parseAmount(target); if (target !== undefined && target !== '' && t > 0) c.target = t;
  return { plan: put(plan, { courses: [...schoolOf(plan).courses, c] }), id };
}
export function editCourse(plan, id, patch) {
  return mapCourse(plan, id, (c) => {
    const n = { ...c };
    if (patch.name !== undefined && String(patch.name).trim()) n.name = String(patch.name).trim();
    if (patch.coef !== undefined) { const cf = cleanCoef(patch.coef); if (!Number.isNaN(cf)) n.coef = cf; }
    if (patch.code !== undefined) { const cd = cleanCode(patch.code); if (cd) n.code = cd; else delete n.code; }
    if (patch.mode !== undefined && MODES.includes(patch.mode)) n.mode = patch.mode;
    if (patch.sem !== undefined && SEMESTERS.includes(patch.sem)) n.sem = patch.sem;
    if (patch.target !== undefined) { const t = parseAmount(patch.target); if (t > 0) n.target = t; else if (patch.target === '' || patch.target === null) delete n.target; }
    return n;
  });
}
export const deleteCourse = (plan, id) => put(plan, { courses: schoolOf(plan).courses.filter((c) => c.id !== id) });

// ── grades ──
export function addGrade(plan, courseId, { label, score, weight, part }, id = uid()) {
  const course = schoolOf(plan).courses.find((c) => c.id === courseId);
  const pt = part && course ? (course.parts || []).find((x) => x.id === part) : null;
  const blank = weight === undefined || weight === null || String(weight).trim() === '';
  const s = parseAmount(score), w = parseAmount(blank && pt ? pt.weight : weight);
  if (!course || (part && !pt) || !String(label || '').trim() || !(s >= 0) || s > schoolOf(plan).max || !(w > 0) || w > 100) return { plan, id: null };
  return { plan: mapCourse(plan, courseId, (c) => ({ ...c, grades: [...c.grades, { id, label: String(label).trim(), score: s, weight: w, ...(pt ? { part: pt.id } : {}) }] })), id };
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
      if (patch.part !== undefined) { if (!patch.part) delete n.part; else if ((c.parts || []).some((x) => x.id === patch.part)) n.part = patch.part; }
      return n;
    })
  }));
}
export const deleteGrade = (plan, courseId, id) => mapCourse(plan, courseId, (c) => ({ ...c, grades: c.grades.filter((g) => g.id !== id) }));

// ── evaluation scheme (the percentages, set before there are grades) ──
export function addPart(plan, courseId, { label, weight }, id = uid()) {
  const course = schoolOf(plan).courses.find((c) => c.id === courseId);
  const lb = String(label || '').trim(); const w = parseAmount(weight);
  if (!course || !lb || !(w > 0) || w > 100) return { plan, id: null };
  return { plan: mapCourse(plan, courseId, (c) => ({ ...c, parts: [...(c.parts || []), { id, label: lb, weight: w }] })), id };
}
export function editPart(plan, courseId, id, patch) {
  return mapCourse(plan, courseId, (c) => {
    const cur = (c.parts || []).find((p) => p.id === id);
    if (!cur) return c;
    const n = { ...cur };
    if (patch.label !== undefined && String(patch.label).trim()) n.label = String(patch.label).trim();
    if (patch.weight !== undefined) { const w = parseAmount(patch.weight); if (w > 0 && w <= 100) n.weight = w; }
    // the grades that belong to the part always count what the part is worth, so changing the percentage is enough
    const grades = n.weight !== cur.weight ? c.grades.map((g) => (g.part === id ? { ...g, weight: n.weight } : g)) : c.grades;
    return { ...c, parts: c.parts.map((p) => (p.id === id ? n : p)), grades };
  });
}
// Deleting a part keeps its grades and its dates (they just stop pointing at it).
export const deletePart = (plan, courseId, id) => mapCourse(plan, courseId, (c) => ({ ...c, parts: (c.parts || []).filter((p) => p.id !== id), grades: c.grades.map((g) => { if (g.part !== id) return g; const { part: _p, ...rest } = g; return rest; }), deadlines: (c.deadlines || []).map((d) => { if (d.part !== id) return d; const { part: _p, ...rest } = d; return rest; }) }));
// Each part with its grades: { part, grades, score } (score = weighted average of its grades, null when none yet).
export function partsStatus(course) {
  return (course.parts || []).map((part) => {
    const grades = course.grades.filter((g) => g.part === part.id);
    const w = grades.reduce((x, g) => x + g.weight, 0);
    return { part, grades, score: w > 0 ? round2(grades.reduce((x, g) => x + g.score * g.weight, 0) / w) : null };
  });
}
export const partsTotal = (course) => round2((course.parts || []).reduce((x, p) => x + p.weight, 0));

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
export function overall(plan, sem) {
  const s = schoolOf(plan);
  const list = coursesOf(plan, sem);
  let num = 0, den = 0, bestN = 0, worstN = 0;
  list.forEach((c) => {
    const st = courseStats(c, s);
    if (st.avg === null) return;
    num += st.avg * c.coef; den += c.coef;
    bestN += st.best * c.coef; worstN += st.worst * c.coef;
  });
  return { avg: den ? round2(num / den) : null, best: den ? round2(bestN / den) : null, worst: den ? round2(worstN / den) : null, graded: list.filter((c) => c.grades.length).length, courses: list.length, pass: s.pass, max: s.max };
}

// Pending work for school: open items of the area that carries the school name.
export const schoolAreaId = (plan) => { const a = (plan.areas || []).find((x) => x.id === 'school' || /school|escuela|colegio|universidad|facultad|cours/i.test(x.name)); return a ? a.id : null; };
export function pendingTasks(plan, today) {
  const id = schoolAreaId(plan);
  if (!id) return [];
  const rank = (i) => (i.day === 'later' ? '9999' : i.day) + String(typeof i.at === 'number' ? i.at : 9999).padStart(5, '0');
  return plan.items.filter((i) => i.area === id && !i.done).map((i) => ({ ...i, overdue: i.day !== 'later' && i.day < today })).sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
}

// ── deadlines (exams, deliveries) ──
export const DEADLINE_KINDS = ['exam', 'cc', 'delivery', 'other'];
export const DEADLINE_KIND_ES = { exam: 'Examen', cc: 'Control continuo', delivery: 'Entrega', other: 'Fecha' };
// What kind of date a part of the evaluation usually is, from its name.
export const kindForPart = (label) => (/exam/i.test(label) ? 'exam' : /projet|proyecto|rapport|informe|m[ée]moire|soutenance/i.test(label) ? 'delivery' : /contr[oô]le|continu|cc\b/i.test(label) ? 'cc' : 'other');
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const validTime = (t) => TIME.test(String(t || ''));
const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const validDay = (d) => ISO_DAY.test(String(d || ''));
export function addDeadline(plan, courseId, { label, date, kind = 'exam', note, time, part }, id = uid()) {
  const course = schoolOf(plan).courses.find((c) => c.id === courseId);
  const lb = String(label || '').trim();
  const pt = part && course ? (course.parts || []).find((x) => x.id === part) : null;
  const hasTime = time !== undefined && time !== null && String(time).trim() !== '';
  if (!course || !lb || !validDay(date) || !DEADLINE_KINDS.includes(kind) || (part && !pt) || (hasTime && !validTime(time))) return { plan, id: null };
  const d = { id, label: lb, date, kind, ...(hasTime ? { time } : {}), ...(pt ? { part: pt.id } : {}), ...(String(note || '').trim() ? { note: String(note).trim() } : {}) };
  return { plan: mapCourse(plan, courseId, (c) => ({ ...c, deadlines: [...(c.deadlines || []), d] })), id };
}
export function editDeadline(plan, courseId, id, patch) {
  return mapCourse(plan, courseId, (c) => ({
    ...c,
    deadlines: (c.deadlines || []).map((d) => {
      if (d.id !== id) return d;
      const n = { ...d };
      if (patch.label !== undefined && String(patch.label).trim()) n.label = String(patch.label).trim();
      if (patch.date !== undefined && validDay(patch.date)) n.date = patch.date;
      if (patch.kind !== undefined && DEADLINE_KINDS.includes(patch.kind)) n.kind = patch.kind;
      if (patch.time !== undefined) { if (patch.time === '' || patch.time === null) delete n.time; else if (validTime(patch.time)) n.time = patch.time; }
      if (patch.part !== undefined) { if (!patch.part) delete n.part; else if ((c.parts || []).some((x) => x.id === patch.part)) n.part = patch.part; }
      if (patch.note !== undefined) { if (String(patch.note).trim()) n.note = String(patch.note).trim(); else delete n.note; }
      return n;
    })
  }));
}
export const deleteDeadline = (plan, courseId, id) => mapCourse(plan, courseId, (c) => ({ ...c, deadlines: (c.deadlines || []).filter((d) => d.id !== id) }));

const dayNum = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
export const daysUntil = (date, today) => Math.round(dayNum(date) - dayNum(today));
// Every deadline from today on (or the ones already past when withPast), soonest first: [{ course, deadline, days }]
export function upcoming(plan, today, { withPast = false } = {}) {
  const out = [];
  schoolOf(plan).courses.forEach((course) => (course.deadlines || []).forEach((deadline) => {
    const days = daysUntil(deadline.date, today);
    if (days >= 0 || withPast) out.push({ course, deadline, days });
  }));
  return out.sort((a, b) => a.days - b.days || (a.deadline.time || '99:99').localeCompare(b.deadline.time || '99:99'));
}
// The deadlines that fall on one day (exams first), so the month calendars can draw them: [{ course, deadline }]
export function deadlinesOn(plan, iso) {
  const out = [];
  schoolOf(plan).courses.forEach((course) => (course.deadlines || []).forEach((deadline) => { if (deadline.date === iso) out.push({ course, deadline }); }));
  return out.sort((a, b) => (a.deadline.kind === 'exam' ? 0 : 1) - (b.deadline.kind === 'exam' ? 0 : 1) || (a.deadline.time || '99:99').localeCompare(b.deadline.time || '99:99'));
}
export const nextDeadline = (course, today) => (course.deadlines || []).map((deadline) => ({ deadline, days: daysUntil(deadline.date, today) })).filter((x) => x.days >= 0).sort((a, b) => a.days - b.days)[0] || null;
// The next date set on a part of the evaluation (or the latest one when all are past), so a slot can show it.
export function partDeadline(course, partId, today) {
  const mine = (course.deadlines || []).filter((d) => d.part === partId).map((deadline) => ({ deadline, days: daysUntil(deadline.date, today) }));
  if (!mine.length) return null;
  const fut = mine.filter((x) => x.days >= 0).sort((a, b) => a.days - b.days);
  return fut[0] || mine.sort((a, b) => b.days - a.days)[0];
}
export const daysText = (n) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : n < 0 ? `hace ${-n} d` : `en ${n} días`);

// A course by its id, its folder code or its name (case-insensitive), so a conversation can say "26_S1_POO" or "POO".
export function courseByRef(plan, ref) {
  const r = String(ref || '').trim().toLowerCase();
  if (!r) return null;
  const cs = schoolOf(plan).courses;
  return cs.find((c) => c.id === r) || cs.find((c) => (c.code || '').toLowerCase() === r) || cs.find((c) => c.name.toLowerCase() === r)
    || cs.find((c) => (c.code || '').toLowerCase().endsWith(`_${r}`)) || cs.find((c) => c.name.toLowerCase().includes(r)) || null;
}
// Folder of a course's conversation on this computer: the courses root (set on the Mac) + the course code.
export const courseDir = (course, root) => (course && course.code && root ? `${String(root).replace(/\/+$/, '')}/${course.code}` : '');

// The 2026-2027 Master courses (MCC M1 MIAGE en alternance), to load in one tap: [code, name, mode, ECTS, [[part, weight %]…]].
// ECTS become the course coefficient (that is how the semester and the year average are weighted). Every one stays editable and deletable.
// Analyse financière really counts as the best of (40% CC + 60% exam) and the exam alone; the app has no "best of" rule, so it keeps the two parts.
// Systèmes d'information avancés 1 is 100% exam (the user's correction of the published table).
const CC = 'Contrôle continu'; const EX = 'Examen'; const PR = 'Projet';
export const SEED_COURSES = [
  ['26_S1_ANGLAIS1', 'Anglais 1', 'proyecto', 2, [[CC, 100]]],
  ['26_S1_ML', 'Introduction to machine learning', 'examen', 4, [[PR, 50], [EX, 50]]],
  ['26_S1_MARKETING', 'Marketing', 'examen', 3, [[CC, 50], [EX, 50]]],
  ['26_S1_DROIT', 'Notions générales de droit', 'examen', 3, [[CC, 50], [EX, 50]]],
  ['26_S1_ORGA_COM', 'Organisation et communication', 'proyecto', 3, [[CC, 100]]],
  ['26_S1_POO', 'Programmation objet avancée', 'mixto', 3, [[CC, 40], [EX, 60]]],
  ['26_S1_SGBD', 'Systèmes de gestion de bases de données', 'examen', 3, [[EX, 100]]],
  ['26_S1_SIA1', "Systèmes d'information avancés 1", 'examen', 5, [[EX, 100]]],
  ['26_S1_SAR', 'Systèmes et algorithmiques répartis', 'examen', 4, [[EX, 100]]],
  ['26_S2_ANALYSE_FIN', 'Analyse financière', 'examen', 3, [['Contrôle continu (cuenta solo si te favorece)', 40], [EX, 60]]],
  ['26_S2_ANGLAIS2', 'Anglais 2', 'proyecto', 2, [[CC, 100]]],
  ['26_S2_IA', 'Artificial intelligence and reasoning', 'examen', 4, [[PR, 30], [EX, 70]]],
  ['26_S2_DECISION', 'Décision collective, décision multicritère', 'examen', 3, [[CC, 30], [EX, 70]]],
  ['26_S2_JEUX_ENTREPRISES', "Jeux d'entreprises", 'proyecto', 2, [[CC, 100]]],
  ['26_S2_LOGISTIQUE', 'Logistique et gestion de production', 'examen', 3, [[PR, 50], [EX, 50]]],
  ['26_S2_WEB', 'Programmation web', 'proyecto', 3, [[CC, 20], [PR, 80]]],
  ['26_S2_SECURITE', "Sécurité des systèmes d'information et réseaux", 'examen', 4, [[CC, 60], [EX, 40]]],
  ['26_S2_SIA2', "Systèmes d'information avancés 2", 'proyecto', 3, [[PR, 100]]],
  ['26_ANUAL_MEMOIRE', 'Mémoire', 'proyecto', 3, []]
];
const withParts = (plan, id, parts) => parts.reduce((p, [label, weight]) => addPart(p, id, { label, weight }).plan, plan);
// Adds the courses that are not there yet (matched by code), with their ECTS and evaluation parts; never touches the ones that exist.
export function seedCourses(plan) {
  let p = plan; let added = 0;
  const have = new Set(schoolOf(plan).courses.map((c) => (c.code || '').toLowerCase()));
  SEED_COURSES.forEach(([code, name, mode, ects, parts]) => {
    if (have.has(code.toLowerCase())) return;
    const r = addCourse(p, { name, coef: ects, code, mode, sem: semOf({ code }) });
    p = withParts(r.plan, r.id, parts); added += 1;
  });
  return { plan: p, added };
}

// For courses that already exist (matched by code): put the ECTS as coefficient when it is still the default 1, and the evaluation parts when the
// course has none. Anything the user already set is left alone. Returns how many courses changed.
export function applyMcc(plan) {
  let p = plan; let changed = 0;
  SEED_COURSES.forEach(([code, , , ects, parts]) => {
    const c = schoolOf(p).courses.find((x) => (x.code || '').toLowerCase() === code.toLowerCase());
    if (!c) return;
    let touched = false;
    if (c.coef === 1 && ects !== 1) { p = editCourse(p, c.id, { coef: ects }); touched = true; }
    if (!(c.parts || []).length && parts.length) { p = withParts(p, c.id, parts); touched = true; }
    if (touched) changed += 1;
  });
  return { plan: p, changed };
}
// The grade of a part, typed straight into its slot: creates it, changes it, or removes it when the box is emptied.
// A part with several grades (for example three TPs inside the continuous control) is left alone: edit those one by one.
export function setPartScore(plan, courseId, partId, score) {
  const course = schoolOf(plan).courses.find((c) => c.id === courseId);
  const part = course && (course.parts || []).find((p) => p.id === partId);
  if (!part) return plan;
  const mine = course.grades.filter((g) => g.part === partId);
  if (mine.length > 1) return plan;
  const blank = score === undefined || score === null || String(score).trim() === '';
  if (blank) return mine.length ? deleteGrade(plan, courseId, mine[0].id) : plan;
  const v = parseAmount(score);
  if (!(v >= 0) || v > schoolOf(plan).max) return plan;
  if (mine.length) return editGrade(plan, courseId, mine[0].id, { score: v, weight: part.weight });
  return addGrade(plan, courseId, { label: part.label, score: v, weight: part.weight, part: partId }).plan;
}
// The single grade of a part, or the average of several; null when there is none.
export const partScore = (course, partId) => { const st = partsStatus(course).find((x) => x.part.id === partId); return st ? st.score : null; };
export const partGradeCount = (course, partId) => course.grades.filter((g) => g.part === partId).length;
// The two things that matter most at a glance: a course that is only an exam, and how its grade is split.
export const isExamOnly = (course) => (course.parts || []).length === 1 && /exam/i.test(course.parts[0].label);
export const splitText = (course) => (course.parts || []).map((p) => `${p.label.replace(/\s*\(.*\)\s*$/, '')} ${p.weight % 1 ? p.weight : Math.round(p.weight)}%`).join(' · ');

// How many seeded courses still lack their ECTS or parts (to offer the button only when it would do something).
export const mccPending = (plan) => applyMcc(plan).changed;

// ── pending school work, tied to a course ──
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Words people use for a course that are not in its name or code.
const ALIASES = { droit: ['derecho'], marketing: ['mkt'], anglais: ['english', 'ingles', 'inglés'], poo: ['java'], ml: ['machine learning'], sar: ['distribues', 'distribuidos', 'repartis'], sgbd: ['bdd', 'sql', 'bases de datos', 'base de datos'], web: ['programacion web'], securite: ['seguridad'], logistique: ['logistica'], memoire: ['memoria', 'tfm'] };
// The course a task text probably belongs to ("TP ML pt.1" -> ML, "Derecho pt.2" -> Droit), or null when nothing clear.
export function suggestCourse(plan, text) {
  const t = ` ${norm(text).replace(/[^a-z0-9]+/g, ' ')} `;
  if (!t.trim()) return null;
  const hits = [];
  schoolOf(plan).courses.forEach((c) => {
    const words = new Set();
    const tail = (c.code || '').split('_').slice(2).join('_').toLowerCase();
    if (tail) { words.add(norm(tail).replace(/_/g, ' ')); (ALIASES[norm(tail).replace(/\d+$/, '')] || []).forEach((a) => words.add(norm(a))); }
    norm(c.name).split(/[^a-z0-9]+/).filter((w) => w.length >= 5).forEach((w) => words.add(w));
    if (words.size === 0) return;
    // every word of the course that the text contains counts for its length: "Programmation web" beats "Programmation objet" on "programmation web"
    const score = [...words].filter((w) => w && t.includes(` ${w} `)).reduce((x, w) => x + w.length, 0);
    if (score > 0) hits.push({ c, score });
  });
  if (hits.length === 0) return null;
  hits.sort((a, b) => b.score - a.score);
  return hits.length > 1 && hits[0].score === hits[1].score ? null : hits[0].c;
}
// Tie a task (a block of the plan) to a course, or untie it with ''. The task goes to the School area's courses only if the course exists.
export function setTaskCourse(plan, itemId, courseId) {
  const it = (plan.items || []).find((i) => i.id === itemId);
  if (!it) return plan;
  if (courseId && !schoolOf(plan).courses.some((c) => c.id === courseId)) return plan;
  const { course: _c, ...rest } = it;
  const next = courseId ? { ...rest, course: courseId } : rest;
  return { ...plan, items: plan.items.map((i) => (i.id === itemId ? next : i)) };
}
// Pending tasks grouped by course (highest coefficient first), then the ones with no course: { groups: [{ course, tasks }], loose: [tasks] }.
export function tasksByCourse(plan, today) {
  const all = pendingTasks(plan, today);
  const cs = byCoef(schoolOf(plan).courses);
  const groups = cs.map((course) => ({ course, tasks: all.filter((t) => t.course === course.id) })).filter((g) => g.tasks.length);
  const known = new Set(cs.map((c) => c.id));
  return { groups, loose: all.filter((t) => !t.course || !known.has(t.course)) };
}

// How much a course weighs: its coefficient over the total of its semester (5/30), and that as a percentage.
// The annual course (the Mémoire) has no semester of its own, so it is measured against the whole year.
export function semShare(plan, course) {
  const sem = semOf(course);
  const pool = sem === 'anual' ? schoolOf(plan).courses : coursesOf(plan, sem);
  const den = pool.reduce((x, c) => x + c.coef, 0);
  return { num: course.coef, den, pct: den > 0 ? Math.round((course.coef / den) * 1000) / 10 : 0, scope: sem === 'anual' ? 'año' : 'semestre' };
}

// ── the Fechas view: timeline and month. Read-only over the plan: it never changes a block or a date. ──
// A calendar block that IS a test (its title starts like one): "CONTROL Java project", "CC: Programmation…", "Examen oral". A study session that only mentions one does not count.
const TEST_TITLE = /^\s*(control\b|contr[oô]le\b|cc\b|examen\b|exam\b|partiel\b|soutenance\b|oral\b|[ée]crit\b|ds\b)/i;
export const testKind = (text) => (/^\s*(cc\b|control\b|contr[oô]le\b|ds\b)/i.test(text) ? 'cc' : /^\s*soutenance/i.test(text) ? 'delivery' : 'exam');
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const hhmm = (at) => (typeof at === 'number' ? `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}` : '');
// School blocks from today on, sorted: { tests: calendar blocks that are tests, study: sessions and tasks (classes are left out) }.
export function schoolBlocks(plan, today) {
  const area = schoolAreaId(plan);
  const known = new Set(schoolOf(plan).courses.map((c) => c.id));
  const courseFor = (it) => (it.course && known.has(it.course) ? schoolOf(plan).courses.find((c) => c.id === it.course) : suggestCourse(plan, it.text));
  const tests = []; const study = [];
  (plan.items || []).forEach((it) => {
    if (!(it.area === area || (it.course && known.has(it.course))) || !isDay(it.day) || it.day < today) return;
    const entry = { item: it, date: it.day, time: hhmm(it.at), course: courseFor(it) };
    if (TEST_TITLE.test(it.text || '')) tests.push(entry);
    else if (it.kind !== 'meeting' && !/^clase\b/i.test(it.note || '') && !it.done) study.push(entry);
  });
  const order = (a, b) => (a.date + (a.time || '99:99') < b.date + (b.time || '99:99') ? -1 : 1);
  return { tests: tests.sort(order), study: study.sort(order) };
}
// The timeline from today: one entry per day that has something: { date, days, deadlines: [{ course, deadline, prep }], tests, study }.
// prep: how many study sessions of that course are planned before the deadline. tests: calendar tests that have no date saved in School.
// It reaches as far as the last deadline or test (or a week when there is none), so far-away tasks do not stretch it.
export function timeline(plan, today) {
  const dls = upcoming(plan, today);
  const { tests, study } = schoolBlocks(plan, today);
  const orphan = tests.filter((t) => !dls.some((d) => d.deadline.date === t.date && (!t.course || d.course.id === t.course.id)));
  const lastKey = [...dls.map((d) => d.deadline.date), ...orphan.map((t) => t.date)].sort().at(-1);
  const until = lastKey || addIso(today, 7);
  const days = new Map();
  const at = (date) => { if (!days.has(date)) days.set(date, { date, days: daysUntil(date, today), deadlines: [], tests: [], study: [] }); return days.get(date); };
  dls.forEach(({ course, deadline }) => {
    const prep = study.filter((s) => s.course && s.course.id === course.id && (s.date < deadline.date || (s.date === deadline.date && (!deadline.time || (s.time && s.time < deadline.time))))).length;
    at(deadline.date).deadlines.push({ course, deadline, prep });
  });
  orphan.forEach((t) => at(t.date).tests.push(t));
  study.filter((s) => s.date <= until).forEach((s) => at(s.date).study.push(s));
  return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
const addIso = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
// Courses of a semester that have no date from today on.
export const undated = (plan, sem, today) => byCoef(coursesOf(plan, sem)).filter((c) => !(c.deadlines || []).some((d) => d.date >= today));
// Month grid, Monday first: weeks of 7 cells, each an ISO day or null.
export function monthCells(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: total }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

// ── risk warnings (the regulation: a course under 6/20 is "ajourné", a semester under 10/20 too; the Mémoire needs 10/20) ──
export const floorOf = (course, school) => (semOf(course) === 'anual' ? school.pass : round2((6 * school.max) / 20));
// level: 'none' (no grades) | 'ok' | 'low' (under the pass mark but above the floor: the semester can make up for it) |
//        'danger' (under the floor today, still recoverable) | 'ajourne' (under the floor for good: even a perfect rest does not reach it).
// needFloor: the average needed on what is left just to avoid being ajourné (null when nothing is left or it is already safe).
export function courseRisk(course, school) {
  const st = courseStats(course, school); const floor = floorOf(course, school);
  if (st.status === 'none') return { level: 'none', floor, needFloor: null };
  let needFloor = null;
  if (st.remaining > 0.0001) { const sum = course.grades.reduce((s, g) => s + g.score * g.weight, 0); const n = round2((floor * 100 - sum) / st.remaining); if (n > 0) needFloor = n; }
  const lost = st.best !== null && st.best < floor;
  const level = lost || (st.status === 'closed' && st.final < floor) ? 'ajourne' : st.status !== 'closed' && st.avg < floor ? 'danger' : (st.status === 'closed' ? st.final : st.avg) < school.pass ? 'low' : 'ok';
  return { level, floor, needFloor: lost ? null : needFloor };
}
export const mentionOf = (avg, max = 20) => { if (avg === null || avg === undefined) return null; const n = (avg * 20) / max; return n >= 16 ? 'Très Bien' : n >= 14 ? 'Bien' : n >= 12 ? 'Assez Bien' : n >= 10 ? 'Passable' : null; };
// Everything to watch: courses in trouble (worst first), semesters under the pass mark, and the year so far.
// The year average weighted by coefficient (ECTS) over all graded courses is the official formula (57 × without Mémoire + 3 × Mémoire) / 60 once everything is graded.
export function risks(plan) {
  const sch = schoolOf(plan);
  const rank = { ajourne: 0, danger: 1, low: 2 };
  const courses = sch.courses.map((course) => ({ course, ...courseRisk(course, sch) })).filter((r) => r.level in rank).sort((a, b) => rank[a.level] - rank[b.level] || b.course.coef - a.course.coef);
  const semesters = ['S1', 'S2'].map((sem) => ({ sem, avg: overall(plan, sem).avg })).filter((s) => s.avg !== null && s.avg < sch.pass);
  const y = overall(plan);
  return { courses, semesters, year: { avg: y.avg, graded: y.graded, courses: y.courses, mention: mentionOf(y.avg, sch.max) } };
}
