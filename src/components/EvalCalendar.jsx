import React from 'react';
import { isoOf, addDays, fromIso } from '../lib/areaPlan';
import { deadlinesOn } from '../lib/school';

const WEEKS = 5;
const HEAD = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// Five weeks from this Monday: today in blue, a day with an exam in red, with another delivery in amber. The same dates as the Mes and the Tablero.
export function EvalCalendar({ plan, now }) {
  const today = isoOf(now);
  const monday = addDays(today, -((now.getDay() + 6) % 7));
  const cells = Array.from({ length: WEEKS * 7 }, (_, k) => addDays(monday, k));
  return (
    <div className="ec" role="img" aria-label="Calendario de las próximas cinco semanas con los exámenes marcados">
      {HEAD.map((h, i) => <span key={i} className="ec-h">{h}</span>)}
      {cells.map((d) => {
        const dl = deadlinesOn(plan, d);
        const kind = dl.some((x) => x.deadline.kind === 'exam') ? 'exam' : dl.length ? 'other' : '';
        const label = dl.map(({ course, deadline }) => `${course.name} · ${deadline.label}`).join(' / ');
        return <span key={d} className={`ec-d${d === today ? ' now' : ''}${d < today ? ' past' : ''}${kind ? ` ${kind}` : ''}`} title={label || undefined}>{fromIso(d).getDate()}</span>;
      })}
    </div>
  );
}
