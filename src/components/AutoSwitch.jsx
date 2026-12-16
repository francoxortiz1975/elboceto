import React from 'react';
import { fromIso, fmtMin, dayLabel } from '../lib/areaPlan';
import './AutoSwitch.css';

// The one place a task is made automatic or manual; the same in the task sheet and in the ticket panel.
export function AutoSwitch({ item, onPatch }) {
  const on = !!(item.iris && item.iris.launch === true);
  if (!on && !(item.dev && !item.done)) return null;
  const timed = /^\d{4}-\d{2}-\d{2}$/.test(item.day || '') && typeof item.at === 'number';
  const when = timed ? fromIso(item.day) : null;
  if (when) when.setHours(0, item.at, 0, 0);
  const ready = !!when && when.getTime() > Date.now();
  const toggle = () => {
    const { batch: _batch, ...iris } = item.iris || {};
    onPatch({ iris: on ? { ...iris, launch: false } : { ...iris, launch: true, state: 'pending', paused: false } });
  };
  return (
    <div className="au-row">
      <div>
        <strong>Automática</strong>
        <span>{on ? (timed ? `corre sola ${dayLabel(item.day)} a las ${fmtMin(item.at)}` : 'corre sola') : ready ? 'la haces tú' : 'agéndala a una hora futura para activarla'}</span>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label="Automática" className="au-switch" disabled={!on && !ready} onClick={toggle} />
    </div>
  );
}
