import React from 'react';
import { deadlinesOn, DEADLINE_KIND_ES } from '../lib/school';
import { dayLabel } from '../lib/areaPlan';
import './MonthGrid.css';

// Exams and deliveries of School for the given days, read from School (not editable here). The same pills the Mes, Semana
// and Tablero views show, so every view of the plan tells the same dates. Nothing is drawn when the days have none.
export function DeadlineStrip({ plan, days, withDay = true, className = '' }) {
  const rows = days.flatMap((iso) => deadlinesOn(plan, iso).map((x) => ({ iso, ...x })));
  if (!rows.length) return null;
  return (
    <div className={`dl-strip ${className}`} role="list" aria-label="Exámenes y entregas">
      {rows.map(({ iso, course, deadline }) => (
        <div key={`${iso}:${deadline.id}`} role="listitem" className={`mg-dl${deadline.kind === 'exam' ? ' exam' : ''}`} title={deadline.note || ''}>
          {withDay && <em>{dayLabel(iso)}</em>} {deadline.time && /^\d{1,2}:\d{2}$/.test(deadline.time) && <b>{deadline.time}</b>} {deadline.label || DEADLINE_KIND_ES[deadline.kind] || 'Fecha'} · {course.name}
        </div>
      ))}
    </div>
  );
}
