// "Proponer sesiones": study blocks laid backwards from each exam or delivery. Pure: it only PROPOSES; nothing is created until the user accepts,
// and accepting only adds new blocks (it never moves or edits an existing one).
//
// Days of study a test needs: by what it is worth inside its course (80%+ → 4, 50%+ → 3, 25%+ → 2, less → 1), plus 1 if the course coefficient is over 3.
// Placement: the day before is a short review (60 min), the rest are 90 min, every other day inside the two weeks before; weekdays 18:00–22:00,
// weekends 10:00–19:00; never on top of classes, meetings, fixed events or other blocks; one session per course per day; at most 3 h of study a day.
import { uid, durOf, addDays, fromIso } from './areaPlan';
import { activeOn } from './scheduler/engine';
import { schoolOf, schoolAreaId, upcoming, schoolBlocks, suggestCourse, kindForPart, daysUntil, validDay, validTime } from './school';

export const WINDOWS = { week: [18 * 60, 22 * 60], weekend: [10 * 60, 19 * 60] };
export const SESSION_MIN = 90;
export const REVIEW_MIN = 60;
export const DAY_CAP_MIN = 180;
const GAP = 15; // breathing room around other blocks

export const daysNeeded = (weight, coef) => (weight >= 80 ? 4 : weight >= 50 ? 3 : weight >= 25 ? 2 : 1) + (coef > 3 ? 1 : 0);

// What a date is worth inside its course: its part's percentage; without a part, the parts of the same type (their average); else 50.
export function weightOf(course, deadline) {
  const parts = course.parts || [];
  const own = deadline.part && parts.find((p) => p.id === deadline.part);
  if (own) return own.weight;
  const same = parts.filter((p) => kindForPart(p.label) === deadline.kind);
  if (same.length) return same.reduce((s, p) => s + p.weight, 0) / same.length;
  return parts.length === 1 ? parts[0].weight : 50;
}

