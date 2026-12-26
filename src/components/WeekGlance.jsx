import React from 'react';
import { AREA_COLORS, fmtMin, isoOf, addDays, fromIso, isClass, completePastClasses } from '../lib/areaPlan';
import { deadlinesOn, DEADLINE_KIND_ES } from '../lib/school';

const DAY = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MAX_LINES = 6; // lines per day; with more, the last one says how many are hidden

// The next seven days, starting today, with what is really in them: hour, name and area colour of every block, School exams and
// deliveries first. On the computer the days are columns side by side (`horizontal`); on the phone they stack. The whole card opens the week.
export function WeekGlance({ plan: raw, now, onOpen, horizontal = false }) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const hidden = plan.hidden || [];
  const perDay = Array.from({ length: 7 }, (_, k) => {
    const d = addDays(today, k);
    const shown = plan.items
      .filter((i) => i.day === d && !hidden.includes(i.area))
      .map((item) => ({ item, cls: isClass(item), area: plan.areas.find((a) => a.id === item.area) }))
      .filter((x) => x.area)
      .sort((x, y) => (typeof x.item.at === 'number' ? x.item.at : 1e6) - (typeof y.item.at === 'number' ? y.item.at : 1e6));
    return { d, k, shown, dl: deadlinesOn(plan, d) };
  });
  return (
    <a className="mo-w mo-week" href="/?view=planner&tab=week" aria-label="Abrir la semana en grande" onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>
      <span className="mo-weekhead"><span className="mo-h">Próximos 7 días</span><span className="mo-a">Ver en grande →</span></span>
      <div className={`wg-days${horizontal ? ' h' : ''}`}>
        {perDay.map(({ d, shown, dl }) => {
          const room = Math.max(1, MAX_LINES - dl.length);
          const lines = shown.length > room ? shown.slice(0, room - 1) : shown;
          const extra = shown.length - lines.length;
          return (
            <div key={d} className={`wg-day${d === today ? ' now' : ''}`}>
              <div className="wg-head"><b>{DAY[fromIso(d).getDay()]} {Number(d.slice(8))}</b>{d === today && <em>hoy</em>}</div>
              <ul>
                {dl.map(({ course, deadline }) => (
                  <li key={deadline.id} className="wg-dl" style={{ '--c': deadline.kind === 'exam' ? '#ef4444' : '#f59e0b' }}>
                    <span className="wg-t">{deadline.time || '·'}</span><span className="wg-x"><b>{DEADLINE_KIND_ES[deadline.kind] || 'Fecha'}</b> · {course.name}</span>
                  </li>
                ))}
                {lines.map(({ item, cls, area }) => (
                  <li key={item.id} className={`${item.done ? 'done' : ''}${cls ? ' cls' : ''}`} style={{ '--c': AREA_COLORS[area.c % AREA_COLORS.length] }} title={area.name}>
                    <span className="wg-t">{typeof item.at === 'number' ? fmtMin(item.at) : '·'}</span><span className="wg-x">{item.text}</span>
                  </li>
                ))}
                {extra > 0 && <li className="wg-more">+{extra} más</li>}
                {shown.length === 0 && dl.length === 0 && <li className="wg-free">Libre</li>}
              </ul>
            </div>
          );
        })}
      </div>
      <span className="mo-mu mo-mono">tachado: hecho · borde: color del área · rojo: examen</span>
    </a>
  );
}
