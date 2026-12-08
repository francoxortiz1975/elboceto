// Personal finances: everything is data the user creates, edits and deletes (categories, expense lines, income sources, wishlist, exchange rates).
// Lives in plan.finance so it syncs with the account like the rest of the plan. Pure helpers: no file or network access.
import { uid } from './areaPlan';

// plan.finance = {
//   rates: { USD: 0.86 },                       default exchange rate to EUR, per currency
//   cats:  [{ id, name, icon, kind }],          kind: 'expense' | 'saving'
//   months: { 'YYYY-MM': { items: [{ id, cat, label, amount, note }], incomes: [{ id, name, amount, cur, rate? }] } },
//   wish:  [{ id, name, price, icon, bought? }]  the order is the priority; bought = { date, price } once it was bought
// }
export const CURRENCIES = ['EUR', 'USD'];
// Icons a category or wish can use (the UI draws them with Lucide; anything else falls back to a wallet).
export const FINANCE_ICONS = ['house', 'shopping-cart', 'utensils', 'train-front', 'party-popper', 'repeat', 'piggy-bank', 'wallet', 'briefcase', 'heart-pulse', 'code-xml', 'landmark', 'keyboard', 'backpack', 'footprints', 'coffee', 'gift', 'plane', 'car', 'zap', 'wifi', 'smartphone', 'music', 'shirt', 'dumbbell', 'fuel', 'sparkles', 'graduation-cap', 'book-open', 'heart'];
const EMPTY = { rates: {}, cats: [], months: {}, wish: [] };

export const financeOf = (plan) => {
  const f = (plan && plan.finance) || EMPTY;
  return { rates: f.rates || {}, cats: f.cats || [], months: f.months || {}, wish: f.wish || [] };
};
export const hasFinance = (plan) => !!(plan && plan.finance && ((plan.finance.cats || []).length || Object.keys(plan.finance.months || {}).length));
const put = (plan, fin) => ({ ...plan, finance: { ...financeOf(plan), ...fin } });

