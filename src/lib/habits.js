import { isoOf, addDays } from './areaPlan';

// The weekly goals, as check marks: so many times a week, ticked with one tap. Each week starts on Monday and starts again at zero.
// Stored flat in plan.habits as { 'gym:2026-12-21': 2 } (the Monday of the week), so two devices merge key by key.
export const HABITS = [
  { id: 'gym', name: 'Gym', per: 3, color: 'var(--mo-gr)' },
  { id: 'sumay', name: 'Videos de Sumay', per: 2, color: 'var(--ch-buy)' }
];

export const mondayOf = (now = new Date()) => addDays(isoOf(now), -((now.getDay() + 6) % 7));
export const habitCount = (plan, id, monday) => Number((plan.habits || {})[`${id}:${monday}`] || 0);

// Tap the i-th check mark: an empty one ticks it (and the ones before it); a ticked one clears it and the ones after.
export const tapHabit = (id, monday, per, i) => (plan) => {
  const n = habitCount(plan, id, monday);
  return { ...plan, habits: { ...(plan.habits || {}), [`${id}:${monday}`]: Math.max(0, Math.min(per, i < n ? i : i + 1)) } };
};

// Everything ticked so far in a year (the small number under each goal).
export const habitYear = (plan, id, year) => Object.entries(plan.habits || {})
  .filter(([k]) => k.startsWith(`${id}:${year}-`))
  .reduce((n, [, v]) => n + Number(v || 0), 0);
