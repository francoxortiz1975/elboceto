import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { fmtMin, durOf, isoOf } from '../lib/areaPlan';
import { nowNext, moveTarget } from '../lib/mando';
import { resolveItem } from '../lib/scheduler/overdue';
import './NowStrip.css';

const inText = (m) => (m < 60 ? `en ${m} min` : `en ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);

// The one line that answers "what now?": the running block with how much is left, what follows and when, and the two things
// one does with it: done, or move it.
export function NowStrip({ plan, now, onChange }) {
  const [moving, setMoving] = useState(false);
  const { current, next, left, pct, wait, fixed, past } = nowNext(plan, now);
  const area = (it) => (plan.areas.find((a) => a.id === it.area) || {}).name || '';
  const focus = current || next;
  const done = () => { onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === focus.id ? { ...i, done: true } : i)) })); setMoving(false); };
  const move = (how) => {
    const target = moveTarget(focus, how, new Date());
    onChange((p) => resolveItem(p, focus.id, { action: 'move', via: 'accept', target, today: isoOf(new Date()), by: 'user' }).plan);
    setMoving(false);
  };
  return (
    <section className="nw" aria-label="Ahora y lo que sigue">
      <div className="nw-now">
        <span className="nw-label">Ahora{current ? ` · ${area(current)}` : ''}</span>
        <h2>{current ? current.text : 'Libre'}</h2>
        {current ? (
          <>
            <span className="nw-bar"><i style={{ width: `${pct}%` }} /></span>
            <small>{fmtMin(current.at)} – {fmtMin(current.at + durOf(current))} · quedan {left} min</small>
          </>
        ) : <small>{past.length ? `${past.length} de antes sin marcar` : 'Nada en marcha'}</small>}
      </div>
      <div className="nw-next">
        <span className="nw-label">Sigue</span>
        {next ? <><b>{next.text}</b><small>{area(next)} · {fmtMin(next.at)}</small><em>{inText(wait)}</em></> : <b>Nada más por hoy</b>}
      </div>
      {focus && (
        <div className="nw-acts">
          <button type="button" className="go" onClick={done} aria-label={`Marcar hecho: ${focus.text}`}><Check size={15} /> {current ? 'Hecho' : 'Ya hice la siguiente'}</button>
          {!fixed && !moving && <button type="button" onClick={() => setMoving(true)} aria-label={`Mover: ${focus.text}`}>Mover…</button>}
          {!fixed && moving && (
            <div className="nw-move" role="group" aria-label="Mover a">
              <button type="button" onClick={() => move('hour')}>En 1 h</button>
              <button type="button" onClick={() => move('later')}>Más tarde</button>
              <button type="button" onClick={() => move('tomorrow')}>Mañana</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
