import React from 'react';
import { isoOf } from '../lib/areaPlan';
import { upcoming, DEADLINE_KIND_ES } from '../lib/school';

const WINDOW = 30; // days ahead

// Próximas evaluaciones: only the list of what comes in the next 30 days, nearest first, with how many days are left.
export function EvalStrip({ plan, now }) {
  const next = upcoming(plan, isoOf(now)).filter((x) => x.days <= WINDOW);
  return (
    <a className="mo-w mo-eval" href="/school" aria-label="Abrir School">
      <span className="mo-weekhead"><span className="mo-h">Próximas evaluaciones</span><span className="mo-a">30 días</span></span>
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
