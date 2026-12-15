// What could be better in the coming days, computed (not guessed): blocks on top of each other, blocks against the person's own
// rules (waking hours, meals, the hours of each area), free gaps, what is overdue and which days are heavy or light.
// Only the person's own time: what IRIS runs by itself does not occupy them.
import { addDays, isoOf, durOf, fmtMin, dayLabel, isClass, isLocked, completePastClasses } from './areaPlan';
import { getScheduler, areaWindow, isMeeting } from './scheduler/config';
import { isAutoStart } from './irisLaunch';

const GAP_MIN = 45;
const timed = (i) => typeof i.at === 'number';
const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
const hrs = (m) => `${Math.round(m / 6) / 10} h`;

// Free stretches of [from, to] not covered by the busy ranges.
function gapsIn(from, to, busy) {
  const out = [];
  let at = from;
  [...busy].sort((a, b) => a[0] - b[0]).forEach(([s, e]) => {
    if (s - at >= GAP_MIN && at < to) out.push([at, Math.min(s, to)]);
    at = Math.max(at, e);
  });
  if (to - at >= GAP_MIN) out.push([at, to]);
  return out;
}

export function reviewAgenda(raw, { now = new Date(), days = 7 } = {}) {
  const plan = completePastClasses(raw, now);
  const cfg = getScheduler(plan);
  const today = isoOf(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nameOf = (id) => ((plan.areas || []).find((a) => a.id === id) || {}).name || '';
  const mine = plan.items.filter((i) => !isAutoStart(i));
  const meals = cfg.profile.meals.filter((m) => m.on).map((m) => ({ name: m.name, range: [mins(m.start), mins(m.start) + m.dur] }));
  const wake = mins(cfg.profile.wake);
  const bed = mins(cfg.profile.bed);
  const from = mins(cfg.profile.window.from);
  const to = mins(cfg.profile.window.to);

  const overlaps = [];
  const against = [];
  const gaps = [];
  const load = [];
  for (let k = 0; k < days; k++) {
    const day = addDays(today, k);
    const label = dayLabel(day);
    const items = mine.filter((i) => i.day === day && timed(i)).sort((a, b) => a.at - b.at);
    const ahead = items.filter((i) => !i.done && (k > 0 || i.at + durOf(i) > nowMin));
    ahead.forEach((a, n) => {
      ahead.slice(n + 1).forEach((b) => { if (b.at < a.at + durOf(a)) overlaps.push(`${label}: "${a.text}" (${fmtMin(a.at)}–${fmtMin(a.at + durOf(a))}) choca con "${b.text}" (${fmtMin(b.at)})`); });
      if (isClass(a) || isMeeting(a) || isLocked(a)) return; // those have the hour they have
      const end = a.at + durOf(a);
      const win = areaWindow(cfg, a.area, 'task');
      const meal = meals.find((m) => a.at < m.range[1] && m.range[0] < end);
      const why = a.at < wake || (bed > wake && end > bed) ? `fuera de tus horas despierto (${cfg.profile.wake}–${cfg.profile.bed})`
        : meal ? `encima de la comida (${meal.name})`
        : win && (a.at < win[0] || end > win[1]) ? `fuera del horario de ${nameOf(a.area)} (${fmtMin(win[0])}–${fmtMin(win[1])})` : '';
      if (why) against.push(`${label} ${fmtMin(a.at)} "${a.text}": ${why}`);
    });
    const busy = [...items.map((i) => [i.at, i.at + durOf(i)]), ...meals.map((m) => m.range)];
    const free = gapsIn(Math.max(from, k === 0 ? nowMin : 0), to, busy);
    gaps.push({ label, free, total: free.reduce((s, [s0, e]) => s + e - s0, 0) });
    load.push({ label, minutes: items.reduce((s, i) => s + durOf(i), 0), rest: k === 0 });
  }
  const overdue = mine.filter((i) => !i.done && /^\d{4}-/.test(i.day || '') && i.day < today && (i.text || '').trim()).sort((a, b) => a.day.localeCompare(b.day));
  const later = load.filter((d) => !d.rest).sort((a, b) => b.minutes - a.minutes);
  const list = (rows, max) => (rows.length ? `${rows.slice(0, max).join('\n')}${rows.length > max ? `\n… y ${rows.length - max} más` : ''}` : '(nada)');

  return [
    `REVISIÓN de ${days} días desde ${dayLabel(today)} ${fmtMin(nowMin)} (solo el tiempo del usuario, sin automáticas).`,
    `\nCHOQUES (${overlaps.length})\n${list(overlaps, 8)}`,
    `\nCONTRA SUS REGLAS (${against.length})\n${list(against, 8)}`,
    `\nHUECOS LIBRES\n${gaps.map((g, k) => (k < 3 ? `${g.label}: ${g.free.map(([s, e]) => `${fmtMin(s)}–${fmtMin(e)}`).join(', ') || 'ninguno'}` : `${g.label}: ${hrs(g.total)} libres`)).join('\n')}`,
    later.length ? `\nDía más cargado: ${later[0].label} (${hrs(later[0].minutes)}). Más ligero: ${later[later.length - 1].label} (${hrs(later[later.length - 1].minutes)}).` : '',
    `\nATRASADO (${overdue.length})\n${list(overdue.map((i) => `${i.text} (${nameOf(i.area)}, del ${dayLabel(i.day)}, ${durOf(i)} min)`), 6)}`
  ].filter(Boolean).join('\n');
}
