// Meals: what to eat (options from the person's own list), whether it was eaten, the Sunday prep and the cookies.
// plan.food = { days: { 'AAAA-MM-DD|slot': { recipe?, ate?, at? } }, recipes: [own ones], cookies: [{ id, date }] }
import { uid, addDays, fromIso } from './areaPlan';
import { addProduct } from './grocery';

export const FOOD_FROM = '2026-12-16'; // no meals are counted before the feature existed
export const SLOTS = {
  desayuno: ['Desayuno', '🍳'], brunch: ['Brunch', '🥞'], almuerzo: ['Almuerzo', '🍔'], cena: ['Cena', '🍎']
};

const R = (id, slots, name, min, tags, needs) => ({ id, slots, name, min, tags, needs });
export const BASE_RECIPES = [
  R('yogur', ['desayuno'], 'Yogurt griego, cereal y banano (para llevar)', 2, ['proteína', 'carbo', 'fruta'], ['Yogurt', 'Cereal', 'Banano']),
  R('huevos', ['desayuno', 'brunch'], 'Huevos con jamón y queso en pan', 10, ['proteína', 'carbo'], ['Huevos', 'Jamon', 'Queso', 'Pan']),
  R('tostada', ['desayuno', 'brunch'], 'Tostada de aguacate y huevo', 8, ['proteína', 'carbo', 'verdura'], ['Aguacate', 'Huevos', 'Pan', 'Limón']),
  R('bolo', ['almuerzo', 'brunch', 'cena'], 'Pasta boloñesa', 30, ['proteína', 'carbo', 'verdura'], ['Pasta', 'Carne', 'Pasta de tomate', 'Cebolla', 'Parmesano']),
  R('pesto', ['almuerzo', 'cena'], 'Pasta al pesto con pollo', 20, ['proteína', 'carbo'], ['Pasta', 'Salsa pesto', 'Pollo', 'Parmesano', 'Tomates cherry']),
  R('milanesa', ['almuerzo', 'brunch', 'cena'], 'Arroz con milanesa de pollo y ensalada', 30, ['proteína', 'carbo', 'verdura'], ['Arroz', 'Pollo', 'Huevos', 'Pan', 'Rúcula', 'Tomates cherry']),
  R('wrap', ['almuerzo', 'cena'], 'Wrap de pollo y vegetales', 15, ['proteína', 'carbo', 'verdura'], ['Tortillas wraps', 'Pollo', 'Lechuga', 'Tomate', 'Pepino', 'Aguacate']),
  R('atun', ['almuerzo', 'cena'], 'Atún con tomate, cebolla y limón, con arroz', 10, ['proteína', 'carbo', 'verdura'], ['Atún', 'Tomate', 'Cebolla', 'Limón', 'Arroz']),
  R('burger', ['brunch', 'cena'], 'Hamburguesa con tomate y lechuga', 25, ['proteína', 'carbo', 'verdura'], ['Carne', 'Pan', 'Queso', 'Tomate', 'Lechuga']),
  R('ayer', ['almuerzo'], 'Lo de ayer (hice doble)', 3, ['lo que cocinaste'], []),
  R('crous', ['almuerzo'], 'CROUS en la uni (1 €)', 0, ['menú'], []),
  R('sandwich', ['almuerzo'], 'Sándwich comprado en el trabajo', 0, ['menú'], []),
  R('lentejas', ['almuerzo', 'cena'], 'Arroz con lentejas, cebolla y huevo frito', 15, ['proteína', 'carbo', 'verdura'], ['Arroz', 'Lata de lentejas', 'Cebolla', 'Huevos']),
  R('wrapfrejol', ['almuerzo', 'cena'], 'Wrap de frejol, maíz, pollo y aguacate', 12, ['proteína', 'carbo', 'verdura'], ['Tortillas wraps', 'Lata de frejol', 'Lata de maíz', 'Pollo', 'Tomate', 'Aguacate']),
  R('ensalada', ['almuerzo', 'cena'], 'Ensalada de atún, maíz y haricot vert con limón', 8, ['proteína', 'verdura'], ['Atún', 'Lata de maíz', 'Lata de haricot vert', 'Limón', 'Tomates cherry']),
  R('salteado', ['almuerzo', 'cena'], 'Pollo salteado con brócoli, zanahoria y arroz', 20, ['proteína', 'carbo', 'verdura'], ['Pollo', 'Brócoli', 'Zanahoria', 'Ajo', 'Arroz']),
  R('salmon', ['almuerzo', 'cena', 'brunch'], 'Salmón a la sartén con patatas y haricot vert', 25, ['proteína', 'carbo', 'verdura'], ['Salmón', 'Patatas', 'Lata de haricot vert', 'Limón', 'Ajo']),
  R('patatas', ['almuerzo', 'cena', 'brunch'], 'Patatas al microondas y sartén con carne molida', 20, ['proteína', 'carbo', 'verdura'], ['Patatas', 'Carne', 'Cebolla', 'Tomate']),
  R('espinaca', ['cena', 'brunch'], 'Tortilla de huevo con espinaca y queso', 10, ['proteína', 'verdura'], ['Huevos', 'Espinaca', 'Queso']),
  R('tacos', ['almuerzo', 'cena', 'brunch'], 'Tacos estilo Chipotle: pollo, arroz, frejol y vegetales', 25, ['proteína', 'carbo', 'verdura'], ['Tortillas wraps', 'Pollo', 'Arroz', 'Lata de frejol', 'Lata de maíz', 'Pimiento', 'Cebolla', 'Lechuga', 'Tomate', 'Aguacate', 'Limón', 'Salsa chipotle']),
  R('fruta', ['cena'], 'Fruta y leche', 2, ['fruta'], ['Manzanas', 'Naranja', 'Banano', 'Leche'])
];

