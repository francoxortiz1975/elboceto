import React from 'react';
import { AREA_COLORS, isoOf, addDays, fromIso, completePastClasses } from '../lib/areaPlan';
import { deadlinesOn } from '../lib/school';

const LETTER = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

// The next seven days as one row for the phone: the day number and a dot for each area with something that day
// (a red dot when it has an exam, amber for another delivery). The whole card opens the week.
export function WeekStrip({ plan: raw, now, onOpen }) {
  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const hidden = plan.hidden || [];
  const days = Array.from({ length: 7 }, (_, k) => {
    const d = addDays(today, k);
    const areas = [...new Set(plan.items.filter((i) => i.day === d && !i.done && !hidden.includes(i.area)).map((i) => i.area))]
      .map((id) => plan.areas.find((a) => a.id === id)).filter(Boolean);
    return { d, areas, dl: deadlinesOn(plan, d) };
  });
  return (
    <a className="mo-w ws" href="/?view=planner&tab=week" aria-label="Abrir la semana en grande" onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>
      <span className="mo-weekhead"><span className="mo-h">Próximos 7 días</span><span className="mo-a">Ver en grande →</span></span>
      <div className="ws-days">
        {days.map(({ d, areas, dl }) => (
          <span key={d} className={`ws-d${d === today ? ' now' : ''}`}>
            <small>{LETTER[fromIso(d).getDay()]}</small>
            <b>{Number(d.slice(8))}</b>
            <i className="ws-dots">
              {dl.map(({ deadline }) => <u key={deadline.id} className={deadline.kind === 'exam' ? 'exam' : 'other'} />)}
              {areas.slice(0, 3).map((a) => <u key={a.id} style={{ '--c': AREA_COLORS[a.c % AREA_COLORS.length] }} />)}
            </i>
          </span>
        ))}
      </div>
    </a>
  );
}