// ── numbers and dates ──
// "3,5", " 12 " and "−4" are accepted; anything else is NaN (the form shows an error instead of saving a wrong amount).
export const parseAmount = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = String(v ?? '').trim().replace(/\s/g, '').replace('−', '-').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};
export const round2 = (n) => Math.round(n * 100) / 100;
const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const addMonth = (key, n) => { const [y, m] = key.split('-').map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
export const monthLabel = (key) => { const [y, m] = key.split('-').map(Number); return `${MONTHS_ES[m - 1][0].toUpperCase()}${MONTHS_ES[m - 1].slice(1)} ${y}`; };
export const monthOf = (plan, key) => { const m = financeOf(plan).months[key]; return { items: (m && m.items) || [], incomes: (m && m.incomes) || [] }; };
const setMonth = (plan, key, patch) => { const f = financeOf(plan); return put(plan, { months: { ...f.months, [key]: { ...monthOf(plan, key), ...patch } } }); };
export const prevMonthWithData = (plan, key) => { const keys = Object.keys(financeOf(plan).months).filter((k) => k < key && (monthOf(plan, k).items.length || monthOf(plan, k).incomes.length)).sort(); return keys.length ? keys[keys.length - 1] : null; };

// Day of the month a line or income happens (1–31). Optional: '' or nothing = no day.
export const parseDay = (v) => { const n = Number(String(v ?? '').trim()); return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null; };
const withDay = (obj, day) => { const { day: _d, ...rest } = obj; const n = parseDay(day); return n ? { ...rest, day: n } : rest; };

// ── categories ──
export function addCategory(plan, { name, icon = 'wallet', kind = 'expense' }, id = uid()) {
  const clean = String(name || '').trim();
  if (!clean) return { plan, id: null };
  return { plan: put(plan, { cats: [...financeOf(plan).cats, { id, name: clean, icon, kind: kind === 'saving' ? 'saving' : 'expense' }] }), id };
}
export const editCategory = (plan, id, patch) => put(plan, { cats: financeOf(plan).cats.map((c) => (c.id === id ? { ...c, ...patch, name: patch.name !== undefined ? (String(patch.name).trim() || c.name) : c.name } : c)) });
// deleting a category deletes its lines in every month (the UI asks first and says how many)
export function deleteCategory(plan, id) {
  const f = financeOf(plan);
  const months = Object.fromEntries(Object.entries(f.months).map(([k, m]) => [k, { ...m, items: (m.items || []).filter((i) => i.cat !== id) }]));
  return put(plan, { cats: f.cats.filter((c) => c.id !== id), months });
}
export const categoryItemCount = (plan, id) => Object.values(financeOf(plan).months).reduce((s, m) => s + (m.items || []).filter((i) => i.cat === id).length, 0);

// ── expense lines ──
export function addItem(plan, key, { cat, label, amount, note = '', day }, id = uid()) {
  const a = parseAmount(amount);
  if (!financeOf(plan).cats.some((c) => c.id === cat) || !String(label || '').trim() || Number.isNaN(a)) return { plan, id: null };
  return { plan: setMonth(plan, key, { items: [...monthOf(plan, key).items, withDay({ id, cat, label: String(label).trim(), amount: a, ...(note ? { note: String(note).trim() } : {}) }, day)] }), id };
}
export function editItem(plan, key, id, patch) {
  const next = { ...patch };
  if ('amount' in next) { const a = parseAmount(next.amount); if (Number.isNaN(a)) return plan; next.amount = a; }
  if ('label' in next && !String(next.label).trim()) return plan;
  if ('label' in next) next.label = String(next.label).trim();
  if ('cat' in next && !financeOf(plan).cats.some((c) => c.id === next.cat)) return plan;
  return setMonth(plan, key, { items: monthOf(plan, key).items.map((i) => { if (i.id !== id) return i; const out = { ...i, ...next }; return 'day' in next ? withDay(out, next.day) : out; }) });
}
export const deleteItem = (plan, key, id) => setMonth(plan, key, { items: monthOf(plan, key).items.filter((i) => i.id !== id) });

// ── income sources ──
export function addIncome(plan, key, { name, amount, cur = 'EUR', rate, day }, id = uid()) {
  const a = parseAmount(amount);
  if (!String(name || '').trim() || Number.isNaN(a) || !CURRENCIES.includes(cur)) return { plan, id: null };
  const r = rate === undefined || rate === '' || rate === null ? undefined : parseAmount(rate);
  if (r !== undefined && (Number.isNaN(r) || r <= 0)) return { plan, id: null };
  return { plan: setMonth(plan, key, { incomes: [...monthOf(plan, key).incomes, withDay({ id, name: String(name).trim(), amount: a, cur, ...(r !== undefined && cur !== 'EUR' ? { rate: r } : {}) }, day)] }), id };
}
export function editIncome(plan, key, id, patch) {
  const cur = monthOf(plan, key).incomes.find((i) => i.id === id);
  if (!cur) return plan;
  const merged = { ...cur, ...patch };
  const a = parseAmount(merged.amount);
  if (Number.isNaN(a) || !String(merged.name || '').trim() || !CURRENCIES.includes(merged.cur)) return plan;
  let rate = merged.rate;
  if (rate === '' || rate === null) rate = undefined;
  if (rate !== undefined) { rate = parseAmount(rate); if (Number.isNaN(rate) || rate <= 0) return plan; }
  const { rate: _r, ...rest } = merged;
  const out = withDay({ ...rest, name: String(merged.name).trim(), amount: a, ...(rate !== undefined && merged.cur !== 'EUR' ? { rate } : {}) }, merged.day);
  return setMonth(plan, key, { incomes: monthOf(plan, key).incomes.map((i) => (i.id === id ? out : i)) });
}
export const deleteIncome = (plan, key, id) => setMonth(plan, key, { incomes: monthOf(plan, key).incomes.filter((i) => i.id !== id) });
export function setRate(plan, cur, rate) {
  const r = parseAmount(rate);
  if (!CURRENCIES.includes(cur) || cur === 'EUR' || Number.isNaN(r) || r <= 0) return plan;
  return put(plan, { rates: { ...financeOf(plan).rates, [cur]: r } });
}
export const rateFor = (plan, inc) => (inc.cur === 'EUR' ? 1 : inc.rate || financeOf(plan).rates[inc.cur] || 1);
export const incomeEur = (plan, inc) => round2(inc.amount * rateFor(plan, inc));

// ── wishlist (the order is the priority) ──
export function addWish(plan, { name, price, icon = 'gift' }, id = uid()) {
  const p = parseAmount(price);
  if (!String(name || '').trim() || Number.isNaN(p) || p < 0) return { plan, id: null };
  return { plan: put(plan, { wish: [...financeOf(plan).wish, { id, name: String(name).trim(), price: p, icon }] }), id };
}
export function editWish(plan, id, patch) {
  const next = { ...patch };
  if ('price' in next) { const p = parseAmount(next.price); if (Number.isNaN(p) || p < 0) return plan; next.price = p; }
  if ('name' in next) { if (!String(next.name).trim()) return plan; next.name = String(next.name).trim(); }
  return put(plan, { wish: financeOf(plan).wish.map((w) => (w.id === id ? { ...w, ...next } : w)) });
}
export const deleteWish = (plan, id) => put(plan, { wish: financeOf(plan).wish.filter((w) => w.id !== id) });
export function moveWish(plan, id, dir) {
  const list = financeOf(plan).wish.slice();
  const i = list.findIndex((w) => w.id === id);
  let j = i + (dir < 0 ? -1 : 1);
  while (list[j] && list[j].bought) j += dir < 0 ? -1 : 1; // what was already bought does not count in the order
  if (i < 0 || j < 0 || j >= list.length) return plan;
  [list[i], list[j]] = [list[j], list[i]];
  return put(plan, { wish: list });
}

export const pendingWishes = (plan) => financeOf(plan).wish.filter((w) => !w.bought);
// Buying a wish is also spending: it becomes a line of that month in the "Compras" category, and undoing it takes the line away.
// The ids are fixed (category, and one line per wish) so two devices doing the same never duplicate it.
export const BUY_CAT = 'fc_compras';
const buyLine = (id) => `buy_${id}`;
const withoutLine = (plan, id) => Object.keys(financeOf(plan).months).reduce((p, k) => (monthOf(p, k).items.some((i) => i.id === buyLine(id)) ? deleteItem(p, k, buyLine(id)) : p), plan);
// price: what was really paid (the wished price when left empty). date: 'YYYY-MM-DD'.
export function buyWish(plan, id, { date, price } = {}) {
  const w = financeOf(plan).wish.find((x) => x.id === id);
  if (!w || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return plan;
  const paid = price === undefined || price === '' || price === null ? w.price : parseAmount(price);
  if (Number.isNaN(paid) || paid < 0) return plan;
  let next = withoutLine(plan, id);
  const found = financeOf(next).cats.find((c) => c.id === BUY_CAT) || financeOf(next).cats.find((c) => c.kind === 'expense' && c.name.trim().toLowerCase() === 'compras');
  const cat = found ? found.id : BUY_CAT;
  if (!found) next = addCategory(next, { name: 'Compras', icon: 'gift' }, BUY_CAT).plan;
  const key = date.slice(0, 7);
  next = setMonth(next, key, { items: [...monthOf(next, key).items, { id: buyLine(id), cat, label: w.name, amount: paid, wish: id, day: Number(date.slice(8)) }] });
  return put(next, { wish: financeOf(next).wish.map((x) => (x.id === id ? { ...x, bought: { date, price: paid } } : x)) });
}
export function unbuyWish(plan, id) {
  const next = withoutLine(plan, id);
  return put(next, { wish: financeOf(next).wish.map((x) => { if (x.id !== id) return x; const { bought: _b, ...rest } = x; return rest; }) });
}
// What has been bought: newest first, the total, the difference with what was expected and the spend per month.
export function boughtSummary(plan) {
  const list = financeOf(plan).wish.filter((w) => w.bought).sort((a, b) => b.bought.date.localeCompare(a.bought.date));
  const total = round2(list.reduce((s, w) => s + w.bought.price, 0));
  const expected = round2(list.reduce((s, w) => s + w.price, 0));
  const months = {};
  list.forEach((w) => { const k = w.bought.date.slice(0, 7); months[k] = round2((months[k] || 0) + w.bought.price); });
  return { list, total, expected, diff: round2(total - expected), average: list.length ? round2(total / list.length) : 0, months: Object.entries(months).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => ({ key, value })) };
}

// ── a new month starts from the last one that has data (same lines and amounts, new ids): you change what differs ──
export function copyMonth(plan, from, to) {
  if (monthOf(plan, to).items.length || monthOf(plan, to).incomes.length) return plan;
  const all = monthOf(plan, from);
  const src = { ...all, items: all.items.filter((i) => !i.wish) }; // a purchase happens once: it is not part of the next month
  if (!src.items.length && !src.incomes.length) return plan;
  return setMonth(plan, to, { items: src.items.map((i) => ({ ...i, id: uid() })), incomes: src.incomes.map((i) => ({ ...i, id: uid() })) });
}

// ── numbers for the screens ──
export function totals(plan, key) {
  const f = financeOf(plan), m = monthOf(plan, key);
  const byCat = f.cats.map((c) => { const items = m.items.filter((i) => i.cat === c.id); return { cat: c, items, total: round2(items.reduce((s, i) => s + i.amount, 0)) }; });
  const spend = round2(byCat.reduce((s, c) => s + c.total, 0));
  const saving = round2(byCat.filter((c) => c.cat.kind === 'saving').reduce((s, c) => s + c.total, 0));
  const income = round2(m.incomes.reduce((s, i) => s + incomeEur(plan, i), 0));
  return { byCat, spend, saving, income, left: round2(income - spend), pct: income > 0 ? Math.min(1, spend / income) : (spend > 0 ? 1 : 0) };
}
// What the wishlist can buy this month, in priority order, with what is left. An item that does not fit does not block the next cheaper ones.
export function wishFit(plan, key) {
  let rest = Math.max(totals(plan, key).left, 0);
  return pendingWishes(plan).map((w) => { const ok = w.price <= rest; const missing = ok ? 0 : round2(w.price - rest); if (ok) rest = round2(rest - w.price); return { wish: w, ok, missing }; });
}
// The balance day by day along a month, starting at zero: incomes arrive on their day (day 1 when they have none), expenses and
// purchases leave on theirs, and expenses without a day are spread evenly, since nothing says when they happen.
export function cashFlow(plan, key) {
  const [y, m] = key.split('-').map(Number);
  const length = new Date(y, m, 0).getDate();
  const month = monthOf(plan, key);
  const at = (d) => Math.min(length, d);
  const days = Array.from({ length }, (_, k) => ({ d: k + 1, events: [], in: 0, out: 0 }));
  month.incomes.forEach((i) => { const amount = incomeEur(plan, i); const day = days[at(parseDay(i.day) || 1) - 1]; day.in += amount; day.events.push({ id: i.id, kind: 'in', label: i.name, amount, assumed: !parseDay(i.day) }); });
  let spread = 0;
  month.items.forEach((i) => {
    const d = parseDay(i.day);
    if (!d) { spread += i.amount; return; }
    const day = days[at(d) - 1]; day.out += i.amount; day.events.push({ id: i.id, kind: i.wish ? 'buy' : 'out', label: i.label, amount: i.amount });
  });
  const share = spread / length;
  let balance = 0;
  days.forEach((day) => { balance += day.in - day.out - share; day.balance = round2(balance); day.in = round2(day.in); day.out = round2(day.out); });
  return {
    days, spread: round2(spread), end: days[length - 1].balance,
    low: days.reduce((a, b) => (b.balance < a.balance ? b : a)),
    undated: { incomes: month.incomes.filter((i) => !parseDay(i.day)).length, items: month.items.filter((i) => !parseDay(i.day)).length }
  };
}

// How a month ends. Money put in a saving category is still yours, so the result is what was not spent for good:
// result = left + saving. Within ±50 € it counts as breaking even.
export const EVEN_MARGIN = 50;
export function monthResult(plan, key) {
  const t = totals(plan, key);
  const result = round2(t.left + t.saving);
  return { key, income: t.income, spend: t.spend, saving: t.saving, left: t.left, result, state: result > EVEN_MARGIN ? 'gain' : result < -EVEN_MARGIN ? 'deficit' : 'even' };
}
// The last months that have something written, up to the selected one or today's, plus what is already written after (a forecast).
export function resultHistory(plan, upTo, count = 6) {
  const keys = Object.keys(financeOf(plan).months).filter((k) => monthOf(plan, k).items.length || monthOf(plan, k).incomes.length).sort();
  const last = keys.filter((k) => k <= addMonth(upTo, 1)).slice(-count);
  return last.map((k) => monthResult(plan, k));
}
// From the income down to what is left: one step per spending category (the smallest ones together), savings apart.
export function waterfall(plan, key, max = 6) {
  const t = totals(plan, key);
  const spent = t.byCat.filter((c) => c.cat.kind !== 'saving' && c.total !== 0).sort((a, b) => b.total - a.total);
  const shown = spent.length > max ? [...spent.slice(0, max - 1), { cat: { id: 'rest', name: 'Otros' }, total: round2(spent.slice(max - 1).reduce((s, c) => s + c.total, 0)) }] : spent;
  const steps = [{ id: 'income', label: 'Ingresos', value: t.income, from: 0, to: t.income, kind: 'income' }];
  let running = t.income;
  const step = (id, label, amount, kind) => { const to = round2(running - amount); steps.push({ id, label, value: -amount, from: running, to, kind }); running = to; };
  shown.forEach((c) => step(c.cat.id, c.cat.name, c.total, 'spend'));
  if (t.saving) step('saving', 'Ahorro', t.saving, 'saving');
  steps.push({ id: 'left', label: 'Queda', value: t.left, from: 0, to: t.left, kind: t.left < 0 ? 'short' : 'left' });
  return steps;
}

// Linear projection of the balance along the month: the income at the start going down to what is left, spending spread evenly.
export const projection = (t, steps = 4) => Array.from({ length: steps + 1 }, (_, k) => round2(t.income - t.spend * (k / steps)));

// A starting point built from the user's own budget note (November 2026). Offered once on an empty screen; every line is editable afterwards.
export function seedFromNote(plan, key) {
  const lines = [
    ['Alquiler', 'house', 'expense', [['Rent', 850], ['Electricity', 70], ['APL aid', -239]]],
    ['Comida', 'shopping-cart', 'expense', [['Groceries', 200], ['Uni food', 20]]],
    ['Transporte', 'train-front', 'expense', [['Train', 80]]],
    ['Ocio', 'party-popper', 'expense', [['Restaurants', 60], ['Go out', 40]]],
    ['Suscripciones', 'repeat', 'expense', [['Free Mobile', 13], ['Claude', 20, '23 usd'], ['Apple Music Student', 3.6, '4 usd'], ['iCloud 200GB', 3.4, '3,5 usd']]],
    ['Ahorro', 'piggy-bank', 'saving', [['Savings', 200]]]
  ];
  let p = plan;
  for (const [name, icon, kind, items] of lines) {
    const r = addCategory(p, { name, icon, kind }); p = r.plan;
    for (const [label, amount, note] of items) p = addItem(p, key, { cat: r.id, label, amount, note }).plan;
  }
  return setRate(p, 'USD', 0.86);
}

// Finds a line (or income) by id in any month. Returns { key, item } or null.
export function findItem(plan, id) {
  for (const [key, m] of Object.entries(financeOf(plan).months)) { const item = (m.items || []).find((i) => i.id === id); if (item) return { key, item }; }
  return null;
}
export function findIncome(plan, id) {
  for (const [key, m] of Object.entries(financeOf(plan).months)) { const item = (m.incomes || []).find((i) => i.id === id); if (item) return { key, item }; }
  return null;
}
export const catByRef = (plan, ref) => { const r = String(ref || '').trim().toLowerCase(); return financeOf(plan).cats.find((c) => c.id.toLowerCase() === r || c.name.trim().toLowerCase() === r) || null; };
