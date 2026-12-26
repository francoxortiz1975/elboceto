import React from 'react';
import { SavingsPanel } from './SavingsPanel';
import { groceryOf } from '../lib/grocery';
import { hasFinance, totals, monthKey, monthLabel } from '../lib/finance';

const eur = (n) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(Math.round(n))} €`;

// The money of the month in one card, the same on the computer and on the phone: what is left, the shopping list and the savings.
export function MoneyCard({ plan, onChange }) {
  const fin = hasFinance(plan) ? totals(plan, monthKey()) : null;
  const need = groceryOf(plan).items.filter((i) => i.need);
  return (
    <section className="mo-w mo-money">
      <h2 className="mo-h">Dinero</h2>
      {fin && (
        <a className="mny-row" href="/finanzas">
          <span className="mny-k">{monthLabel(monthKey())}</span>
          <strong style={fin.left < 0 ? { color: 'var(--mo-red)' } : undefined}>{fin.left < 0 ? '−' : ''}{eur(Math.abs(fin.left))}</strong>
          <span className="mo-mu">quedan de {eur(fin.income)}</span>
          <span className="mo-meter" style={{ '--c': 'var(--mo-or)' }}><b style={{ width: `${fin.income > 0 ? Math.min(100, (fin.spend / fin.income) * 100) : 0}%` }} /></span>
        </a>
      )}
      <a className="mny-row" href="/super">
        <span className="mny-k">Súper</span>
        <span>{need.length ? `${need.length} en la lista` : 'Lista vacía'}</span>
        <span className="mo-mu">{need.slice(0, 3).map((i) => i.name).join(', ')}{need.length > 3 ? '…' : ''}</span>
      </a>
      <div className="mny-row">
        <span className="mny-k">Ahorro total</span>
        <SavingsPanel plan={plan} onChange={onChange} compact />
      </div>
    </section>
  );
}
