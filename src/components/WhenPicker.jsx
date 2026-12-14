import React from 'react';
import { whenOptions, placeFor } from '../lib/settle';
import { fmtMin, dayLabel } from '../lib/areaPlan';
import './WhenPicker.css';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const toMin = (s) => (/^\d{2}:\d{2}$/.test(s || '') ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : null);

// The days a choice stands for ({ id, date }).
export function daysOf(choice, today) {
  if (choice.id === 'date') return [choice.date];
  return whenOptions(today).find((o) => o.id === choice.id).days;
}

// Day first, hour optional. Without an hour the scheduling engine picks it, and the line below says where it would go.
export function WhenPicker({ plan, item, today, choice, onChoice, time, onTime }) {
  const options = whenOptions(today);
  const custom = choice.id === 'date';
  const slot = item.area ? placeFor(plan, item, daysOf(choice, today), toMin(time)) : null;
  return (
    <div className="wp">
      <div className="wp-grid" role="group" aria-label="Día">
        {options.map((o) => (
          <button key={o.id} type="button" className="wp-opt" aria-pressed={choice.id === o.id} onClick={() => onChoice({ id: o.id })}>
            <b>{o.label}</b><small>{o.id === 'nextweek' || o.days.length > 1 ? `${dayLabel(o.days[0])} →` : dayLabel(o.days[0])}</small>
          </button>
        ))}
        {/* The real date field sits on top of the button: iOS only opens its calendar from a direct tap on the field. */}
        <label className="wp-opt wp-date" data-on={custom}>
          <b>Otra fecha</b><small>{custom ? dayLabel(choice.date) : 'calendario'}</small>
          <input type="date" aria-label="Otra fecha" min={today} value={custom ? choice.date : ''} onChange={(e) => { if (ISO.test(e.target.value) && e.target.value >= today) onChoice({ id: 'date', date: e.target.value }); }} />
        </label>
      </div>
      <div className="wp-time">
        <label>Hora (opcional)<input type="time" step={900} value={time} onChange={(e) => onTime(e.target.value)} /></label>
        {time && <button type="button" onClick={() => onTime('')}>Que la elija sola</button>}
      </div>
      {slot && <p className="wp-hint">{time ? 'Queda' : 'Según tus reglas'}: <b>{dayLabel(slot.day)} · {fmtMin(slot.at)}–{fmtMin(slot.at + slot.dur)}</b></p>}
    </div>
  );
}

export const slotFor = (plan, item, today, choice, time) => placeFor(plan, item, daysOf(choice, today), toMin(time));
