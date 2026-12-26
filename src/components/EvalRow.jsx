import React from 'react';
import './EvalRow.css';
import { isoOf, addDays, fromIso } from '../lib/areaPlan';
import { deadlinesOn, upcoming } from '../lib/school';

const DAYS = 35; // five weeks from today, in one row
const WD = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// SAVED VARIANT (not used): to try it, import EvalRow instead of EvalStrip in DeskHome.jsx.
// The exams and deliveries as a horizontal calendar: the next five weeks in one row (today in blue, exam days in red, other
// deliveries in amber) and, under it, the next ones with how many days are left. The same dates as the Mes and the Tablero.
export function EvalRow({ plan, now }) {
  const today = isoOf(now);
  const cells = Array.from({ length: DAYS }, (_, k) => addDays(today, k));
  const next = upcoming(plan, today).slice(0, 4);
  return (
    <a className="mo-w mo-eval" href="/school" aria-label="Abrir School">
      <span className="mo-weekhead"><span className="mo-h">Próximas evaluaciones</span><span className="mo-a">Ver School →</span></span>
      <div className="er-strip" role="img" aria-label="Calendario de las próximas cinco semanas con los exámenes marcados">
        {cells.map((d, k) => {
          const dt = fromIso(d);
          const dl = deadlinesOn(plan, d);
          const kind = dl.some((x) => x.deadline.kind === 'exam') ? 'exam' : dl.length ? 'other' : '';
          const label = dl.map(({ course, deadline }) => `${course.name} · ${deadline.label}`).join(' / ');
          const wd = dt.getDay();
          return (
            <span key={d} className={`er-d${d === today ? ' now' : ''}${wd === 0 || wd === 6 ? ' we' : ''}${kind ? ` ${kind}` : ''}`} title={label || undefined}>
              <i>{k === 0 || dt.getDate() === 1 ? MON[dt.getMonth()] : ''}</i>
              <small>{WD[wd]}</small>
              <b>{dt.getDate()}</b>
            </span>
          );
        })}
      </div>
      <ul className="er-next">
        {next.map(({ course, deadline, days }) => (
          <li key={deadline.id} className={deadline.kind === 'exam' ? 'exam' : 'other'}>
            <b>{days === 0 ? 'hoy' : `${days} d`}</b><span>{course.name} · {deadline.label}</span>
          </li>
        ))}
        {next.length === 0 && <li className="none">Sin fechas próximas</li>}
      </ul>
    </a>
  );
}
