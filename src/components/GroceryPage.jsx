import React, { useState } from 'react';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './GoalPages.css';
import './GroceryPage.css';
import { isoOf, dayLabel, daysBetween } from '../lib/areaPlan';
import * as S from '../lib/grocery';

const eur = (n) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 2 })} €`;
const IDEAS = [['Leche', 'fresco'], ['Huevos', 'fresco'], ['Fruta', 'fresco'], ['Verduras', 'fresco'], ['Pan', 'fresco'], ['Pollo', 'congelado'], ['Verdura congelada', 'congelado'], ['Arroz', 'despensa'], ['Pasta', 'despensa'], ['Café', 'despensa'], ['Papel higiénico', 'otro']];

// The shop list (big boxes to tick while walking), closing the trip, and what the trips say.
export function GroceryPage({ plan, onChange }) {
  const today = isoOf(new Date());
  const [name, setName] = useState('');
  const [kind, setKind] = useState('fresco');
  const [total, setTotal] = useState('');
  const [all, setAll] = useState(false);
  const { items, trips } = S.groceryOf(plan);
  const list = items.filter((i) => i.need);
  const got = list.filter((i) => i.got);
  const due = S.due(plan, today);
  const sum = S.summary(plan, today);
  const add = (e) => { e.preventDefault(); if (!name.trim()) return; onChange((p) => S.addProduct(p, { name, kind })); setName(''); };
  const finish = (e) => { e.preventDefault(); onChange((p) => S.finishTrip(p, { date: today, total })); setTotal(''); };
  return (
    <div className="nx-root mo-root nx-themed"><div className="mo-hud mo-iris gp">
      <header className="mo-top"><a className="gp-back" href="/inicio"><ArrowLeft size={15} /> Inicio</a><h1>Súper</h1><span className="mo-mu">{list.length} en la lista</span></header>

      <section className="mo-w">
        <h2 className="mo-h">La lista</h2>
        <form className="gp-new" onSubmit={add}>
          <input className="mo-in" value={name} onChange={(e) => setName(e.target.value)} placeholder="Añadir algo…" aria-label="Añadir a la lista" enterKeyHint="done" />
          <select className="mo-in" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Tipo">{Object.entries(S.KINDS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
          <button type="submit" className="mo-btn go" disabled={!name.trim()}><Plus size={14} /> Añadir</button>
        </form>
        {list.length === 0 && <p className="mo-mu">La lista está vacía.</p>}
        {S.AISLES.map(([k, label]) => {
          const mine = list.filter((i) => S.aisleOf(i) === k);
          if (!mine.length) return null;
          return (
            <div key={k}>
              <h3 className="gr-kind">{label}</h3>
              <ul className="gr-list">{mine.map((i) => (
                <li key={i.id} className={i.got ? 'got' : ''}>
                  <button type="button" className="gr-tick" role="checkbox" aria-checked={!!i.got} onClick={() => onChange((p) => S.editProduct(p, i.id, { got: !i.got }))}><span className="box"><Check size={16} /></span><span className="name">{i.name}</span></button>
                  <select className="gr-aisle" aria-label={`Sección de ${i.name}`} value={S.aisleOf(i)} onChange={(e) => onChange((p) => S.editProduct(p, i.id, { aisle: e.target.value }))}>{S.AISLES.map(([a, l]) => <option key={a} value={a}>{l}</option>)}</select>
                  <button type="button" className="gp-x" aria-label={`Quitar ${i.name} de la lista`} onClick={() => onChange((p) => ((i.bought || []).length ? S.editProduct(p, i.id, { need: false, got: false }) : S.removeProduct(p, i.id)))}><Trash2 size={15} /></button>
                </li>
              ))}</ul>
            </div>
          );
        })}
        {(got.length > 0 || list.length > 0) && (
          <form className="gr-finish" onSubmit={finish}>
            <input className="mo-in" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="Total del ticket (€)" aria-label="Total del ticket" />
            <button type="submit" className="mo-btn go" disabled={!got.length && !total.trim()}>Terminar compra ({got.length})</button>
          </form>
        )}
        <p className="mo-mu">Lo marcado queda como comprado hoy; lo demás se queda para la próxima.</p>
      </section>

      {(due.length > 0 || items.length === 0) && (
        <section className="mo-w">
          <h2 className="mo-h">{items.length === 0 ? 'Para empezar' : 'Seguramente toca reponer'}</h2>
          <div className="gr-chips">
            {items.length === 0 && IDEAS.map(([n, k]) => <button type="button" key={n} onClick={() => onChange((p) => S.addProduct(p, { name: n, kind: k }))}><Plus size={12} /> {n}</button>)}
            {due.map((d) => <button type="button" key={d.item.id} onClick={() => onChange((p) => S.editProduct(p, d.item.id, { need: true }))}><Plus size={12} /> {d.item.name}<small>cada {d.every} d{d.measured ? '' : ' aprox.'}</small></button>)}
          </div>
        </section>
      )}

      <section className="mo-w">
        <h2 className="mo-h">Cómo vas este mes</h2>
        <div className="gr-stats">
          <div><b style={{ color: sum.trips > S.TARGET_TRIPS ? 'var(--mo-or)' : undefined }}>{sum.trips}</b><span>idas (meta {S.TARGET_TRIPS})</span></div>
          <div><b>{eur(sum.spent)}</b><span>gastado{sum.budget ? ` de ${eur(sum.budget)}` : ''}</span></div>
          <div><b>{sum.average ? eur(sum.average) : '—'}</b><span>por compra</span></div>
          <div><b>{sum.lastTrip ? daysBetween(sum.lastTrip, today) : '—'}</b><span>días desde la última</span></div>
        </div>
        {sum.budget > 0 && <div className="gp-meter" style={{ marginTop: 10 }}><u style={{ width: `${Math.min(100, (sum.spent / sum.budget) * 100)}%`, background: sum.spent > sum.budget ? 'var(--mo-red)' : undefined }} /></div>}
        <p className="mo-mu" style={{ marginTop: 8 }}>{sum.last28 > S.TARGET_TRIPS ? `Fuiste ${sum.last28} veces en 4 semanas. Juntando lo de despensa y congelados en 2 compras, a la de fresco le basta con algo rápido.` : 'Se compara con tu presupuesto de Comida en Finanzas; no se suma otra vez a tus gastos.'}</p>
        {trips.length > 0 && (
          <>
            <ul className="gr-trips">{trips.slice().reverse().slice(0, all ? 40 : 4).map((t) => <li key={t.id}><span>{dayLabel(t.date)} · {t.count} cosas</span><b>{t.total ? eur(t.total) : '—'}</b><button type="button" className="gp-x" aria-label={`Borrar la compra del ${dayLabel(t.date)}`} onClick={() => onChange((p) => S.removeTrip(p, t.id))}><Trash2 size={14} /></button></li>)}</ul>
            {trips.length > 4 && <button type="button" className="gp-link" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver las ${trips.length}`}</button>}
          </>
        )}
      </section>

      <section className="mo-w">
        <h2 className="mo-h">Con la foto del ticket</h2>
        <p className="mo-mu">Manda la foto (o la captura de Lidl Plus) a tu conversación de IRIS y dile “registra esta compra”: marca lo que compraste, anota el total y deja en la lista lo que faltó.</p>
      </section>
    </div></div>
  );
}
