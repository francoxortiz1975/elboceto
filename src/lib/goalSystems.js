// The "system" of an objective (goal.sys): how it breaks down, and the weekly actions that move it.
//   type: 'formula' | 'funnel' | 'habit' | 'savings' | 'steps'
//   actions: [{ id, text, perWeek, words? }]   what to do each week (words: calendar blocks whose title matches count too)
//   log: { actionId: ['AAAA-MM-DD', …] }       days ticked by hand
// The map measures consistency (did you do your actions); the result of each objective is inside its own page.
import { uid, addDays, isoOf, fromIso, durOf } from './areaPlan';
import { allGoals } from './goals';
import { savingsTotal, savingsTarget } from './savings';
import { parseAmount, round2 } from './finance';

export const TYPES = {
  formula: ['Fórmula', 'precio × cantidad, por ejemplo ingresos por consulta'],
  funnel: ['Embudo', 'cuánto hacer para que salgan tantos registros o clientes'],
  habit: ['Hábito', 'algo que se repite cada semana'],
  savings: ['Ahorro', 'juntar una cantidad antes de una fecha'],
  steps: ['Pasos', 'hitos que se tachan']
};
const num = (v, fallback = 0) => { const n = parseAmount(v); return Number.isNaN(n) ? fallback : n; };

export const defaultSys = (type) => ({
  type, actions: [], log: {},
  ...(type === 'formula' ? { target: 0, unit: 'USD', levers: [{ id: uid(), name: 'Consultas', rate: 1, qty: 0, current: 0 }], groups: [] } : {}),
  ...(type === 'funnel' ? { target: 0, current: 0, unit: 'registros', what: 'reel', yields: [{ id: uid(), name: 'vistas por reel', value: 0 }, { id: uid(), name: 'se registran (%)', value: 0, percent: true }] } : {}),
  ...(type === 'savings' ? { target: 0 } : {}),
  ...(type === 'steps' ? { steps: [] } : {})
});

// A first guess from the title, only to pre-select the type in the picker.
export function suggestType(text) {
  const t = String(text || '').toLowerCase();
  if (/mrr|ingres|factur|usd|revenue/.test(t)) return 'formula';
  if (/sign ?ups|registros|usuarios|users|seguidores|clientes/.test(t)) return 'funnel';
  if (/ahorr|save|saving/.test(t)) return 'savings';
  if (/x ?week|por semana|veces|gym|deporte|sport/.test(t)) return 'habit';
  return 'steps';
}

export const goalById = (plan, id) => allGoals(plan).find((g) => g.id === id) || null;
export const sysOf = (goal) => (goal && goal.sys && TYPES[goal.sys.type] ? goal.sys : null);
// Replaces the system of one goal with fn(current system).
export function updateSys(plan, id, fn) {
  return { ...plan, goals: allGoals(plan).map((g) => (g.id === id ? { ...g, sys: fn(sysOf(g) || defaultSys(suggestType(g.text))) } : g)) };
}
export const setType = (plan, id, type) => updateSys(plan, id, (s) => ({ ...defaultSys(type), actions: s.actions || [], log: s.log || {} }));

// ── actions and consistency ──
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const matches = (text, words) => String(words || '').split(',').map((w) => norm(w).trim()).filter(Boolean).some((w) => norm(text).includes(w));

// The map and the weekly actions start again every Monday.
export const mondayOf = (day) => addDays(day, -((fromIso(day).getDay() + 6) % 7));

// Days (unique) on which an action was done inside [from, to]: ticked by hand, or a done block of the calendar linked to it or matching its words.
export function tickedDays(plan, habit) {
  // days ticked by hand in an objective of the habit's area whose action is about that habit: the Motor counts them too
  return allGoals(plan).filter((goal) => goal.area === habit.area && sysOf(goal)).flatMap((goal) => (sysOf(goal).actions || [])
    .filter((a) => a.words && matches(habit.name, a.words)).flatMap((a) => (sysOf(goal).log || {})[a.id] || []));
}

export function doneDays(plan, goal, action, from, to) {
  const days = new Set((((sysOf(goal) || {}).log || {})[action.id] || []).filter((d) => d >= from && d <= to));
  plan.items.forEach((i) => {
    if (!i.done || !(i.day >= from && i.day <= to)) return;
    if ((i.goal === goal.id && i.goalAction === action.id) || (action.words && matches(i.text, action.words))) days.add(i.day);
  });
  return [...days].sort();
}

