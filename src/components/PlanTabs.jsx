import React, { useContext } from 'react';
import { PlanBadgeContext } from './planBadges';

const TABS = [
  ['day', 'Día completo'],
  ['board', 'Tablero'],
  ['week', 'Semana'],
  ['month', 'Mes'],
  ['grid30', '30 días'],
  ['motor', 'Motor']
];

// Switch between the ways of looking at the same plan. Tickets, Finanzas and Redes are not here: they live in the side bar (computer),
// the phone menu and the area panels (Redes opens from Sumay).
export function PlanTabs({ value, onChange }) {
  const badges = useContext(PlanBadgeContext);
  return (
    <div className="ap-seg" role="group" aria-label="Vista del plan">
      {TABS.map(([id, label]) => {
        const n = badges[id];
        return (
          <button key={id} aria-pressed={value === id} onClick={() => onChange(id)} title={n ? `${n} pendientes de días anteriores` : undefined}>
            {label}{n ? <span className="ap-badge">{n}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
