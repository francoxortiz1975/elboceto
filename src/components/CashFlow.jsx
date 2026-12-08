import React, { useState } from 'react';
import { cashFlow, monthKey } from '../lib/finance';
import './CashFlow.css';

const eur = (n) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('es-ES')} €`;
const KIND = { in: ['▲', 'Ingreso'], out: ['▼', 'Gasto'], buy: ['◆', 'Compra'] };

// The money along the month: what is left each day, as steps. A mark on every day something arrives or leaves;
// move over the chart (or use the arrow keys) to read a day.
export function CashFlow({ plan, month }) {
  const flow = cashFlow(plan, month);
  const n = flow.days.length;
  const today = month === monthKey() ? new Date().getDate() : null;
  const [picked, setPicked] = useState(null);
  const sel = flow.days[Math.min(n, picked || today || n) - 1];
  const max = Math.max(0, ...flow.days.map((d) => d.balance));
  const min = Math.min(0, ...flow.days.map((d) => d.balance));
  const span = max - min || 1;
  const x = (d) => ((d - 0.5) / n) * 100;
  const y = (v) => 6 + ((max - v) / span) * 88;
  // a step per day: flat across the day, then up or down at the next one
  const line = flow.days.map((d, i) => `${i ? 'V' : `M0 `}${y(d.balance)} H${(d.d / n) * 100}`).join(' ');
  const pick = (e) => { const r = e.currentTarget.getBoundingClientRect(); setPicked(Math.max(1, Math.min(n, Math.ceil(((e.clientX - r.left) / r.width) * n)))); };
  const key = (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); setPicked(Math.max(1, Math.min(n, sel.d + (e.key === 'ArrowLeft' ? -1 : 1)))); };

  return (
    <div className="cf">
      <div className="cf-plot" tabIndex={0} role="group" aria-label={`Saldo por día. Termina en ${eur(flow.end)}. Usa las flechas para recorrer los días.`} onPointerMove={pick} onPointerDown={pick} onKeyDown={key}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line className="cf-zero" x1="0" x2="100" y1={y(0)} y2={y(0)} />
          <path className="cf-area" d={`${line} V${y(0)} H0 Z`} />
          <path className="cf-line" d={line} />
          {today && <line className="cf-today" x1={x(today)} x2={x(today)} y1="0" y2="100" />}
          <line className="cf-cross" x1={x(sel.d)} x2={x(sel.d)} y1="0" y2="100" />
        </svg>
        {flow.days.filter((d) => d.events.length).map((d) => {
          const kind = d.events.some((e) => e.kind === 'in') ? 'in' : d.events.some((e) => e.kind === 'buy') ? 'buy' : 'out';
          return <i key={d.d} className={`cf-mark ${kind}`} style={{ left: `${x(d.d)}%`, top: `${y(d.balance)}%` }} aria-hidden="true">{KIND[kind][0]}</i>;
        })}
        <span className="cf-y" style={{ top: `${y(max)}%` }}>{eur(max)}</span>
        <span className="cf-y" style={{ top: `${y(0)}%` }}>0</span>
        {min < 0 && <span className="cf-y" style={{ top: `${y(min)}%` }}>{eur(min)}</span>}
      </div>
      <div className="cf-x" aria-hidden="true">{[1, 8, 15, 22, n].map((d) => <span key={d} style={{ left: `${x(d)}%` }}>{d}</span>)}</div>
      <div className="cf-legend">
        {Object.entries(KIND).map(([k, [mark, label]]) => <span key={k}><i className={k}>{mark}</i> {label}</span>)}
        <span><i className="today" /> hoy</span>
      </div>
      <div className="cf-detail" aria-live="polite">
        <strong>Día {sel.d}</strong><span>quedan <b className={sel.balance < 0 ? 'neg' : ''}>{eur(sel.balance)}</b></span>
        {sel.events.length > 0 && <ul>{sel.events.map((e) => <li key={e.id}><i className={e.kind}>{KIND[e.kind][0]}</i><span>{e.label}{e.assumed ? ' (sin día)' : ''}</span><span>{e.kind === 'in' ? '+' : '−'}{eur(Math.abs(e.amount))}</span></li>)}</ul>}
      </div>
      {(flow.undated.incomes > 0 || flow.undated.items > 0) && (
        <p className="cf-note">
          Para que sea real, ponle el día a cada cosa (tócala en Gastos o Ingresos).
          {flow.undated.incomes > 0 ? ` ${flow.undated.incomes} ${flow.undated.incomes === 1 ? 'ingreso sin día cuenta' : 'ingresos sin día cuentan'} el día 1.` : ''}
          {flow.undated.items > 0 ? ` ${flow.undated.items} ${flow.undated.items === 1 ? 'gasto sin día se reparte' : 'gastos sin día se reparten'} por todo el mes (${eur(flow.spread)}).` : ''}
        </p>
      )}
    </div>
  );
}