// thumbnails in public/comida; a recipe without one shows its emoji
const PHOTOS = new Set(['atun', 'bolo', 'burger', 'ensalada', 'espinaca', 'fruta', 'huevos', 'lentejas', 'milanesa', 'patatas', 'pesto', 'salmon', 'salteado', 'tacos', 'tostada', 'wrap', 'wrapfrejol', 'yogur']);
export const photoOf = (id) => (PHOTOS.has(id) ? `/comida/${id}.jpg` : null);

export const foodOf = (plan) => ({ days: ((plan.food || {}).days) || {}, recipes: ((plan.food || {}).recipes) || [], cookies: ((plan.food || {}).cookies) || [] });
const put = (plan, patch) => ({ ...plan, food: { ...foodOf(plan), ...patch } });
export const recipesOf = (plan) => [...BASE_RECIPES, ...foodOf(plan).recipes];
export const isWeekend = (day) => [0, 6].includes(fromIso(day).getDay());

// Weekdays: the three meal times of the profile. Weekends: a brunch and a dinner.
// A day's own time for a meal (moved from "Hoy") wins over the usual one.
export function slotsOf(plan, day) {
  const own = (list) => list.map((s) => { const w = ((foodOf(plan).days[`${day}|${s.slot}`] || {}).when); return typeof w === 'number' ? { ...s, at: w } : s; }).sort((a, b) => a.at - b.at);
  return own(usualSlots(plan, day));
}
function usualSlots(plan, day) {
  if (isWeekend(day)) return [{ slot: 'brunch', at: 11 * 60 }, { slot: 'cena', at: 19 * 60 }];
  const meals = (((plan.scheduler || {}).profile || {}).meals) || [];
  const at = (name, or) => { const m = meals.find((x) => x.name === name); const [h, min] = String((m && m.start) || or).split(':').map(Number); return h * 60 + min; };
  return [{ slot: 'desayuno', at: at('Desayuno', '08:00') }, { slot: 'almuerzo', at: at('Almuerzo', '13:00') }, { slot: 'cena', at: at('Cena', '18:00') }];
}

