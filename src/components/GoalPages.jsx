import React, { useState } from 'react';
import { ArrowLeft, Check, Plus, Trash2, CalendarPlus } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './GoalPages.css';
import { AREA_COLORS, isoOf, addDays, dayLabel, fmtMin, uid } from '../lib/areaPlan';
import { allGoals, addGoal, editGoal } from '../lib/goals';
import * as G from '../lib/goalSystems';

const num = (n) => (Number.isFinite(n) ? n.toLocaleString('es-ES', { maximumFractionDigits: 2 }) : '—');
const colorOf = (a) => AREA_COLORS[(a ? a.c : 6) % AREA_COLORS.length];
const pct = (x) => `${Math.round(x * 100)}%`;

const Num = ({ label, value, onChange, wide }) => (
  <label className={`gp-num${wide ? ' wide' : ''}`}>{label && <span>{label}</span>}<input inputMode="decimal" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="0" /></label>
);

function Page({ title, back, children, aside }) {
  return (
    <div className="nx-root mo-root nx-themed"><div className="mo-hud mo-iris gp">
      <header className="mo-top">
        <a className="gp-back" href={back}><ArrowLeft size={15} /> {back === '/objetivos' ? 'Objetivos' : 'Inicio'}</a>
        <h1>{title}</h1>
        <span>{aside}</span>
      </header>
      {children}
    </div></div>
  );
}

// Every objective, by area, with this week's consistency and how far its result is.
export function GoalsIndex({ plan, onChange }) {
  const today = isoOf(new Date());
  const [text, setText] = useState('');
  const [area, setArea] = useState(plan.areas[0] ? plan.areas[0].id : '');
  const all = G.consistency(plan, today);
  const add = (e) => { e.preventDefault(); if (!text.trim()) return; onChange((p) => addGoal(p, area, text)); setText(''); };
  return (
    <Page title="Objetivos" back="/inicio" aside={<span className="mo-mu">constancia {all.tracked ? `${all.pct}%` : '—'}</span>}>
      {all.tracked === 0 && <p className="mo-w mo-mu">Entra a un objetivo y ponle sus acciones de la semana: con eso empieza a medirse tu constancia, que es lo que muestra el centro del mapa.</p>}
      {plan.areas.map((a) => {
        const list = allGoals(plan).filter((g) => g.area === a.id).sort((x, y) => Number(!!x.done) - Number(!!y.done));
        if (!list.length) return null;
        return (
          <section key={a.id} className="mo-w" style={{ '--c': colorOf(a) }}>
            <h2 className="mo-h gp-area" style={{ '--c': colorOf(a), color: 'var(--c)' }}>{a.name}</h2>
            {list.map((g) => {
              const c = G.goalConsistency(plan, g, today);
              const r = G.resultShare(plan, g, today);
              const s = G.sysOf(g);
              return (
                <a key={g.id} className={`gp-item${g.done ? ' done' : ''}`} href={`/objetivos/${g.id}`}>
                  <span><b>{g.text}</b><small>{s ? G.TYPES[s.type][0] : 'sin sistema todavía'}{g.date ? ` · para ${dayLabel(g.date)}` : ''}</small></span>
                  <span className="gp-two">
                    <span title="Constancia de esta semana"><small>constancia</small><i><u style={{ width: c ? pct(c.share) : 0 }} /></i><em>{c ? pct(c.share) : '—'}</em></span>
                    <span title="Resultado"><small>resultado</small><i><u className="res" style={{ width: r === null ? 0 : pct(r) }} /></i><em>{r === null ? '—' : pct(r)}</em></span>
                  </span>
                </a>
              );
            })}
          </section>
        );
      })}
      <form className="mo-w gp-new" onSubmit={add}>
        <input className="mo-in" value={text} onChange={(e) => setText(e.target.value)} placeholder="Nuevo objetivo…" aria-label="Nuevo objetivo" maxLength={200} />
        <select className="mo-in" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área">{plan.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <button type="submit" className="mo-btn go" disabled={!text.trim()}><Plus size={14} /> Añadir</button>
      </form>
    </Page>
  );
}

