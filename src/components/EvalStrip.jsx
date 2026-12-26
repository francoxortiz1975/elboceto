import React from 'react';
import { isoOf, addDays, fromIso } from '../lib/areaPlan';
import { deadlinesOn, upcoming } from '../lib/school';

const WEEKS = 5;
const HEAD = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// Próximas evaluaciones across the top of Inicio: on the left a five-week calendar (Monday first; today in blue, an exam day in red,
// another delivery in amber), on the right the next dates with how many days are left. The same dates as the Mes and the Tablero.
export function EvalStrip({ plan, now }) {
  const today = isoOf(now);
  const monday = addDays(today, -((now.getDay() + 6) % 7));
  const cells = Array.from({ length: WEEKS * 7 }, (_, k) => addDays(monday, k));
  const next = upcoming(plan, today).slice(0, 6);
  return (
    <a className="mo-w mo-eval" href="/school" aria-label="Abrir School">
      <span className="mo-weekhead"><span className="mo-h">Próximas evaluaciones</span><span className="mo-a">Ver School →</span></span>
      <div className="ev-body">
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
              <b>{days === 0 ? 'hoy' : `${days} d`}</b><span>{course.name} · {deadline.label}</span>
            </li>
          ))}
          {next.length === 0 && <li className="none">Sin fechas próximas</li>}
        </ul>
      </div>
    </a>
  );
}
