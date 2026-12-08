import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { savingsSorted, savingsTotal, savingsTarget, addSaving, deleteSaving, setSavingsTarget } from '../lib/savings';
import { isoOf, dayLabel } from '../lib/areaPlan';
import './SavingsPanel.css';

const eur = (n) => `${(Math.round(n * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} €`;

// What is saved so far: the total, how far to the target, a line to write down a new amount and the last movements.
// compact: the home screens (no history, no target editing).
export function SavingsPanel({ plan, onChange, compact }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [out, setOut] = useState(false);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const [target, setTarget] = useState(null);
  const total = savingsTotal(plan);
  const goal = savingsTarget(plan);
  const list = savingsSorted(plan);
  const add = (e) => {
    e.preventDefault();
    const clean = amount.trim().replace(/^-/, '');
    const signed = out ? `-${clean}` : clean;
    if (addSaving(plan, { amount: signed, date: isoOf(new Date()) }).id === null) { setError('Escribe un importe, por ejemplo 50.'); return; }
    onChange((p) => addSaving(p, { amount: signed, date: isoOf(new Date()), note }).plan);
    setAmount(''); setNote(''); setError(''); setOut(false);
  };
  return (
    <div className="sv">
      <div className="sv-total">{eur(total)}</div>
      {goal > 0 && (
        <>
          <div className="sv-meter"><i style={{ width: `${Math.max(0, Math.min(100, (total / goal) * 100))}%` }} /></div>
          <div className="sv-sub">{Math.round((total / goal) * 100)}% de {eur(goal)}{total < goal ? ` · faltan ${eur(goal - total)}` : ' · meta cumplida'}</div>
        </>
      )}
      <form className="sv-add" onSubmit={add}>
        <button type="button" className={`sv-sign${out ? ' out' : ''}`} onClick={() => setOut(!out)} aria-label={out ? 'Sacando dinero. Tocar para guardar' : 'Guardando dinero. Tocar para sacar'} title={out ? 'Sacar' : 'Guardar'}>{out ? '−' : '+'}</button>
        <input value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} inputMode="decimal" placeholder="Importe" aria-label="Importe en euros" />
        {!compact && <input className="sv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" aria-label="Nota" maxLength={80} />}
        <button type="submit" className="sv-go" aria-label="Anotar"><Plus size={16} /></button>
      </form>
      {error && <div className="sv-err" role="alert">{error}</div>}
      {!compact && (
        <>
          <ul className="sv-list">
            {(all ? list : list.slice(0, 5)).map((x) => (
              <li key={x.id}>
                <span>{dayLabel(x.date)}{x.note ? ` · ${x.note}` : ''}</span>
                <b className={x.amount < 0 ? 'out' : ''}>{x.amount > 0 ? '+' : '−'}{eur(Math.abs(x.amount))}</b>
                <button type="button" aria-label={`Borrar el movimiento de ${eur(x.amount)}`} onClick={() => onChange((p) => deleteSaving(p, x.id))}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
          {list.length > 5 && <button type="button" className="sv-link" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver los ${list.length}`}</button>}
          {target === null ? (
            <button type="button" className="sv-link" onClick={() => setTarget(goal ? String(goal) : '')}>{goal ? 'Cambiar la meta' : 'Poner una meta (por ejemplo Ecuador)'}</button>
          ) : (
            <form className="sv-add" onSubmit={(e) => { e.preventDefault(); onChange((p) => setSavingsTarget(p, target.trim())); setTarget(null); }}>
              <input autoFocus value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="Meta en euros (vacío la quita)" aria-label="Meta de ahorro" />
              <button type="submit" className="sv-go">OK</button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
