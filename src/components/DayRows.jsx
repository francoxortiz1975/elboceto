// The rows of a day with "now" and the free stretches between them. The plain list stays one tap away.
import React, { useState } from 'react';
import { fmtMin } from '../lib/areaPlan';
import { timeline, gapHeight } from '../lib/dayLine';

const KEY = 'fldsmdfr_day_style'; // 'list' = the earlier view
export function useDayStyle() {
  const [style, setStyle] = useState(() => { try { return localStorage.getItem(KEY) === 'list' ? 'list' : 'line'; } catch { return 'line'; } });
  const toggle = () => setStyle((s) => { const n = s === 'line' ? 'list' : 'line'; try { localStorage.setItem(KEY, n); } catch { /* storage unavailable */ } return n; });
  return [style, toggle];
}

export const StyleToggle = ({ style, onToggle }) => (
  <button type="button" className="md-autotoggle" onClick={onToggle}>{style === 'line' ? 'Volver a la lista simple' : 'Ver con línea de tiempo'}</button>
);

// row(item, lateText) draws one block
export function DayRows({ style, items, busy, now, row }) {
  if (style === 'list') return <ul>{items.map((it) => row(it, ''))}</ul>;
  return (
    <ul>
      {timeline(items, busy, now).map((e) => {
        if (e.type === 'gap') return <li key={e.key} className="tl-gap" style={{ height: gapHeight(e.min) }}>{e.text}</li>;
        if (e.type === 'now') return <li key={e.key} className="tl-now" aria-label={`Ahora, ${fmtMin(now)}`}><b>{fmtMin(now)}</b><i /><span>ahora</span></li>;
        return row(e.it, e.late);
      })}
    </ul>
  );
}
