// The supermarket: a list to tick in the shop, what each trip brought and cost, and from that how often things run out.
// plan.grocery = { items: [{ id, name, kind, need?, got?, bought: ['AAAA-MM-DD'] }], trips: [{ id, date, total?, count }] }
import { uid, fromIso } from './areaPlan';
import { parseAmount, round2, totals } from './finance';

export const KINDS = { fresco: ['Fresco', 7], congelado: ['Congelado', 21], despensa: ['Despensa', 30], otro: ['Otro', 30] };
export const TARGET_TRIPS = 2; // a month

// The aisles in the order they are walked in the person's Lidl; what fits none goes last.
export const AISLES = [
  ['vegetales', 'Vegetales y fruta', 'aguacate|tomate|pepino|concombre|limon|cebolla|lechuga|rucula|pimiento|manzana|naranja|banano|platano|fruta|verdura|zanahoria|ajo|patata|brocoli|espinaca'],
  ['carnes', 'Carnes', 'pollo|carne|jamon|pavo|salchicha|milanesa|cerdo|res|pescado|salmon|merluza'],
  ['pastas', 'Pastas y arroz', 'pasta|arroz|pesto|quinoa'],
  ['cereales', 'Cereales, galletas, pan, huevos y café', 'cereal|galleta|cookie|avena|granola|pan|huevo|tortilla|wrap|cafe'],
  ['enlatados', 'Enlatados', 'atun|pasta de tomate|lata|frejol|frijol|lenteja|garbanzo|maiz|haricot|conserva'],
  ['lacteos', 'Yogures y lácteos', 'yog|leche|queso|parmesano|mantequilla|crema'],
  ['otros', 'Otros', '']
];
export function aisleOf(item) {
  if (AISLES.some(([k]) => k === item.aisle)) return item.aisle;
  const n = ` ${norm(item.name)}`;
  // the longest word that matches wins, so "pasta de tomate" is a can and not pasta or a vegetable
  let best = ['otros', 0];
  AISLES.forEach(([key, , words]) => words.split('|').filter(Boolean).forEach((w) => { if (n.includes(` ${w}`) && w.length > best[1]) best = [key, w.length]; }));
  return best[0];
}
export const groceryOf = (plan) => ({ items: ((plan.grocery || {}).items) || [], trips: ((plan.grocery || {}).trips) || [] });
const put = (plan, patch) => ({ ...plan, grocery: { ...groceryOf(plan), ...patch } });
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const days = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 86400000);

export const findProduct = (plan, name) => {
  const n = norm(name);
  const items = groceryOf(plan).items;
  return items.find((i) => norm(i.name) === n) || items.find((i) => n.length > 3 && (norm(i.name).includes(n) || n.includes(norm(i.name)))) || null;
};
// Adding something that already exists only puts it back on the list.
export function addProduct(plan, { name, kind }, id = uid()) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim();
  if (!clean) return plan;
  const had = groceryOf(plan).items.find((i) => norm(i.name) === norm(clean));
  if (had) return editProduct(plan, had.id, { need: true, got: false, ...(kind ? { kind } : {}) });
  return put(plan, { items: [...groceryOf(plan).items, { id, name: clean.slice(0, 60), kind: KINDS[kind] ? kind : 'otro', need: true, bought: [] }] });
}
export const editProduct = (plan, id, patch) => put(plan, { items: groceryOf(plan).items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
export const removeProduct = (plan, id) => put(plan, { items: groceryOf(plan).items.filter((i) => i.id !== id) });

// Closes a trip: what was ticked is recorded as bought on that day and leaves the list; the rest stays.
export function finishTrip(plan, { date, total, ids } = {}, tripId = uid()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return plan;
  const take = new Set(ids || groceryOf(plan).items.filter((i) => i.got).map((i) => i.id));
  const paid = total === undefined || total === '' || total === null ? null : parseAmount(total);
  if (!take.size && paid === null) return plan;
  if (paid !== null && (Number.isNaN(paid) || paid < 0)) return plan;
  const items = groceryOf(plan).items.map((i) => (take.has(i.id) ? { ...i, need: false, got: false, bought: [...new Set([...(i.bought || []), date])].sort().slice(-12) } : i));
  return put(plan, { items, trips: [...groceryOf(plan).trips, { id: tripId, date, count: take.size, ...(paid !== null ? { total: paid } : {}) }].slice(-80) });
}
export const removeTrip = (plan, id) => put(plan, { trips: groceryOf(plan).trips.filter((t) => t.id !== id) });

// How often one product is bought (days). With less than two purchases the usual for its kind is assumed.
export function rhythm(item) {
  const b = item.bought || [];
  if (b.length < 2) return { every: (KINDS[item.kind] || KINDS.otro)[1], measured: false };
  return { every: Math.max(1, Math.round(days(b[0], b[b.length - 1]) / (b.length - 1))), measured: true };
}
// Not on the list but, by its rhythm, probably running out.
export const due = (plan, today) => groceryOf(plan).items.filter((i) => !i.need && (i.bought || []).length)
  .map((i) => ({ item: i, since: days(i.bought[i.bought.length - 1], today), ...rhythm(i) }))
  .filter((x) => x.since >= x.every - 2).sort((a, b) => (b.since - b.every) - (a.since - a.every));

export function summary(plan, today) {
  const { trips } = groceryOf(plan);
  const month = today.slice(0, 7);
  const mine = trips.filter((t) => t.date.startsWith(month));
  const spent = round2(mine.reduce((s, t) => s + (t.total || 0), 0));
  const food = totals(plan, month).byCat.find((c) => /comida|food|super|courses/i.test(c.cat.name));
  const recent = trips.filter((t) => days(t.date, today) <= 28);
  const paid = trips.filter((t) => t.total);
  return {
    trips: mine.length, spent, budget: food ? food.total : 0, last28: recent.length,
    average: paid.length ? round2(paid.reduce((s, t) => s + t.total, 0) / paid.length) : 0,
    lastTrip: trips.length ? trips.map((t) => t.date).sort().pop() : null
  };
}
