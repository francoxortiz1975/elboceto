import React from 'react';
import { NIGHT_MODES, NIGHT_LABEL, nightModeOf, setNightMode, quota, nightQueue } from '../lib/nightPlan';
import './NightControl.css';

// How much IRIS may work on its own while you sleep, and what the quota says right now.
export function NightControl({ plan, now, onChange }) {
  const mode = nightModeOf(plan);
  const q = quota(plan, mode, now);
  const queue = nightQueue(plan, now);
  return (
    <section className="mo-w ng">
      <h2 className="mo-h">Modo nocturno</h2>
      <div className="ng-modes" role="group" aria-label="Modo nocturno">
        {Object.keys(NIGHT_MODES).map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => onChange((p) => setNightMode(p, m))}>{NIGHT_LABEL[m]}{NIGHT_MODES[m] ? <small>{NIGHT_MODES[m]}%</small> : null}</button>)}
      </div>
      {mode === 'off' ? <p className="mo-mu">Solo corre lo que tú agendas, a su hora.</p> : (
        <>
          <p style={{ color: q.ok ? 'var(--mo-gr)' : 'var(--mo-or)' }}>{q.ok ? 'Esta noche puede adelantar trabajo' : `En espera: ${q.why}`}</p>
          {q.rate !== undefined && <p className="mo-mu mo-mono">semana usada {q.used}% · quedan {q.daysLeft} días · {q.rate}% por día (mínimo {q.floor}%)</p>}
          <p className="mo-mu">{queue.length ? `En cola para adelantar: ${queue.length}. Sigue: ${(queue[0].dev && queue[0].dev.code) || queue[0].text}.` : 'No hay trabajo nocturno en cola.'} Entre 00:05 y 02:30, una tanda por noche, con el Mac encendido.</p>
        </>
      )}
    </section>
  );
}
