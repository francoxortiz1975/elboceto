import React, { useRef, useState } from 'react';
import { SLOTS, answer, photoOf, setMealTime } from '../lib/food';
import { DAY_FROM, DAY_TO, SNAP, fmtMin, durLabel } from '../lib/areaPlan';
import { dragTime } from '../lib/dayLine';
import './MobileDayView.css';
import './MealRow.css';

// A meal in the day, drawn exactly like the other blocks: the box on the left says "comí", the handle on the right moves its time
// (for that day only), and "⋯" holds the rest (no comí, usual time, open in Comida). Once answered it leaves the day.
export function MealRow({ it, onChange, area, color }) {
  const [label, emoji] = SLOTS[it.meal];
  const [menu, setMenu] = useState(false);
  const [drag, setDrag] = useState(null); // { dy, at }
  const ref = useRef(null);
  const photo = photoOf(it.recipe);
  const ate = () => onChange((p) => answer(p, it.day, it.meal, 'ate'));
  const grip = {
    onPointerDown: (e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); ref.current = { y: e.clientY, at: it.at, moved: false }; setDrag({ dy: 0, at: it.at }); },
    onPointerMove: (e) => {
      const d = ref.current; if (!d) return;
      const dy = e.clientY - d.y;
      d.at = dragTime(it.at, dy, { dur: it.dur || 30, from: DAY_FROM, to: DAY_TO, step: SNAP });
      d.moved = d.moved || Math.abs(dy) > 12;
      setDrag({ dy, at: d.at });
    },
    onPointerUp: (e) => { e.stopPropagation(); const d = ref.current; ref.current = null; setDrag(null); if (d && d.moved && d.at !== it.at) onChange((p) => setMealTime(p, it.day, it.meal, d.at)); },
    onPointerCancel: () => { ref.current = null; setDrag(null); }
  };
  return (
    <li data-id={it.id} className={`md-row movable meal${drag ? ' dragging' : ''}`} style={{ '--c': color || '#6cc788', ...(drag ? { transform: `translateY(${drag.dy}px)` } : {}) }}>
      <button type="button" role="checkbox" aria-checked={false} className="md-chk" aria-label={`Comí: ${label}`} onClick={ate}><span className="md-box" aria-hidden="true" /></button>
      <a className="md-body" href="/comida" aria-label={`Abrir en Comida: ${it.text}`}>
        <span className="md-time">{fmtMin(it.at)}–{fmtMin(it.at + (it.dur || 30))} · {durLabel(it.dur || 30)}</span>
        <span className="md-title">{photo ? <img className="meal-photo" src={photo} alt="" /> : <span aria-hidden="true">{emoji} </span>}{it.text}</span>
        <span className="md-area"><i />{area ? `${area.name} · ` : ''}Comida · {label}</span>
      </a>
      {drag && <output className="md-dragtime">{fmtMin(drag.at)}</output>}
      <button type="button" className="md-grip" aria-label={`Mover: ${label} (arrastra)`} {...grip}><span aria-hidden="true">≡</span></button>
      <button type="button" className="md-more" aria-label="Opciones de la comida" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>⋯</button>
      {menu && (
        <div className="meal-menu">
          <button type="button" onClick={() => onChange((p) => answer(p, it.day, it.meal, 'skipped'))}>No comí</button>
          <button type="button" onClick={() => { onChange((p) => setMealTime(p, it.day, it.meal, null)); setMenu(false); }}>Hora habitual</button>
          <a href="/comida">Abrir en Comida</a>
        </div>
      )}
    </li>
  );
}
