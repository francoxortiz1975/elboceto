// Money put aside, written down one movement at a time (negative = taken out). A top-level key of the plan (plan.savings and
// plan.savingsTarget) on purpose: older copies of the app keep top-level keys they do not know, but would drop them inside plan.finance.
import { uid } from './areaPlan';
import { parseAmount, round2 } from './finance';

const isoRe = /^\d{4}-\d{2}-\d{2}$/;
export const savingsOf = (plan) => (plan && Array.isArray(plan.savings) ? plan.savings : []);
export const savingsSorted = (plan) => savingsOf(plan).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
export const savingsTotal = (plan) => round2(savingsOf(plan).reduce((s, x) => s + x.amount, 0));
export const savingsTarget = (plan) => (plan && plan.savingsTarget > 0 ? plan.savingsTarget : 0);

export function addSaving(plan, { amount, date, note = '' }, id = uid()) {
  const a = parseAmount(amount);
  if (Number.isNaN(a) || a === 0 || !isoRe.test(date || '')) return { plan, id: null };
  const entry = { id, date, amount: a, ...(String(note).trim() ? { note: String(note).trim().slice(0, 80) } : {}) };
  return { plan: { ...plan, savings: [...savingsOf(plan), entry] }, id };
}
export const deleteSaving = (plan, id) => ({ ...plan, savings: savingsOf(plan).filter((x) => x.id !== id) });
export function setSavingsTarget(plan, value) {
  const v = value === '' ? 0 : parseAmount(value);
  return Number.isNaN(v) || v < 0 ? plan : { ...plan, savingsTarget: v };
}
