import React, { useRef, useState } from 'react';
import { fmtMin } from '../lib/areaPlan';
import { codeOf } from '../lib/devCodes';
import { ticketStatus, scheduledISO } from '../lib/devStacks';
import { PROJECT_STATES, stateLabel, projectsOf, stacksOf, piecesOf, liveState, moveProject, editProject, setProjectStatus, addProject, DEFAULT_EST } from '../lib/projects';
import { planProjects, applyPlan, describePlan, needsConfirm } from '../lib/projectPlan';
import './ProjectsView.css';

const HIDE_KEY = 'el_boceto_pj_hidedone_v1';
const dayText = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const nextBlock = (plan, p) => stacksOf(plan, p).flatMap(piecesOf).filter((i) => !i.done && typeof i.at === 'number' && /^\d{4}-/.test(i.day || '')).sort((a, b) => `${a.day}${String(a.at).padStart(5, '0')}`.localeCompare(`${b.day}${String(b.at).padStart(5, '0')}`))[0];

// The development of an area as a list of projects in priority order. The order is the order of development: dragging a card (or the arrows)
// asks the agenda to place everything again, showing what changes before touching dates that were already set.
export function ProjectsView({ plan, onChange, areaId, say, selected, onSelect, onOpenTicket }) {
  const list = projectsOf(plan, areaId);
  const on = !!(plan.projectsCfg && plan.projectsCfg.on);
  const [drag, setDrag] = useState(null); // { id, from, to }
  const [pending, setPending] = useState(null); // { text, apply }
  const [name, setName] = useState('');
  // done projects can be folded away (kept by default: the list is for what is still to do); the numbers stay the real positions
  const [hideDone, setHideDone] = useState(() => { try { return localStorage.getItem(HIDE_KEY) !== '0'; } catch { return true; } });
  const toggleHide = () => setHideDone((v) => { const n = !v; try { localStorage.setItem(HIDE_KEY, n ? '1' : '0'); } catch { /* storage unavailable */ } return n; });
  const doneCount = list.filter((p) => liveState(plan, p) === 'done').length;
  const box = useRef(null);
  const now = () => new Date();

  const reflowWith = (fn) => (p) => { const next = fn(p); return applyPlan(next, areaId, planProjects(next, areaId, now())); };
  const propose = (id, position, label) => {
    const next = moveProject(plan, id, position);
    const r = planProjects(next, areaId, now());
    const apply = () => { onChange(reflowWith((p) => moveProject(p, id, position))); setPending(null); say && say('Orden cambiado y agenda recalculada'); };
    if (!needsConfirm(r)) { apply(); return; }
    setPending({ title: label || 'Cambiar el orden', lines: describePlan(r), warnings: r.warnings, apply });
  };
  const rescheduleAll = () => {
    const r = planProjects(plan, areaId, now());
    if (!r.moves.length && !r.creates.length) { say && say('La agenda ya está al día'); return; }
    setPending({ title: 'Recalcular la agenda', lines: describePlan(r), warnings: r.warnings, apply: () => { onChange(reflowWith((p) => p)); setPending(null); say && say('Agenda recalculada'); } });
  };

  const down = (e, id) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const from = list.findIndex((p) => p.id === id); setDrag({ id, from, to: from }); };
  const move = (e) => {
    if (!drag || !box.current) return;
    const rows = [...box.current.querySelectorAll('[data-pj]')];
    let k = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    if (k < 0) k = rows.length - 1;
    const to = list.findIndex((x) => x.id === rows[k].getAttribute('data-pj'));
    if (to !== drag.to) setDrag({ ...drag, to });
  };
  const up = () => { const d = drag; setDrag(null); if (d && d.to !== d.from) propose(d.id, d.to + 1, `Mover "${list[d.from].name}" a la posición ${d.to + 1}`); };

  return (
    <section className="tk-glass pj" aria-label="Proyectos">
      <div className={`pj-banner${on ? ' on' : ''}`}>
        <div>
          <b>{on ? 'Lista activa' : 'Vista previa'}</b>
          <span>{on ? 'El orden manda: las fechas se reajustan solas y un proyecto no empieza hasta que el anterior esté validado.' : 'Todavía no manda sobre las fechas ni frena nada. Reordena y revisa el plan; actívala cuando te cuadre.'}</span>
        </div>
        <button type="button" className="tk-btn" onClick={() => { if (!window.confirm(on ? '¿Pasar la lista de proyectos a vista previa?\n\nEl orden deja de mandar: las fechas no se reajustan solas y un proyecto se abre aunque el anterior no esté validado. Nada se borra.' : '¿Activar la lista de proyectos?\n\nEl orden pasa a mandar: las fechas se reajustan solas y un proyecto no se abre hasta que el anterior esté validado. Nada se borra.')) return; onChange((p) => ({ ...p, projectsCfg: { ...(p.projectsCfg || {}), on: !on } })); }}>{on ? 'Pasar a vista previa' : 'Activar'}</button>
      </div>
      <div className="pj-bar">
        <span>{hideDone && doneCount ? `${list.length - doneCount} de ${list.length}` : list.length} proyectos · el de arriba va primero</span>
        <span className="pj-barbtns">
          {doneCount > 0 && <button type="button" className="tk-link" aria-pressed={hideDone} onClick={toggleHide}>{hideDone ? `Mostrar hechos (${doneCount})` : 'Ocultar hechos'}</button>}
          <button type="button" className="tk-link" onClick={rescheduleAll}>Recalcular la agenda</button>
        </span>
      </div>
      <ol className="pj-list" ref={box} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
        {list.map((p, i) => {
          const st = liveState(plan, p); const nb = nextBlock(plan, p);
          const steps = stacksOf(plan, p);
          const codes = steps.map((s) => codeOf(s.main)).filter(Boolean);
          const dragging = drag && drag.id === p.id;
          if (hideDone && st === 'done' && !dragging) return null;
          return (
            <li key={p.id} data-pj={p.id} aria-selected={selected === p.id} onClick={(e) => { if (!e.target.closest('input,select,button,label,textarea') && onSelect) onSelect(selected === p.id ? null : p.id); }} className={`pj-card s-${st}${selected === p.id ? ' sel' : ''}${dragging ? ' drag' : ''}${drag && !dragging && drag.to === i ? (drag.to > drag.from ? ' after' : ' before') : ''}`}>
              <span className="pj-n">{i + 1}</span>
              <button type="button" className="pj-grip" aria-label={`Arrastrar ${p.name}`} title="Arrastra para cambiar la prioridad" onPointerDown={(e) => down(e, p.id)}>⋮⋮</button>
              <div className="pj-body">
                <input className="pj-name" value={p.name} aria-label="Nombre" onChange={(e) => onChange((pl) => editProject(pl, p.id, { name: e.target.value }))} />
                <input className="pj-sum" value={p.summary || ''} placeholder="Qué incluye" aria-label="Qué incluye" onChange={(e) => onChange((pl) => editProject(pl, p.id, { summary: e.target.value }))} />
                <div className="pj-meta">
                  <select value={st} aria-label="Estado" onChange={(e) => onChange((pl) => setProjectStatus(pl, p.id, e.target.value, e.target.value === 'blocked' ? (p.blocked || '') : ''))}>
                    {PROJECT_STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <label className="pj-est">Duración <input type="number" min="15" max="960" step="15" value={p.est || DEFAULT_EST} aria-label="Duración en minutos" onChange={(e) => onChange((pl) => editProject(pl, p.id, { est: Math.max(15, Number(e.target.value) || DEFAULT_EST) }))} /> min</label>
                  <label className="pj-auto" title="Su Desarrollo se abre solo de noche con IRIS"><input type="checkbox" checked={!!p.auto} onChange={(e) => onChange((pl) => editProject(pl, p.id, { auto: e.target.checked }))} /> Automático</label>
                  {codes.length > 0 && <span className="pj-codes">{codes.join(' · ')}</span>}
                  {nb ? <span className="pj-next">próximo: {dayText(nb.day)} {fmtMin(nb.at)}</span> : <span className="pj-next mu">sin fecha</span>}
                </div>
                {steps.length > 1 && (
                  <div className="pj-steps" aria-label="Pasos del proyecto">
                    {steps.map((s, k) => {
                      const ts = ticketStatus(plan, s); const d = scheduledISO(s.main);
                      return <button type="button" key={s.id} className={`tk-pill p-${ts.tone} pj-step`} title={s.main.text} onClick={() => onOpenTicket && onOpenTicket(s)}>{k + 1}/{steps.length} · {ts.label}{d && /^\d{4}-/.test(d) ? ` · ${dayText(d.slice(0, 10))}` : ''}</button>;
                    })}
                  </div>
                )}
                {st === 'blocked' && <input className="pj-why" value={p.blocked || ''} placeholder="Motivo del bloqueo" aria-label="Motivo del bloqueo" onChange={(e) => onChange((pl) => editProject(pl, p.id, { blocked: e.target.value }))} />}
              </div>
              <div className="pj-arrows">
                <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => propose(p.id, i, `Subir "${p.name}" a la posición ${i}`)}>↑</button>
                <button type="button" aria-label="Bajar" disabled={i === list.length - 1} onClick={() => propose(p.id, i + 2, `Bajar "${p.name}" a la posición ${i + 2}`)}>↓</button>
              </div>
              <span className="pj-state">{stateLabel(st)}</span>
            </li>
          );
        })}
      </ol>
      <form className="pj-add" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; onChange((p) => addProject(p, { area: areaId, name }).plan); setName(''); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Añadir un proyecto al final" aria-label="Nuevo proyecto" />
        <button type="submit" className="tk-btn dark">Añadir</button>
      </form>
      {pending && (
        <div className="pj-back" onClick={() => setPending(null)}>
          <div className="pj-modal" role="dialog" aria-modal="true" aria-label={pending.title} onClick={(e) => e.stopPropagation()}>
            <h3>{pending.title}</h3>
            <p className="pj-mu">Esto cambia fechas que ya estaban agendadas. No se borra nada.</p>
            <ul>{pending.lines.slice(0, 40).map((l, i) => <li key={i}>{l}</li>)}</ul>
            {pending.lines.length > 40 && <p className="pj-mu">… y {pending.lines.length - 40} más.</p>}
            {pending.warnings.length > 0 && <ul className="pj-warn">{pending.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
            <div className="pj-act"><button type="button" className="tk-btn" onClick={() => setPending(null)}>Cancelar</button><button type="button" className="tk-btn dark" onClick={pending.apply}>Confirmar y reagendar</button></div>
          </div>
        </div>
      )}
    </section>
  );
}