const toMin = (t) => (validTime(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
const TEST_TITLE = /^\s*(control\b|contr[oô]le\b|cc\b|examen\b|exam\b|partiel\b|soutenance\b|oral\b|[ée]crit\b|ds\b)/i;
// Study blocks (sessions and tasks of a course), done or not.
function studyItems(plan) {
  const area = schoolAreaId(plan);
  const ids = new Set(schoolOf(plan).courses.map((c) => c.id));
  return (plan.items || []).filter((it) => (it.area === area || ids.has(it.course)) && validDay(it.day) && it.kind !== 'meeting' && !/^clase\b/i.test(it.note || '') && !TEST_TITLE.test(it.text || ''))
    .map((it) => { const c = ids.has(it.course) ? it.course : (suggestCourse(plan, it.text) || {}).id; return { item: it, courseId: c || null }; });
}

// For one date: how many days it needs, how many already have a session, and from when they count (after the previous test of the same course).
export function studyStatus(plan, today, course, deadline, needOverride) {
  const earlier = [
    ...(course.deadlines || []).filter((d) => d.id !== deadline.id && d.date >= today && d.date < deadline.date).map((d) => ({ date: d.date, time: d.time || '' })),
    ...schoolBlocks(plan, today).tests.filter((t) => t.course && t.course.id === course.id && t.date < deadline.date).map((t) => ({ date: t.date, time: t.time }))
  ].sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
  const prev = earlier.at(-1) || null;
  const counts = (it) => {
    if (it.day < today || it.day >= deadline.date) return false;
    if (!prev) return true;
    if (it.day > prev.date) return true;
    return it.day === prev.date && !!prev.time && typeof it.at === 'number' && it.at > toMin(prev.time);
  };
  const days = new Set(studyItems(plan).filter((s) => s.courseId === course.id && counts(s.item)).map((s) => s.item.day));
  const need = needOverride ?? daysNeeded(weightOf(course, deadline), course.coef);
  return { need, have: days.size, missing: Math.max(0, need - days.size), taken: days, after: prev, weight: weightOf(course, deadline) };
}

// What already occupies a day, in minutes: blocks with a time (not the ones IRIS runs on its own) and the fixed events of that day.
export function busyOn(plan, iso) {
  const out = (plan.items || []).filter((i) => i.day === iso && typeof i.at === 'number' && !(i.iris && i.iris.launch)).map((i) => [i.at, i.at + durOf(i)]);
  ((plan.scheduler && plan.scheduler.fixed) || []).filter((f) => activeOn(f, iso)).forEach((f) => { const a = toMin(f.from), b = toMin(f.to); if (a !== null && b !== null && b > a) out.push([a, b]); });
  return out;
}
export const overlaps = (busy, at, dur) => busy.some(([a, b]) => at < b && at + dur > a);
const isWeekend = (iso) => [0, 6].includes(fromIso(iso).getDay());
function firstSlot(busy, iso, dur, notBefore) {
  const [from, to] = isWeekend(iso) ? WINDOWS.weekend : WINDOWS.week;
  const padded = busy.map(([a, b]) => [a - GAP, b + GAP]);
  for (let at = from; at + dur <= to; at += 15) if (at >= notBefore && !overlaps(padded, at, dur)) return at;
  return null;
}
const shortName = (c) => ((c.code || '').split('_').slice(2).join(' ') || c.name);

// Proposals for the given dates (ids), the ones that weigh most first. need: { deadlineId: days } overrides the rule.
// Returns { proposals: [{ key, deadlineId, courseId, courseName, label, date, at, dur, text, due }], groups: [{ deadlineId, course, deadline, need, have, placed, missing }] }.
export function propose(plan, today, nowMin, ids, need = {}) {
  const list = upcoming(plan, today).filter((e) => ids.includes(e.deadline.id) && e.days > 0)
    .map((e) => ({ ...e, st: studyStatus(plan, today, e.course, e.deadline, need[e.deadline.id]) }))
    .sort((a, b) => b.st.weight * b.course.coef - a.st.weight * a.course.coef || a.days - b.days);
  const extra = {}; // date -> [[from, to]] added by this proposal
  const load = {};
  studyItems(plan).forEach((s) => { load[s.item.day] = (load[s.item.day] || 0) + (typeof s.item.at === 'number' ? durOf(s.item) : 60); });
  const courseDays = {};
  const proposals = []; const groups = [];
  list.forEach(({ course, deadline, days, st }) => {
    const lower = st.after && st.after.date > today ? st.after.date : today;
    const used = courseDays[course.id] || (courseDays[course.id] = new Set());
    st.taken.forEach((d) => used.add(d));
    const order = [1, 3, 5, 7, 9, 11, 13, 2, 4, 6, 8, 10, 12, 14];
    for (let n = 15; n <= days; n += 1) order.push(n);
    const picked = [];
    for (const off of order) {
      if (picked.length >= st.missing) break;
      if (off > days) continue;
      const date = addDays(deadline.date, -off);
      if (date < lower || used.has(date)) continue;
      const dur = off === 1 ? REVIEW_MIN : SESSION_MIN;
      if ((load[date] || 0) + dur > DAY_CAP_MIN) continue;
      const notBefore = date === today ? nowMin + 30 : st.after && st.after.date === date && st.after.time ? toMin(st.after.time) + 120 : 0;
      const at = firstSlot([...busyOn(plan, date), ...(extra[date] || [])], date, dur, notBefore);
      if (at === null) continue;
      (extra[date] || (extra[date] = [])).push([at, at + dur]);
      load[date] = (load[date] || 0) + dur;
      used.add(date);
      picked.push({ date, at, dur });
    }
    picked.sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((p, i) => proposals.push({
      key: `${deadline.id}:${p.date}`, deadlineId: deadline.id, courseId: course.id, courseName: course.name, label: deadline.label, due: deadline.date,
      date: p.date, at: p.at, dur: p.dur, text: `Estudiar ${shortName(course)}: sesión ${st.have + i + 1}/${Math.max(st.need, st.have + picked.length)} · ${deadline.label}`
    }));
    groups.push({ deadlineId: deadline.id, course, deadline, days, need: st.need, have: st.have, missing: st.missing, placed: picked.length });
  });
  return { proposals, groups: groups.sort((a, b) => a.days - b.days) };
}

// Creates the accepted sessions as new School blocks tied to their course. Nothing existing changes; nothing opens by itself.
export function createSessions(plan, sessions, makeId = uid) {
  const area = schoolAreaId(plan);
  const ok = (sessions || []).filter((s) => validDay(s.date) && Number.isInteger(s.at) && s.at >= 0 && s.at < 24 * 60 && s.dur > 0);
  if (!area || !ok.length) return plan;
  const items = ok.map((s) => ({ id: makeId(), area, text: s.text, done: false, day: s.date, at: s.at, dur: s.dur, course: s.courseId, src: 'plan de estudio', note: `Para ${s.label} del ${s.due}` }));
  return { ...plan, items: [...plan.items, ...items] };
}
export { daysUntil };
