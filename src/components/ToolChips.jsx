import React, { useState } from 'react';
import { macOf, resetDate } from '../lib/macStatus';
import { useTempo, USAGE_URL } from './MandoWidgets';
import { TempoWindow } from './TempoWindow';
import './TempoWindow.css';

const pctOf = (data, now) => { const r = data ? resetDate(data.reset, now) : null; return data && !(r && r <= now) ? data.pct : null; };
const tone = (p) => (p == null ? '' : p >= 85 ? 'hot' : p >= 60 ? 'warm' : '');

// The tools of the day as small chips, each with its one number: Claude's usage, today's Tempo colour, IRIS, MediLyft.
// Tempo opens its week window; the others lead to their page.
export function ToolChips({ plan, now, irisNext, unclosed, tk }) {
  const tempo = useTempo(now);
  const [week, setWeek] = useState(false);
  const usage = (macOf(plan) || {}).usage;
  const s = pctOf(usage && usage.session, now);
  const w = pctOf(usage && usage.week, now);
  const color = tempo && tempo.today;
  const left = tempo && tempo.left;
  return (
    <section className="mo-w tc" aria-label="Herramientas">
      <h2 className="mo-h">Herramientas</h2>
      <div className="tc-row">
        <a className={`tc-chip ${tone(s)}`} href={USAGE_URL} target="_blank" rel="noopener noreferrer"><b>Claude</b><span>{s == null ? 'sin dato' : `sesión ${s}%`}{w != null ? ` · semana ${w}%` : ''}</span></a>
        <button type="button" className="tc-chip" onClick={() => setWeek(true)}>
          <b><i className={`tc-dot ${color || 'none'}`} />Tempo</b><span>{tempo === undefined ? '…' : color || 'sin dato'}{left ? ` · rojos ${left.rojo}` : ''}</span>
        </button>
        <a className={`tc-chip${unclosed > 0 ? ' warm' : ''}`} href="/iris"><b>IRIS</b><span>{unclosed > 0 ? `${unclosed} sin cerrar` : irisNext ? ((irisNext.item.dev && irisNext.item.dev.code) || 'siguiente') : 'al día'}</span></a>
        {tk && <a className={`tc-chip${tk.counts.attention ? ' warm' : ''}`} href="/medilyft"><b>MediLyft</b><span>{tk.counts.attention ? `${tk.counts.attention} ${tk.counts.attention === 1 ? 'espera' : 'esperan'}` : 'nada espera'}</span></a>}
      </div>
      {week && <TempoWindow now={now} left={left} log={plan && plan.tempoLog} onClose={() => setWeek(false)} />}
    </section>
  );
}