export function toggleLog(plan, goalId, actionId, date) {
  return updateSys(plan, goalId, (s) => {
    const had = (s.log || {})[actionId] || [];
    return { ...s, log: { ...(s.log || {}), [actionId]: had.includes(date) ? had.filter((d) => d !== date) : [...had, date].sort().slice(-200) } };
  });
}

export function addAction(plan, goalId, { text, perWeek = 1, words = '' }) {
  const clean = String(text || '').trim();
  const n = Math.max(1, Math.min(7, Math.round(num(perWeek, 1))));
  if (!clean) return plan;
  return updateSys(plan, goalId, (s) => ({ ...s, actions: [...(s.actions || []), { id: uid(), text: clean.slice(0, 80), perWeek: n, ...(String(words).trim() ? { words: String(words).trim() } : {}) }] }));
}
export const removeAction = (plan, goalId, actionId) => updateSys(plan, goalId, (s) => ({ ...s, actions: s.actions.filter((a) => a.id !== actionId) }));

// The last 7 days, today included: done / asked for each action, never over 100 %.
export function goalConsistency(plan, goal, today) {
  const s = sysOf(goal);
  if (!s || !(s.actions || []).length) return null;
  const rows = s.actions.map((a) => { const done = doneDays(plan, goal, a, mondayOf(today), today).length; return { action: a, done, share: Math.min(1, done / a.perWeek) }; });
  return { rows, share: rows.reduce((x, r) => x + r.share, 0) / rows.length };
}
// Week by week (oldest first) for the little history chart.
export function consistencyHistory(plan, goal, today, weeks = 8) {
  return Array.from({ length: weeks }, (_, k) => {
    // past weeks are whole (up to their Sunday); the last one is the week running
    const end = k === weeks - 1 ? today : addDays(mondayOf(today), -7 * (weeks - 1 - k) + 6);
    const c = goalConsistency(plan, goal, end);
    return { end, share: c ? c.share : 0 };
  });
}
// The centre of the home map: this week's consistency. Every area with actions weighs the same.
export function consistency(plan, today) {
  const parts = plan.areas.map((area) => {
    const list = allGoals(plan).filter((g) => g.area === area.id && !g.done).map((g) => goalConsistency(plan, g, today)).filter(Boolean);
    return { area, share: list.length ? list.reduce((s, c) => s + c.share, 0) / list.length : 0, tracked: list.length > 0 };
  });
  const on = parts.filter((p) => p.tracked);
  return { pct: on.length ? Math.round((on.reduce((s, p) => s + p.share, 0) / on.length) * 100) : 0, tracked: on.length, parts };
}

// Every weekly action of an open objective, with whether it was done today and how the week goes: the home's daily check.
export function todayActions(plan, today) {
  return plan.areas.flatMap((area) => allGoals(plan).filter((g) => g.area === area.id && !g.done).flatMap((goal) => ((sysOf(goal) || {}).actions || []).map((action) => {
    const days = doneDays(plan, goal, action, mondayOf(today), today);
    return { area, goal, action, done: days.includes(today), week: days.length };
  }))).sort((a, b) => Number(a.week >= a.action.perWeek) - Number(b.week >= b.action.perWeek));
}
// Ticking from the home only adds or removes the hand tick of today (a day already counted by the calendar stays).

// ── results by type ──
const weeksUntil = (date, today) => (date && date > today ? Math.max(1, Math.round((fromIso(date) - fromIso(today)) / (7 * 86400000) * 10) / 10) : null);
export const WEEKS_PER_MONTH = 4.33;

export function formulaResult(s) {
  const groups = s.groups || [];
  const levers = (s.levers || []).map((l) => {
    const current = groups.length ? groups.reduce((sum, g) => sum + num((g.values || {})[l.id]), 0) : num(l.current);
    const qty = num(l.qty);
    return { ...l, rate: num(l.rate), qty, current, perWeek: Math.ceil(qty / WEEKS_PER_MONTH), amount: round2(num(l.rate) * qty), now: round2(num(l.rate) * current), missing: Math.max(0, qty - current) };
  });
  const planned = round2(levers.reduce((x, l) => x + l.amount, 0));
  const now = round2(levers.reduce((x, l) => x + l.now, 0));
  const target = num(s.target);
  const growth = now > 0 && target > 0 ? target / now : null; // how many times today's volume is needed
  return {
    levers, planned, now, target, gap: Math.max(0, round2(target - now)), covered: target > 0 ? planned / target : 0, growth,
    groups: groups.map((g) => ({ ...g, rows: levers.map((l) => { const current = num((g.values || {})[l.id]); return { lever: l, current, needed: growth ? Math.ceil(current * growth) : null }; }), now: round2(levers.reduce((x, l) => x + l.rate * num((g.values || {})[l.id]), 0)) }))
  };
}

