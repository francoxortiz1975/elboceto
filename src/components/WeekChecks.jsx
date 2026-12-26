import React from 'react';
import { Check } from 'lucide-react';
import { HABITS, mondayOf, habitCount, tapHabit, habitYear } from '../lib/habits';

// The goals of the week as check marks: Gym 3 times, a video of Sumay twice. One tap ticks one, a tap on a ticked one undoes it.
export function WeekChecks({ plan, onChange, now }) {
  const monday = mondayOf(now);
  const year = String(now.getFullYear());
  return (
    <section className="mo-w hb" aria-label="Metas de la semana">
      <h2 className="mo-h">Metas de la semana</h2>
      {HABITS.map((h) => {
        const n = habitCount(plan, h.id, monday);
        return (
          <div key={h.id} className="hb-row" style={{ '--c': h.color }}>
            <div className="hb-name">
              <b>{h.name}</b>
              <small>{n >= h.per ? 'Listo ✓' : `${n} de ${h.per} esta semana`} · año {habitYear(plan, h.id, year)}</small>
            </div>
            <div className="hb-dots">
              {Array.from({ length: h.per }, (_, i) => (
                <button key={i} type="button" className={`hb-dot${i < n ? ' on' : ''}`} aria-pressed={i < n} aria-label={`${h.name}, vez ${i + 1} de ${h.per}`} onClick={() => onChange(tapHabit(h.id, monday, h.per, i))}>
                  {i < n && <Check size={20} strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
