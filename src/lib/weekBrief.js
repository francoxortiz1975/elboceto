// The week already digested, so IRIS can answer "how is the week?" in a few sentences without adding up lists.
import { isoOf, addDays, fromIso, fmtMin, durOf, dayLabel, isClass, completePastClasses } from './areaPlan';
import { upcoming, hasSchool } from './school';
import { hasFinance, totals, monthResult } from './finance';
import { savingsTotal, savingsTarget } from './savings';
import { openGoals } from './goals';
import { isAutoStart } from './irisLaunch';

const DAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const TRIP = /\btren\b|\btrain\b|sncf|tgv|viaje|billete|boleto|vuelo|grenoble/i;
const DUE = /entreg|deadline|enviar|rendu|presentar|demo\b/i;
const GYM = /\bgym\b|gimnasio|f[uú]tbol|b[aá]squet/i;
const mondayOf = (iso) => addDays(iso, -((fromIso(iso).getDay() + 6) % 7));
const timed = (i) => typeof i.at === 'number';
// the person's own hours: blocks IRIS runs by itself are not their time
const hours = (list) => Math.round(list.filter((i) => timed(i) && !isAutoStart(i)).reduce((s, i) => s + durOf(i), 0) / 60);

// Where today stands at this very minute, so nothing already gone by is told as if it were still to come.
export function todayStatus(raw, now = new Date()) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const min = now.getHours() * 60 + now.getMinutes();
  const open = plan.items.filter((i) => i.day === today && !i.done && !isAutoStart(i));
  const auto = plan.items.filter((i) => i.day === today && !i.done && isAutoStart(i));
  const name = (i) => `${i.text}${timed(i) ? ` ${fmtMin(i.at)}` : ''}`;
  const sorted = open.filter(timed).sort((a, b) => a.at - b.at);
  const gone = sorted.filter((i) => i.at + durOf(i) <= min);
  const running = sorted.filter((i) => i.at <= min && min < i.at + durOf(i));
  const ahead = sorted.filter((i) => i.at > min);
  const loose = open.filter((i) => !timed(i));
  const join = (l) => l.map(name).join(' · ') || 'nada';
  return [
    `AHORA son las ${fmtMin(min)} del ${dayLabel(today)}.`,
    `De hoy, YA PASÓ y sigue sin marcar (está atrasado; pregunta si se hizo): ${join(gone)}.`,
    `En marcha ahora: ${join(running)}.`,
    `Todavía por delante hoy: ${join(ahead)}.`,
    `De hoy sin hora fija: ${join(loose)}.`,
    ...(auto.length ? [`Automáticas pendientes hoy (las hace IRIS sola, no son tareas del usuario): ${auto.length}.`] : [])
  ].join('\n');
}

