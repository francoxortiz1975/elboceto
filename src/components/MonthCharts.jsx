import React from 'react';
import { resultHistory, monthResult, waterfall, monthLabel, monthKey, EVEN_MARGIN } from '../lib/finance';
import './MonthCharts.css';

const eur = (n) => `${Math.abs(Math.round(n)).toLocaleString('es-ES')} €`;
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${eur(n)}`;
export const STATE = { gain: ['▲', 'Ganando'], even: ['=', 'En cero'], deficit: ['▼', 'Déficit'] };

// How the selected month ends, and the months around it as bars above or below zero. Tap a bar to go to that month.
export function MonthResults({ plan, month, onPick }) {
  const now = monthResult(plan, month);
  const list = resultHistory(plan, month);
  const top = Math.max(EVEN_MARGIN, ...list.map((m) => m.result));
  const bottom = Math.max(0, ...list.map((m) => -m.result));
  const zero = (top / (top + bottom)) * 100;
  const size = (v) => (Math.abs(v) / (top + bottom)) * 100;
  const empty = !now.income && !now.spend;
  return (
    <div className="mc">
      {empty ? <div className="mc-verdict">Este mes está vacío</div> : (
        <>
          <div className={`mc-verdict ${now.state}`}><i aria-hidden="true">{STATE[now.state][0]}</i> {STATE[now.state][1]} <b>{signed(now.result)}</b></div>
          <div className="mc-sub">{now.saving ? `Ahorraste ${eur(now.saving)} y ${now.left < 0 ? 'te faltan' : 'te sobran'} ${eur(now.left)}.` : `Ingresos ${eur(now.income)} · gastos ${eur(now.spend)}.`}</div>
        </>
      )}
      {list.length > 0 && (
        <div className="mc-bars">
          {list.map((m) => (
            <button type="button" key={m.key} className={`mc-col ${m.state}${m.key === month ? ' on' : ''}${m.key > monthKey() ? ' later' : ''}`} aria-pressed={m.key === month} onClick={() => onPick(m.key)}
              aria-label={`${monthLabel(m.key)}: ${STATE[m.state][1]} ${signed(m.result)}${m.key > monthKey() ? ' (previsto)' : ''}`}>
              <span className="mc-value">{signed(m.result)}</span>
              <span className="mc-track">
                <i className="mc-zero" style={{ top: `${zero}%` }} />
                <i className="mc-bar" style={m.result >= 0 ? { bottom: `${100 - zero}%`, height: `${size(m.result)}%` } : { top: `${zero}%`, height: `${size(m.result)}%` }} />
              </span>
              <span className="mc-month">{monthLabel(m.key).slice(0, 3)}{m.key > monthKey() ? ' · previsto' : ''}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mc-sub">En cero = entre −{EVEN_MARGIN} y +{EVEN_MARGIN} €. Lo apartado en categorías de ahorro no cuenta como gastado.</div>
    </div>
  );
}

// Where the month's money goes: from the income, each category takes its step, down to what is left.
export function Waterfall({ plan, month }) {
  const steps = waterfall(plan, month);
  const values = steps.flatMap((s) => [s.from, s.to]);
  const max = Math.max(0, ...values); const min = Math.min(0, ...values);
  const span = max - min || 1;
  const pct = (v) => ((v - min) / span) * 100;
  const base = steps[0].value;
  return (
    <ul className="mc-fall">
      {steps.map((s) => (
        <li key={s.id} className={s.kind}>
          <span>{s.label}</span>
          <span className="mc-rail"><i className="mc-zero" style={{ left: `${pct(0)}%` }} /><i className="mc-step" style={{ left: `${pct(Math.min(s.from, s.to))}%`, width: `${Math.max(0.6, (Math.abs(s.to - s.from) / span) * 100)}%` }} /></span>
          <b>{s.kind === 'income' ? eur(s.value) : signed(s.value)}{(s.kind === 'spend' || s.kind === 'saving') && base > 0 ? <small>{Math.round((Math.abs(s.value) / base) * 100)}%</small> : null}</b>
        </li>
      ))}
    </ul>
  );
}
