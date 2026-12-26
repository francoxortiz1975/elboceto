import React from 'react';
import { AREA_COLORS, fmtMin } from '../lib/areaPlan';
import { weekGrid } from '../lib/mando';
import { deadlinesOn, DEADLINE_KIND_ES } from '../lib/school';

const DAY = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const MAX_LINES = 6; // lines per day; with more, the last one says how many are hidden

// The week at a glance, day by day with what is really in it: hour, name and area colour of every block, School exams and
// deliveries first. Days already gone show only what was left undone. The whole card opens the week.
export function WeekGlance({ plan, now, onOpen }) {
  const { days, today, rows } = weekGrid(plan, now);
  const hidden = (plan && plan.hidden) || [];
  const perDay = days.map((d, k) => {
    const all = rows
      .filter(({ area }) => !hidden.includes(area.id))
      .flatMap(({ area, cells }) => cells[k].map(({ item, cls }) => ({ item, cls, area })))
      .sort((a, b) => (typeof a.item.at === 'number' ? a.item.at : 1e6) - (typeof b.item.at === 'number' ? b.item.at : 1e6));
    const past = d < today;
    const shown = past ? all.filter((x) => !x.item.done) : all;
    return { d, k, past, shown, done: all.length - all.filter((x) => !x.item.done).length, dl: deadlinesOn(plan, d) };
  });
  return (
    <a className="mo-w mo-week" href="/?view=planner&tab=week" aria-label="Abrir la semana en grande" onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>
      <span className="mo-weekhead"><span className="mo-h">Esta semana</span><span className="mo-a">Ver en grande →</span></span>
      <div className="wg-days">
        {perDay.map(({ d, k, past, shown, done, dl }) => {
          const room = Math.max(1, MAX_LINES - dl.length);
          const lines = shown.length > room ? shown.slice(0, room - 1) : shown;
          const extra = shown.length - lines.length;
          return (
            <div key={d} className={`wg-day${d === today ? ' now' : ''}${past ? ' past' : ''}`}>
              <div className="wg-head"><b>{DAY[k]} {Number(d.slice(8))}</b>{d === today && <em>hoy</em>}</div>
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
                {shown.length === 0 && dl.length === 0 && <li className="wg-free">{past && done ? `✓ ${done} hechas` : 'Libre'}</li>}
              </ul>
            </div>
          );
        })}
      </div>
      <span className="mo-mu mo-mono">tachado: hecho · borde: color del área · rojo: examen</span>
    </a>
  );
}