function Formula({ sys, set }) {
  const r = G.formulaResult(sys);
  const lever = (id, patch) => set((s) => ({ ...s, levers: s.levers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const group = (id, patch) => set((s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  const [name, setName] = useState('');
  const solve = (l) => { const others = r.levers.filter((x) => x.id !== l.id).reduce((a, x) => a + x.amount, 0); if (l.rate > 0) lever(l.id, { qty: Math.max(0, Math.ceil((r.target - others) / l.rate)) }); };
  return (
    <>
      <section className="mo-w">
        <h2 className="mo-h">La cuenta · al mes</h2>
        <div className="gp-line"><Num label={`Meta (${sys.unit || 'USD'})`} value={sys.target} onChange={(v) => set((s) => ({ ...s, target: v }))} /><span className="gp-big" style={{ color: r.target && r.planned >= r.target ? 'var(--mo-gr)' : 'var(--mo-or)' }}>= {num(r.planned)} {sys.unit}<small>{r.target ? (r.planned >= r.target ? 'la cuenta alcanza' : `faltan ${num(r.target - r.planned)} en la cuenta`) : 'pon la meta'}</small></span></div>
        <div className="mo-scroll"><table className="mo-table gp-table">
          <thead><tr><th>Qué vendes</th><th>Ganas por una</th><th>Cuántas al mes</th><th>Por semana</th><th>Suma</th><th /></tr></thead>
          <tbody>{r.levers.map((l) => (
            <tr key={l.id}>
              <td className="wide"><input className="mo-in" value={l.name} onChange={(e) => lever(l.id, { name: e.target.value })} aria-label="Nombre" /></td>
              <td data-l="Ganas por una"><Num value={sys.levers.find((x) => x.id === l.id).rate} onChange={(v) => lever(l.id, { rate: v })} /></td>
              <td data-l="Cuántas al mes"><Num value={sys.levers.find((x) => x.id === l.id).qty} onChange={(v) => lever(l.id, { qty: v })} />
                <input type="range" min="0" max={Math.max(50, Math.ceil(((r.target || 100) / (l.rate || 1)) * 1.2))} value={l.qty} onChange={(e) => lever(l.id, { qty: Number(e.target.value) })} aria-label={`Cantidad de ${l.name}`} />
                <button type="button" className="gp-link" onClick={() => solve(l)}>ajustar para llegar</button></td>
              <td className="mo-mono" data-l="Por semana">{l.perWeek}</td>
              <td className="mo-mono" data-l="Suma">{num(l.amount)}</td>
              <td><button type="button" className="gp-x" aria-label={`Quitar ${l.name}`} onClick={() => set((s) => ({ ...s, levers: s.levers.filter((x) => x.id !== l.id) }))}><Trash2 size={14} /></button></td>
            </tr>
          ))}</tbody>
        </table></div>
        <button type="button" className="mo-btn" onClick={() => set((s) => ({ ...s, levers: [...s.levers, { id: uid(), name: 'Otro', rate: 1, qty: 0, current: 0 }] }))}><Plus size={14} /> Otra fuente</button>
      </section>
      <section className="mo-w">
        <h2 className="mo-h">Dónde estás, por empresa</h2>
        <p className="mo-mu">Escribe cuántas hizo cada una el último mes. {r.growth ? `Para llegar hace falta multiplicar por ${num(Math.round(r.growth * 10) / 10)} lo de hoy.` : 'Con la meta y al menos un número, te digo cuánto debe crecer cada una.'}</p>
        {r.groups.length > 0 && (
          <div className="mo-scroll"><table className="mo-table gp-table">
            <thead><tr><th>Empresa</th>{r.levers.map((l) => <th key={l.id}>{l.name} (hoy → necesaria)</th>)}<th>Hoy {sys.unit}</th><th /></tr></thead>
            <tbody>{r.groups.map((g) => (
              <tr key={g.id}>
                <td className="wide"><input className="mo-in" value={g.name} onChange={(e) => group(g.id, { name: e.target.value })} aria-label="Empresa" /></td>
                {g.rows.map((c) => <td key={c.lever.id} data-l={`${c.lever.name}: hoy → necesaria`}><span className="gp-arrow"><Num value={(g.values || {})[c.lever.id]} onChange={(v) => group(g.id, { values: { ...(g.values || {}), [c.lever.id]: v } })} /><span className="mo-mono">→ {c.needed === null ? '—' : c.needed}</span></span></td>)}
                <td className="mo-mono" data-l={`Hoy ${sys.unit}`}>{num(g.now)}</td>
                <td><button type="button" className="gp-x" aria-label={`Quitar ${g.name}`} onClick={() => set((s) => ({ ...s, groups: s.groups.filter((x) => x.id !== g.id) }))}><Trash2 size={14} /></button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <form className="gp-new" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; set((s) => ({ ...s, groups: [...(s.groups || []), { id: uid(), name: name.trim(), values: {} }] })); setName(''); }}>
          <input className="mo-in" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la empresa…" aria-label="Nueva empresa" />
          <button type="submit" className="mo-btn" disabled={!name.trim()}><Plus size={14} /> Añadir empresa</button>
        </form>
        <p className="gp-now">Hoy: <b>{num(r.now)} {sys.unit}</b> de {num(r.target)} · faltan {num(r.gap)}</p>
      </section>
    </>
  );
}

function Funnel({ goal, sys, set }) {
  const r = G.funnelResult(sys, goal.date, isoOf(new Date()));
  const y = (id, patch) => set((s) => ({ ...s, yields: s.yields.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <section className="mo-w">
      <h2 className="mo-h">El embudo</h2>
      <div className="gp-line"><Num label={`Meta (${sys.unit})`} value={sys.target} onChange={(v) => set((s) => ({ ...s, target: v }))} /><Num label="Llevas" value={sys.current} onChange={(v) => set((s) => ({ ...s, current: v }))} /></div>
      <div className="gp-funnel">
        <div className="step"><span>1 {sys.what}</span></div>
        {sys.yields.map((x) => (
          <div className="step" key={x.id}><span>× <input className="mo-in" value={x.name} onChange={(e) => y(x.id, { name: e.target.value })} aria-label="Paso" /></span><Num value={x.value} onChange={(v) => y(x.id, { value: v })} /></div>
        ))}
        <div className="step total"><span>= {sys.unit} por cada {sys.what}</span><b>{num(r.per)}</b></div>
      </div>
      <p className="gp-now">{r.needed === null ? 'Pon cuánto rinde cada paso (aunque sea una suposición) y te digo cuántos hacen falta.' : <>Faltan {num(r.missing)} {sys.unit}: hacen falta <b>{num(r.needed)} {sys.what}s</b>{r.perWeek ? <> · <b>{num(r.perWeek)} por semana</b> durante {num(r.weeks)} semanas</> : ' (pon una fecha para saber cuántos por semana)'}.</>}</p>
      <p className="mo-mu">Los porcentajes empiezan siendo una suposición. Cámbialos por lo real en cuanto publiques algunos.</p>
    </section>
  );
}

function Savings({ plan, goal, sys, set }) {
  const r = G.savingsResult(plan, sys, goal.date, isoOf(new Date()));
  return (
    <section className="mo-w">
      <h2 className="mo-h">El ahorro</h2>
      <div className="gp-line"><Num label="Meta (€)" value={sys.target || r.target || ''} onChange={(v) => set((s) => ({ ...s, target: v }))} /><span className="gp-big">{num(r.total)} €<small>anotados · faltan {num(r.missing)} €</small></span></div>
      <div className="gp-meter"><u style={{ width: r.target ? pct(Math.max(0, Math.min(1, r.total / r.target))) : 0 }} /></div>
      <p className="gp-now">{r.perMonth !== null ? <>Para llegar a tiempo: <b>{num(r.perMonth)} € al mes</b> durante {num(r.months)} meses.</> : 'Ponle fecha al objetivo para saber cuánto al mes.'}</p>
      <a className="mo-a" href="/finanzas">Anotar un ahorro en Finanzas →</a>
    </section>
  );
}

function Steps({ sys, set }) {
  const [text, setText] = useState('');
  const step = (id, patch) => set((s) => ({ ...s, steps: s.steps.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <section className="mo-w">
      <h2 className="mo-h">Los pasos · {sys.steps.filter((x) => x.done).length} de {sys.steps.length}</h2>
      {sys.steps.length === 0 && <p className="mo-mu">Escribe qué tiene que pasar para darlo por logrado. No hace falta que sea en orden.</p>}
      <ul className="mo-list gp-steps">{sys.steps.map((x) => (
        <li key={x.id} className={x.done ? 'done' : ''}>
          <button type="button" role="checkbox" aria-checked={!!x.done} className="mo-check" aria-label={`Hecho: ${x.text}`} onClick={() => step(x.id, { done: !x.done })}><Check size={12} /></button>
          <input className="mo-in mo-t" value={x.text} onChange={(e) => step(x.id, { text: e.target.value })} aria-label="Paso" />
          <input className="mo-in" type="date" value={x.date || ''} onChange={(e) => step(x.id, { date: e.target.value })} aria-label="Fecha del paso" />
          <button type="button" className="gp-x" aria-label={`Quitar ${x.text}`} onClick={() => set((s) => ({ ...s, steps: s.steps.filter((y2) => y2.id !== x.id) }))}><Trash2 size={14} /></button>
        </li>
      ))}</ul>
      <form className="gp-new" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; set((s) => ({ ...s, steps: [...s.steps, { id: uid(), text: text.trim() }] })); setText(''); }}>
        <input className="mo-in" value={text} onChange={(e) => setText(e.target.value)} placeholder="Nuevo paso…" aria-label="Nuevo paso" />
        <button type="submit" className="mo-btn" disabled={!text.trim()}><Plus size={14} /> Añadir</button>
      </form>
    </section>
  );
}

// What to do each week, ticked day by day: this is what the map counts.
function Actions({ plan, goal, onChange }) {
  const today = isoOf(new Date());
  const [text, setText] = useState('');
  const [perWeek, setPerWeek] = useState('3');
  const [words, setWords] = useState('');
  const [slots, setSlots] = useState(null);
  const sys = G.sysOf(goal);
  const actions = (sys && sys.actions) || [];
  const week = Array.from({ length: 7 }, (_, k) => addDays(G.mondayOf(today), k));
  const c = G.goalConsistency(plan, goal, today);
  const history = G.consistencyHistory(plan, goal, today);
  const add = (e) => { e.preventDefault(); if (!text.trim()) return; onChange((p) => G.addAction(p, goal.id, { text, perWeek, words })); setText(''); setWords(''); };
  return (
    <section className="mo-w">
      <h2 className="mo-h">Acciones de la semana · constancia {c ? pct(c.share) : '—'}</h2>
      {actions.length === 0 && <p className="mo-mu">¿Qué tienes que hacer cada semana para acercarte? Algo pequeño que sí vayas a cumplir.</p>}
      {actions.map((a) => {
        const done = G.doneDays(plan, goal, a, week[0], today);
        return (
          <div className="gp-action" key={a.id}>
            <div><b>{a.text}</b><small className="mo-mu">{done.length} de {a.perWeek} esta semana{a.words ? ` · cuenta del calendario: ${a.words}` : ''}</small></div>
            <div className="gp-days">{week.map((d) => <button type="button" key={d} disabled={d > today} aria-pressed={done.includes(d)} className={d === today ? 'today' : ''} aria-label={`${a.text}, ${dayLabel(d)}`} onClick={() => onChange((p) => G.toggleLog(p, goal.id, a.id, d))}>{dayLabel(d).slice(0, 2)}</button>)}</div>
            <button type="button" className="gp-x" aria-label={`Quitar ${a.text}`} onClick={() => onChange((p) => G.removeAction(p, goal.id, a.id))}><Trash2 size={14} /></button>
          </div>
        );
      })}
      <form className="gp-new" onSubmit={add}>
        <input className="mo-in" value={text} onChange={(e) => setText(e.target.value)} placeholder="Nueva acción, p. ej. Grabar un reel" aria-label="Nueva acción" />
        <label className="gp-per"><input className="mo-in" type="number" min="1" max="7" value={perWeek} onChange={(e) => setPerWeek(e.target.value)} aria-label="Veces por semana" /> por semana</label>
        <input className="mo-in" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Palabras del calendario (opcional), p. ej. gym" aria-label="Palabras del calendario" />
        <button type="submit" className="mo-btn go" disabled={!text.trim()}><Plus size={14} /> Añadir</button>
      </form>
      {actions.length > 0 && (
        <>
          <div className="gp-history" title="Constancia de las últimas 8 semanas">{history.map((h) => <span key={h.end}><i><u style={{ height: pct(h.share) }} /></i><small>{dayLabel(h.end).split(' ').slice(1).join(' ')}</small></span>)}</div>
          {slots === null ? (
            <button type="button" className="mo-btn" onClick={() => setSlots(G.proposeSlots(plan, goal, today))}><CalendarPlus size={14} /> Proponer huecos esta semana</button>
          ) : (
            <div className="gp-slots">
              {slots.length === 0 ? <p className="mo-mu">No falta nada por agendar, o no hay huecos libres de tarde.</p> : slots.map((s) => <p key={s.id}>{s.text} · {dayLabel(s.day)} {fmtMin(s.at)}</p>)}
              <div className="mo-acts" style={{ justifyContent: 'flex-start' }}>
                {slots.length > 0 && <button type="button" className="mo-btn go" onClick={() => { onChange((p) => G.acceptSlots(p, G.goalById(p, goal.id), slots)); setSlots(null); }}>Ponerlos en el calendario</button>}
                <button type="button" className="mo-btn" onClick={() => setSlots(null)}>Cerrar</button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function GoalPage({ plan, id, onChange }) {
  const goal = G.goalById(plan, id);
  if (!goal) return <Page title="Objetivo" back="/objetivos"><p className="mo-w mo-mu">Ese objetivo ya no existe.</p></Page>;
  const area = plan.areas.find((a) => a.id === goal.area);
  const sys = G.sysOf(goal);
  const set = (fn) => onChange((p) => G.updateSys(p, goal.id, fn));
  const View = sys && { formula: Formula, funnel: Funnel, savings: Savings, steps: Steps }[sys.type];
  return (
    <Page title={area ? area.name : 'Objetivo'} back="/objetivos" aside={<label className="gp-done"><input type="checkbox" checked={!!goal.done} onChange={(e) => onChange((p) => editGoal(p, goal.id, { done: e.target.checked }))} /> Cumplido</label>}>
      <section className="mo-w gp-head" style={{ '--c': colorOf(area) }}>
        <input className="gp-title" value={goal.text} onChange={(e) => onChange((p) => editGoal(p, goal.id, { text: e.target.value }))} aria-label="Objetivo" maxLength={200} />
        <label>Para el <input className="mo-in" type="date" value={goal.date || ''} onChange={(e) => onChange((p) => editGoal(p, goal.id, { date: e.target.value }))} /></label>
        <div className="gp-types" role="group" aria-label="Forma del objetivo">
          {Object.entries(G.TYPES).map(([k, [label, hint]]) => <button type="button" key={k} title={hint} aria-pressed={!!sys && sys.type === k} onClick={() => { if (!sys || sys.type !== k) onChange((p) => G.setType(p, goal.id, k)); }}>{label}{!sys && G.suggestType(goal.text) === k ? <small>sugerido</small> : null}</button>)}
        </div>
        {!sys && <p className="mo-mu">Elige la forma para descomponerlo. Puedes cambiarla después sin perder tus acciones.</p>}
      </section>
      {View && <View plan={plan} goal={goal} sys={sys} set={set} />}
      {sys && <Actions plan={plan} goal={goal} onChange={onChange} />}
    </Page>
  );
}