export const entryOf = (plan, day, slot) => foodOf(plan).days[`${day}|${slot}`] || {};
const set = (plan, day, slot, patch) => put(plan, { days: { ...foodOf(plan).days, [`${day}|${slot}`]: { ...entryOf(plan, day, slot), ...patch } } });
export const pick = (plan, day, slot, recipe) => set(plan, day, slot, { recipe });
// minutes since midnight; null goes back to the usual time
export const setMealTime = (plan, day, slot, minutes) => set(plan, day, slot, { when: Number.isFinite(minutes) ? minutes : null });
// answer: 'ate' or 'skipped'; the same answer again clears it
export function answer(plan, day, slot, what, now = new Date().toISOString()) {
  const e = entryOf(plan, day, slot);
  const same = what === 'ate' ? e.ate : e.skipped;
  return set(plan, day, slot, { ate: !same && what === 'ate', skipped: !same && what === 'skipped', at: same ? null : now });
}

export const optionsFor = (plan, slot) => recipesOf(plan).filter((r) => r.slots.includes(slot));
// The one chosen; if none, a suggestion that changes from day to day.
export function recipeFor(plan, day, slot) {
  const list = optionsFor(plan, slot);
  const chosen = list.find((r) => r.id === entryOf(plan, day, slot).recipe);
  return chosen || list[Math.round(fromIso(day).getTime() / 86400000) % Math.max(1, list.length)] || null;
}

// The meals as rows for a day's calendar. They are not tasks: they never move, count or pile up.
// Meals belong to the area Life; with no Life, to an area called Comida; with neither, to none.
export const mealAreaOf = (plan) => (plan.areas || []).find((a) => /^life$/i.test(a.name.trim())) || (plan.areas || []).find((a) => /comida/i.test(a.name)) || null;
export function mealRows(plan, day) {
  if (day < FOOD_FROM) return [];
  // once answered (eaten or not) a meal leaves the day; it stays in /comida, where it can be corrected
  return slotsOf(plan, day).filter(({ slot }) => { const e = entryOf(plan, day, slot); return !e.ate && !e.skipped; }).map(({ slot, at }) => {
    const r = recipeFor(plan, day, slot);
    return { id: `meal:${day}:${slot}`, meal: slot, day, at, dur: 30, done: false, text: r ? r.name : SLOTS[slot][0], recipe: r ? r.id : null, area: (mealAreaOf(plan) || {}).id || '' };
  });
}
// puts the meals among the day's blocks, by time
export function withMeals(items, meals) {
  const out = [...items];
  meals.forEach((m) => {
    const k = out.findIndex((i) => typeof i.at !== 'number' || i.at > m.at);
    out.splice(k < 0 ? out.length : k, 0, m);
  });
  return out;
}

export const needsToList = (plan, recipe) => recipe.needs.reduce((p, name) => addProduct(p, { name, kind: 'otro' }), plan);

export function addRecipe(plan, { name, slot, needs }, id = uid()) {
  const clean = String(name || '').trim();
  if (!clean || !SLOTS[slot]) return plan;
  const list = String(needs || '').split(',').map((x) => x.trim()).filter(Boolean);
  return put(plan, { recipes: [...foodOf(plan).recipes, R(id, [slot], clean.slice(0, 80), 15, ['mía'], list)] });
}

export const addCookie = (plan, date, id = uid()) => put(plan, { cookies: [...foodOf(plan).cookies, { id, date }].slice(-200) });
export const undoCookie = (plan) => put(plan, { cookies: foodOf(plan).cookies.slice(0, -1) });
export const cookieCount = (plan, from, to) => foodOf(plan).cookies.filter((c) => c.date >= from && c.date <= to).length;

export function weekMeals(plan, monday, today) {
  return Array.from({ length: 7 }, (_, k) => addDays(monday, k)).map((day) => ({
    day, meals: day < FOOD_FROM || day > today ? [] : slotsOf(plan, day).map((s) => ({ ...s, ate: !!entryOf(plan, day, s.slot).ate, skipped: !!entryOf(plan, day, s.slot).skipped }))
  }));
}
