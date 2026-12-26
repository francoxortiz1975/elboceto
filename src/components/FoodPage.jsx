// /comida: what to eat now (options from the person's own list), the week's meals, the Sunday prep and the cookies.
import React, { useState } from 'react';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './GoalPages.css';
import './FoodPage.css';
import { isoOf, addDays, dayLabel, fmtMin, fromIso } from '../lib/areaPlan';
import { mondayOf } from '../lib/weekStats';
import * as F from '../lib/food';
import credits from '../lib/foodCredits.json';

export function FoodPage({ plan, onChange }) {
  const today = isoOf(new Date());
  const monday = mondayOf(today);
  const [prep, setPrep] = useState([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ name: '', slot: 'almuerzo', needs: '' });
  const week = F.weekMeals(plan, monday, today);
  const past = week.flatMap((d) => d.meals);
  const eaten = past.filter((m) => m.ate).length;
  const nextSunday = addDays(monday, 6);
  const lunches = F.recipesOf(plan).filter((r) => r.slots.includes('almuerzo') && r.needs.length);
  const month = today.slice(0, 7);
  const addPrep = () => {
    const chosen = lunches.filter((r) => prep.includes(r.id));
    onChange((p) => chosen.reduce((x, r) => F.needsToList(x, r), p));
    setMsg('Ingredientes en la lista del súper.'); setPrep([]);
  };

  return (
    <div className="nx-root mo-root nx-themed"><div className="mo-hud mo-iris fd">
      <header className="mo-top"><a className="gp-back" href="/inicio"><ArrowLeft size={15} /> Inicio</a><h1>Comida</h1><a className="mo-a" href="/super">Súper →</a></header>

      <section className="mo-w">
        <h2 className="mo-h">Hoy</h2>
        {F.slotsOf(plan, today).map(({ slot, at }) => {
          const r = F.recipeFor(plan, today, slot);
          const { ate, skipped } = F.entryOf(plan, today, slot);
          const say = (what) => onChange((p) => F.answer(F.pick(p, today, slot, r && r.id), today, slot, what));
          return (
            <div className="fd-slot" key={slot}>
              <div className="fd-head"><b>{F.SLOTS[slot][1]} {F.SLOTS[slot][0]}</b><span className="mo-mu">{fmtMin(at)}</span>
                <span className="fd-answer">
                  <button type="button" className={`mo-btn${ate ? ' go' : ''}`} aria-pressed={!!ate} onClick={() => say('ate')}>{ate ? <><Check size={14} /> Comí</> : 'Comí'}</button>
                  <button type="button" className="mo-btn" aria-pressed={!!skipped} onClick={() => say('skipped')}>{skipped ? '✕ No comí' : 'No comí'}</button>
                </span>
              </div>
              <div className="fd-pick" role="radiogroup" aria-label={`Qué como: ${F.SLOTS[slot][0]}`}>
                {F.optionsFor(plan, slot).map((o) => (
                  <button type="button" role="radio" aria-checked={!!r && r.id === o.id} key={o.id} onClick={() => onChange((p) => F.pick(p, today, slot, o.id))}>
                    {F.photoOf(o.id) ? <img src={F.photoOf(o.id)} alt="" loading="lazy" /> : <i aria-hidden="true">{F.SLOTS[slot][1]}</i>}
                    <span>{o.name}</span>
                  </button>
                ))}
              </div>
              {r && <small className="mo-mu">{r.min ? `${r.min} min · ` : ''}{r.tags.join(' + ')}{r.needs.length ? ` · ${r.needs.join(', ')}` : ''}</small>}
            </div>
          );
        })}
      </section>

      <section className="mo-w">
        <h2 className="mo-h">Esta semana · {eaten} de {past.length}</h2>
        <div className="fd-week">
          {week.map(({ day, meals }, k) => (
            <div key={day}><small>{'LMXJVSD'[k]}</small>
              {meals.map((m) => <span key={m.slot} className={m.ate ? 'ate' : m.skipped ? 'skipped' : ''} title={F.SLOTS[m.slot][0]} aria-label={`${F.SLOTS[m.slot][0]} ${dayLabel(day)}: ${m.ate ? 'comí' : m.skipped ? 'no comí' : 'sin marcar'}`}>{F.SLOTS[m.slot][1]}</span>)}
            </div>
          ))}
        </div>
        <p className="mo-mu fd-small">En color lo que comiste; con ✕ lo que no; apagado lo que falta marcar.</p>
      </section>

      <section className="mo-w">
        <h2 className="mo-h">Meal prep · domingo {fromIso(nextSunday).getDate()}</h2>
        <p className="mo-mu fd-small">Elige uno o dos almuerzos y sus ingredientes pasan a la lista del súper.</p>
        <div className="fd-chips">{lunches.map((r) => <button type="button" key={r.id} className="mo-btn" aria-pressed={prep.includes(r.id)} onClick={() => { setMsg(''); setPrep((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id])); }}>{prep.includes(r.id) ? '✓ ' : ''}{r.name}</button>)}</div>
        <button type="button" className="mo-btn go" disabled={!prep.length} onClick={addPrep}>Pasar a Súper</button>
        {msg && <p className="mo-mu fd-small" role="status">{msg}</p>}
      </section>

      <section className="mo-w">
        <h2 className="mo-h">🍪 Galletas</h2>
        <p className="fd-cookies"><b>{F.cookieCount(plan, monday, today)}</b> esta semana · <b>{F.cookieCount(plan, `${month}-01`, today)}</b> este mes</p>
        <div className="fd-chips">
          <button type="button" className="mo-btn" onClick={() => onChange((p) => F.addCookie(p, today))}><Plus size={14} /> Compré galletas</button>
          {F.foodOf(plan).cookies.length > 0 && <button type="button" className="mo-btn" onClick={() => onChange(F.undoCookie)}>Quitar la última</button>}
        </div>
      </section>

      <details className="mo-w">
        <summary>Créditos de las fotos</summary>
        <ul className="fd-credits">{credits.map((c) => <li key={c.id}><a href={c.page} target="_blank" rel="noopener noreferrer">{(F.BASE_RECIPES.find((x) => x.id === c.id) || {}).name}</a> · {c.author} · {c.lic}</li>)}<li>Las demás, generadas con Canva.</li></ul>
      </details>

      <details className="mo-w">
        <summary>Añadir una receta mía</summary>
        <form className="fd-new" onSubmit={(e) => { e.preventDefault(); if (!form.name.trim()) return; onChange((p) => F.addRecipe(p, form)); setForm({ ...form, name: '', needs: '' }); }}>
          <input className="mo-in" placeholder="Nombre" aria-label="Nombre de la receta" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="mo-in" aria-label="Comida" value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>{Object.entries(F.SLOTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
          <input className="mo-in" placeholder="Ingredientes, separados por coma" aria-label="Ingredientes" value={form.needs} onChange={(e) => setForm({ ...form, needs: e.target.value })} />
          <button type="submit" className="mo-btn go" disabled={!form.name.trim()}>Guardar</button>
        </form>
      </details>
    </div></div>
  );
}
