// What a week looked like, and what the finished weeks teach. Pure: no React.
import { addDays, fromIso, durOf } from './areaPlan';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const mondayOf = (day) => addDays(day, -((fromIso(day).getDay() + 6) % 7));
const dayName = (day) => DAYS[(fromIso(day).getDay() + 6) % 7];
const band = (min) => (min < 720 ? 'por la mañana' : min < 1080 ? 'por la tarde' : 'por la noche');
const auto = (i) => !!(i.iris && i.iris.launch);

export function weekOf(plan, monday, today) {
  const sunday = addDays(monday, 6);
  const items = plan.items.filter((i) => ISO.test(i.day || '') && i.day >= monday && i.day <= sunday);
  const areas = plan.areas.map((area) => {
    const mine = items.filter((i) => i.area === area.id);
    const done = mine.filter((i) => i.done);
    return { area, done: done.length, open: mine.length - done.length, hours: done.reduce((s, i) => s + durOf(i), 0) / 60 };
  }).filter((a) => a.done || a.open).sort((a, b) => b.done - a.done || b.hours - a.hours);
  const done = items.filter((i) => i.done);
  return {
    monday, sunday, items, areas, done: done.length, auto: done.filter(auto).length,
    open: items.filter((i) => !i.done && i.day >= today).length,
    missed: items.filter((i) => !i.done && i.day < today).length,
    hours: done.reduce((s, i) => s + durOf(i), 0) / 60
  };
}

const top = (list) => Object.entries(list.reduce((m, k) => ({ ...m, [k]: (m[k] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0];

// Observations only, never applied by themselves. Each one says how many cases it stands on.
export function lessons(plan, today) {
  const out = [];
  const name = Object.fromEntries(plan.areas.map((a) => [a.id, a.name]));
  const mine = plan.items.filter((i) => i.done && !auto(i) && i.kind !== 'meeting' && !i.lock && typeof i.at === 'number' && ISO.test(i.day || '') && i.day <= today);
  plan.areas.forEach((a) => {
    const list = mine.filter((i) => i.area === a.id);
    if (list.length < 8) return;
    const [when, n] = top(list.map((i) => band(i.at)));
    const [day, d] = top(list.map((i) => dayName(i.day)));
    if (n / list.length >= 0.65) out.push({ key: `band:${a.id}`, title: `${a.name}: lo haces ${when}`, detail: `${n} de ${list.length} bloques hechos. El que más, ${day} (${d}).` });
  });
  // habit blocks that were left undone (one per habit and day, however often it was logged)
  const history = ((plan.scheduler || {}).history || []).filter((h) => h.kind === 'habit-miss' && h.from);
  const misses = [...new Map(history.map((h) => [`${h.title}|${h.from.day}`, h])).values()];
  Object.entries(misses.reduce((m, h) => ({ ...m, [h.title]: [...(m[h.title] || []), h] }), {})).forEach(([title, list]) => {
    if (list.length < 3) return;
    const [when, n] = top(list.map((h) => band(h.from.at)));
    out.push({ key: `miss:${title}`, title: `${title}: se queda sin hacer ${when}`, detail: `${n} de ${list.length} veces que no se hizo estaba puesto ${when}.` });
  });
  // tasks the engine keeps pushing forward
  const moves = ((plan.scheduler || {}).history || []).filter((h) => (h.kind === 'rollover' || h.kind === 'auto') && h.from && h.to && h.to.day > h.from.day);
  const open = new Map(plan.items.filter((i) => !i.done).map((i) => [i.id, i]));
  const times = moves.reduce((m, h) => { m.set(h.id, new Set([...(m.get(h.id) || []), h.from.day])); return m; }, new Map());
  const stuck = [...times].filter(([id, days]) => open.has(id) && days.size >= 3).sort((a, b) => b[1].size - a[1].size).slice(0, 4);
  if (stuck.length) out.push({ key: 'stuck', title: 'Se posponen una y otra vez', detail: stuck.map(([id, days]) => `${open.get(id).text} (${days.size} veces, ${name[open.get(id).area] || '—'})`).join(' · ') });
  // once there is the real time of the tick: how far from the plan things actually happen
  const real = mine.filter((i) => i.doneAt).map((i) => { const t = new Date(i.doneAt); return t.getHours() * 60 + t.getMinutes() - (i.at + durOf(i)); });
  if (real.length >= 10) {
    const mid = real.sort((a, b) => a - b)[Math.floor(real.length / 2)];
    out.push({ key: 'real', title: Math.abs(mid) < 30 ? 'Marcas las cosas a su hora' : `Sueles marcar ${mid > 0 ? 'más tarde' : 'antes'} de lo planificado`, detail: `Diferencia típica de ${Math.abs(mid)} min en ${real.length} bloques.` });
  }
  return { list: out, timed: real.length };
}