export function funnelResult(s, date, today) {
  const per = (s.yields || []).reduce((x, y) => x * (y.percent ? num(y.value) / 100 : num(y.value)), 1);
  const missing = Math.max(0, num(s.target) - num(s.current));
  const needed = per > 0 && missing > 0 ? Math.ceil(missing / per) : missing ? null : 0;
  const weeks = weeksUntil(date, today);
  return { per: Math.round(per * 100) / 100, missing, needed, weeks, perWeek: needed !== null && weeks ? Math.ceil(needed / weeks) : null };
}

export function savingsResult(plan, s, date, today) {
  const target = num(s.target) || savingsTarget(plan);
  const total = savingsTotal(plan);
  const missing = Math.max(0, round2(target - total));
  const months = date && date > today ? Math.max(1, Math.round((fromIso(date) - fromIso(today)) / (30.44 * 86400000) * 10) / 10) : null;
  return { target, total, missing, months, perMonth: months ? Math.ceil(missing / months) : null };
}

// 0..1 of the result itself (not the effort); null when there is nothing to measure yet.
export function resultShare(plan, goal, today) {
  if (goal.done) return 1;
  const s = sysOf(goal);
  if (!s) return null;
  if (s.type === 'formula') { const r = formulaResult(s); return r.target ? Math.min(1, r.now / r.target) : null; }
  if (s.type === 'funnel') return num(s.target) ? Math.min(1, num(s.current) / num(s.target)) : null;
  if (s.type === 'savings') { const r = savingsResult(plan, s, goal.date, today); return r.target ? Math.max(0, Math.min(1, r.total / r.target)) : null; }
  if (s.type === 'steps') return s.steps.length ? s.steps.filter((x) => x.done).length / s.steps.length : null;
  return null;
}

// ── proposing time for the actions still owed this week (nothing is created until it is accepted) ──
const busy = (plan, day, at, dur) => plan.items.some((i) => i.day === day && typeof i.at === 'number' && at < i.at + durOf(i) && i.at < at + dur);
const windowOf = (day) => { const d = fromIso(day).getDay(); return d === 0 || d === 6 ? [10 * 60, 19 * 60] : [18 * 60, 22 * 60]; };
export function proposeSlots(plan, goal, today, dur = 60) {
  const c = goalConsistency(plan, goal, today);
  if (!c) return [];
  const out = [];
  const habits = ((plan.scheduler || {}).habits || []).filter((h) => h.on !== false && h.area === goal.area);
  c.rows.forEach(({ action, done }) => {
    if (action.words && habits.some((h) => matches(h.name, action.words))) return;
    const planned = plan.items.filter((i) => !i.done && i.goal === goal.id && i.goalAction === action.id && i.day >= today && i.day <= addDays(today, 7)).length;
    let owed = action.perWeek - done - planned;
    for (let k = 1; k <= 7 && owed > 0; k++) {
      const day = addDays(today, k);
      const [from, to] = windowOf(day);
      for (let at = from; at + dur <= to; at += 30) {
        if (busy(plan, day, at, dur) || out.some((o) => o.day === day && at < o.at + o.dur && o.at < at + dur)) continue;
        out.push({ id: `${action.id}:${day}`, actionId: action.id, text: action.text, day, at, dur });
        owed -= 1;
        break;
      }
    }
  });
  return out;
}
export function acceptSlots(plan, goal, slots) {
  const items = slots.map((s) => ({ id: uid(), area: goal.area, text: s.text, done: false, day: s.day, at: s.at, dur: s.dur, goal: goal.id, goalAction: s.actionId, src: 'objetivo' }));
  return { ...plan, items: [...plan.items, ...items] };
}
export const today = () => isoOf(new Date());
