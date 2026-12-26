import React from 'react';
import { isoOf, addDays, fromIso } from '../lib/areaPlan';
import { deadlinesOn, upcoming, DEADLINE_KIND_ES } from '../lib/school';

const WEEKS = 5;
const WINDOW = 30; // days ahead for the list
const HEAD = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// Próximas evaluaciones, the same on the computer and on the phone: a five-week calendar (Monday first; today in blue, an exam
// day in red, another delivery in amber) and under it the list of what comes in the next 30 days, with the days left.
export function EvalStrip({ plan, now }) {
  const today = isoOf(now);
  const monday = addDays(today, -((now.getDay() + 6) % 7));
  const cells = Array.from({ length: WEEKS * 7 }, (_, k) => addDays(monday, k));
  const next = upcoming(plan, today).filter((x) => x.days <= WINDOW);
  return (
    <a className="mo-w mo-eval" href="/school" aria-label="Abrir School">
      <span className="mo-weekhead"><span className="mo-h">Próximas evaluaciones</span><span className="mo-a">30 días</span></span>
      <div className="ev-cal" role="img" aria-label="Calendario de las próximas cinco semanas con los exámenes marcados">
        {HEAD.map((h, i) => <span key={i} className="ev-h">{h}</span>)}
        {cells.map((d) => {
          const dl = deadlinesOn(plan, d);
          const kind = dl.some((x) => x.deadline.kind === 'exam') ? 'exam' : dl.length ? 'other' : '';
          const label = dl.map(({ course, deadline }) => `${course.name} · ${deadline.label}`).join(' / ');
          return <span key={d} className={`ev-d${d === today ? ' now' : ''}${d < today ? ' past' : ''}${kind ? ` ${kind}` : ''}`} title={label || undefined}>{fromIso(d).getDate()}</span>;
        })}
      </div>
      <ul className="ev-next">
        {next.map(({ course, deadline, days }) => (
          <li key={deadline.id} className={deadline.kind === 'exam' ? 'exam' : 'other'}>
            <b>{days === 0 ? 'hoy' : `${days} d`}</b>
            <span>{course.name} · {deadline.label}</span>
            <em>{DEADLINE_KIND_ES[deadline.kind] || ''}</em>
          </li>
        ))}
        {next.length === 0 && <li className="none">Nada en los próximos 30 días</li>}
      </ul>
    </a>
  );
}