// next: the week after this one. On Saturday and Sunday "this week" is still the running one.
export function weekBrief(raw, { now = new Date(), next = false } = {}) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const monday = addDays(mondayOf(today), next ? 7 : 0);
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const inWeek = (start) => plan.items.filter((i) => i.day >= start && i.day <= addDays(start, 6));
  const week = inWeek(monday);
  const areaName = (id) => (plan.areas.find((a) => a.id === id) || {}).name || '';
  const label = (i) => `${dayLabel(i.day)}${timed(i) ? ` ${fmtMin(i.at)}` : ''}`;

  const load = hours(week);
  const past = [1, 2, 3, 4].map((k) => hours(inWeek(addDays(monday, -7 * k)))).filter((h) => h > 0);
  const usual = past.length ? Math.round(past.reduce((s, h) => s + h, 0) / past.length) : 0;
  const diff = usual ? Math.round(((load - usual) / usual) * 100) : null;

  const classDays = days.filter((d) => week.some((i) => i.day === d && isClass(i)));
  const classHours = hours(week.filter((i) => isClass(i)));
  const workHours = hours(week.filter((i) => /^work$|trabajo/i.test((plan.areas.find((a) => a.id === i.area) || {}).name || '')));
  const type = classHours >= 10 && workHours >= 20 ? 'clases y trabajo' : classHours >= 10 ? 'semana de clases' : workHours >= 20 ? 'semana de trabajo (sin clases apuntadas)' : 'sin clases ni jornada de trabajo apuntadas';
  const free = days.slice(0, 5).filter((d) => !classDays.includes(d));
  const openEvenings = days.filter((d) => d >= today && !week.some((i) => i.day === d && timed(i) && i.at < 22 * 60 && i.at + durOf(i) > 18 * 60));
  const byArea = plan.areas.map((a) => { const mine = week.filter((i) => i.area === a.id && !isClass(i) && !isAutoStart(i)); return { name: a.name, open: mine.filter((i) => !i.done).length, hours: hours(mine) }; }).filter((a) => a.open || a.hours);
  const school = hasSchool(plan) ? upcoming(plan, today).filter((u) => u.deadline.date >= monday && u.deadline.date <= addDays(monday, 13)) : [];
  const dues = week.filter((i) => !i.done && DUE.test(i.text));
  const gym = week.filter((i) => GYM.test(i.text)).sort((a, b) => a.day.localeCompare(b.day));
  const trips = plan.items.filter((i) => !i.done && i.day >= monday && i.day <= addDays(monday, 34) && TRIP.test(i.text)).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 6);

  const lines = [
    `SEMANA ${next ? 'QUE VIENE' : 'ACTUAL'} (${dayLabel(monday)} a ${dayLabel(days[6])})`,
    todayStatus(raw, now),
    `Tipo: ${type}${workHours ? ` · trabajo ${workHours} h` : ''}${classHours ? ` · clases ${classHours} h` : ''}.`,
    `Carga (tu tiempo, según lo apuntado): ${load} h${diff === null ? ' (sin semanas anteriores para comparar)' : `, ${Math.abs(diff)}% ${diff < 0 ? 'más tranquila' : 'más cargada'} que tu promedio de ${usual} h`}.`,
    `Clases: ${classDays.length ? classDays.map((d) => DAYS[days.indexOf(d)]).join(', ') : 'ninguna apuntada'}${free.length && classDays.length ? ` · sin clase: ${free.map((d) => DAYS[days.indexOf(d)]).join(', ')}` : ''}.`,
    `Noches libres que quedan (18–22 h): ${openEvenings.length ? openEvenings.map((d) => DAYS[days.indexOf(d)]).join(', ') : 'ninguna'}.`,
    `Por área (sin clases): ${byArea.map((a) => `${a.name} ${a.open} pendientes/${a.hours} h`).join(' · ') || 'nada'}.`,
    ...(week.some((i) => !i.done && isAutoStart(i)) ? [`Aparte, automáticas de la semana (las hace IRIS sola): ${week.filter((i) => !i.done && isAutoStart(i)).length}.`] : []),
    `Entregas y evaluaciones: ${[...school.map((u) => `${u.course.name}, ${u.deadline.label} el ${dayLabel(u.deadline.date)}`), ...dues.map((i) => `${i.text} (${areaName(i.area)}) ${label(i)}`)].join(' · ') || 'ninguna apuntada'}.`,
    `Deporte: ${gym.length ? gym.map((i) => `${i.text} ${label(i)}${i.done ? ' ✓' : ''}`).join(' · ') : 'nada agendado'}.`,
    `Viajes y trenes (5 semanas): ${trips.length ? trips.map((i) => `${i.text} ${label(i)}`).join(' · ') : 'nada apuntado'}.`
  ];
  if (hasFinance(plan)) {
    const key = today.slice(0, 7);
    const t = totals(plan, key); const r = monthResult(plan, key);
    lines.push(`Dinero del mes: quedan ${Math.round(t.left)} € · resultado ${Math.round(r.result)} € (${r.state === 'gain' ? 'ganando' : r.state === 'even' ? 'en cero' : 'en déficit'})${t.saving ? ` · presupuestado ahorrar ${Math.round(t.saving)} €` : ''}.`);
  }
  const total = savingsTotal(plan); const target = savingsTarget(plan);
  lines.push(`Ahorro anotado: ${Math.round(total)} €${target ? ` de ${Math.round(target)} € (faltan ${Math.max(0, Math.round(target - total))} €)` : ' (sin meta puesta)'}.`);
  const goals = plan.areas.flatMap((a) => openGoals(plan, a.id).filter((g) => g.date && g.date <= addDays(monday, 41)).map((g) => `${g.text} (para ${dayLabel(g.date)})`));
  if (goals.length) lines.push(`Objetivos con fecha cercana: ${goals.join(' · ')}.`);
  return lines.join('\n');
}
