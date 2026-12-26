import React, { useContext } from 'react';
import { PlanBadgeContext } from './planBadges';

// The four looks of the plan. The old area board and the motor are not tabs on the computer any more: the motor has its own entry in
// the side bar and the old board is gone there. On the phone the area board stays, as "Áreas", because it is the page of each area.
const TABS = [
  ['day', 'Hoy'],
  ['week', 'Semana'],
  ['month', 'Mes'],
  ['grid30', 'Tablero']
];
const PHONE_TABS = [
  ['day', 'Hoy'],
  ['week', 'Semana'],
  ['month', 'Mes'],
  ['board', 'Áreas'],
  ['grid30', 'Tablero']
];
const onPhone = () => typeof window !== 'undefined' && window.innerWidth <= 768;

// Switch between the ways of looking at the same plan. Tickets, Finanzas and Redes are not here: they live in the side bar (computer),
// the phone menu and the area panels (Redes opens from Sumay).
export function PlanTabs({ value, onChange }) {
  const badges = useContext(PlanBadgeContext);
  return (
    <div className="ap-seg" role="group" aria-label="Vista del plan">
      {(onPhone() ? PHONE_TABS : TABS).map(([id, label]) => {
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
