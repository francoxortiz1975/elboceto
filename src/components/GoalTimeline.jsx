import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AREA_COLORS, dayLabel, isoOf } from '../lib/areaPlan';
import { addGoal, editGoal, deleteGoal } from '../lib/goals';
import { timeRange, timelineRows, barOf, dragSpan, setSpan, placeGoal } from '../lib/timeline';

const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
const HOLD_MS = 320; // with a finger a bar is picked up by holding it, so swiping over it still scrolls

// The objectives as bars over the months, with today marked. Drag a bar to move it, its ends to stretch it, tap it to edit.
export function GoalTimeline({ plan, now, onChange }) {
  const today = isoOf(now);
  const range = timeRange(plan, today);
  const { placed, unplaced } = timelineRows(plan);
  const [drag, setDrag] = useState(null); // { id, mode, x, width, span, delta, moved }
  const [form, setForm] = useState(null); // { id?, area, text, start, date, done }
  const live = useRef(null);
  const set = (d) => { live.current = d; setDrag(d); };
  const holding = useRef(null); // a finger resting on a bar, not yet picked up
  const box = useRef(null);
  const formBox = useRef(null);
  const drop = () => { if (holding.current) clearTimeout(holding.current.timer); holding.current = null; };
  useEffect(() => {
    const el = box.current;
    const stop = (e) => { if (live.current) e.preventDefault(); }; // while a bar is held the page does not scroll
    el.addEventListener('touchmove', stop, { passive: false });
    return () => { el.removeEventListener('touchmove', stop); drop(); };
  }, []);
  const formKey = form ? form.id || 'new' : '';
  useEffect(() => { if (formKey && formBox.current) formBox.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [formKey]);
  const openForm = (goal, span) => setForm({ id: goal.id, area: goal.area, text: goal.text, start: (span && span.start) || goal.start || '', date: (span && span.end) || goal.date || '', done: !!goal.done });

  const grab = (track, pointerId) => { try { track.setPointerCapture(pointerId); } catch { /* the pointer is already gone */ } };
  const down = (e, goal, span, mode) => {
    if (e.button > 0) return;
    e.stopPropagation();
    const track = e.currentTarget.closest('.mo-track');
    const start = { id: goal.id, goal, mode, x: e.clientX, y: e.clientY, width: track.getBoundingClientRect().width, span, delta: 0, moved: false };
    if (e.pointerType === 'touch') {
      drop();
      const pointerId = e.pointerId;
      holding.current = { ...start, timer: setTimeout(() => { holding.current = null; grab(track, pointerId); set({ ...start, held: true }); }, HOLD_MS) };
      return;
    }
    e.preventDefault();
    grab(track, e.pointerId);
    set(start);
  };
  const move = (e) => {
    const h = holding.current;
    if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 9) drop(); // it was a swipe
    const d = live.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const delta = Math.round((dx / d.width) * range.days);
    if (delta !== d.delta || (!d.moved && Math.abs(dx) > 4)) set({ ...d, delta, moved: d.moved || Math.abs(dx) > 4 });
  };
  const up = () => {
    const h = holding.current;
    if (h) { drop(); openForm(h.goal, h.span); return; } // a tap
    const d = live.current;
    if (!d) return;
    set(null);
    if (d.moved && d.delta) onChange((p) => setSpan(p, d.id, dragSpan(d.span, d.mode, d.delta)));
    else if (!d.moved && !d.held) openForm(d.goal, d.span);
  };
  const cancel = () => { drop(); set(null); };

  const save = (e) => {
    e.preventDefault();
    if (!form.text.trim()) return;
    const f = form;
    onChange((p) => (f.id ? editGoal(p, f.id, { text: f.text, area: f.area, start: f.start, date: f.date, done: f.done }) : addGoal(p, f.area, f.text, f.date, new Date().toISOString(), f.start)));
    setForm(null);
  };
  const field = (k) => (e) => setForm({ ...form, [k]: k === 'done' ? e.target.checked : e.target.value });

  return (
    <section className="mo-w mo-tl" ref={box}>
      <div className="mo-weekhead">
        <h2 className="mo-h">Objetivos en el tiempo</h2>
        <button type="button" className="mo-btn" onClick={() => setForm({ area: plan.areas[0] ? plan.areas[0].id : '', text: '', start: today, date: '', done: false })}><Plus size={14} /> Objetivo</button>
      </div>

      <span className="mo-tlhint mo-mu">Mantén pulsada una barra para moverla; tócala para editarla.</span>
      <div className="mo-tlscroll"><div className="mo-tlinner" style={{ '--months': range.months.length }}>
      <div className="mo-tlrow head">
        <span />
        <div className="mo-months">{range.months.map((m) => <span key={m.key} style={{ left: `${m.left}%`, width: `${m.width}%` }}>{m.label}</span>)}<em style={{ left: `${range.today}%` }}>hoy</em></div>
      </div>
      {placed.length === 0 && <div className="mo-mu">Todavía no hay ningún objetivo con fechas. Coloca los de abajo.</div>}
      {placed.map(({ area, goal, span }) => {
        const shown = drag && drag.id === goal.id ? dragSpan(span, drag.mode, drag.delta) : span;
        const bar = barOf(shown, range);
        const late = !goal.done && shown.end < today;
        const dates = `${dayLabel(shown.start)} – ${dayLabel(shown.end)}`;
        return (
          <div className="mo-tlrow" key={goal.id} style={{ '--c': colorOf(area) }}>
            <button type="button" className={`mo-tlname${goal.done ? ' done' : ''}`} onClick={() => openForm(goal, span)} title={`${goal.text} · ${area.name} · ${dates}`}><b>{goal.text}</b><small>{area.name}{late ? ' · fuera de plazo' : ''}</small></button>
            <div className="mo-track" onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
              {range.months.map((m) => <i key={m.key} className="mo-grid" style={{ left: `${m.left}%` }} />)}
              <i className="mo-today-line" style={{ left: `${range.today}%` }} />
              <div className={`mo-bar-goal${drag && drag.id === goal.id && drag.held ? ' held' : ''}${goal.done ? ' done' : ''}${late ? ' late' : ''}${bar.before ? ' before' : ''}`} style={{ left: `${bar.left}%`, width: `${bar.width}%` }} onPointerDown={(e) => down(e, goal, span, 'move')} title={`${dates}. Arrastra para mover`}>
                <span className="mo-handle l" onPointerDown={(e) => down(e, goal, span, 'start')} />
                <span className="mo-handle r" onPointerDown={(e) => down(e, goal, span, 'end')} />
              </div>
              {drag && drag.id === goal.id && drag.moved && <span className="mo-dragtip" style={{ left: `${Math.min(70, bar.left)}%` }}>{dates}</span>}
            </div>
          </div>
        );
      })}

      </div></div>

      {unplaced.length > 0 && (
        <div className="mo-unplaced">
          <span className="mo-mu mo-mono">sin fechas · toca para colocarlos desde hoy</span>
          <div>{unplaced.map(({ area, goal }) => <button type="button" key={goal.id} className="mo-chip" style={{ '--c': colorOf(area) }} title={area.name} onClick={() => { onChange((p) => placeGoal(p, goal.id, today)); }}><Plus size={12} /> {goal.text}</button>)}</div>
        </div>
      )}

      {form && (
        <form className="mo-drawer mo-tlform" ref={formBox} onSubmit={save} onKeyDown={(e) => { if (e.key === 'Escape') setForm(null); }}>
          <label className="wide">Objetivo<input className="mo-in" autoFocus={!form.id} value={form.text} onChange={field('text')} maxLength={200} /></label>
          <label>Área<select className="mo-in" value={form.area} onChange={field('area')}>{plan.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label>Empieza<input className="mo-in" type="date" value={form.start} onChange={field('start')} /></label>
          <label>Termina<input className="mo-in" type="date" value={form.date} onChange={field('date')} /></label>
          {form.id && <label className="check"><input type="checkbox" checked={form.done} onChange={field('done')} /> Cumplido</label>}
          <div className="mo-acts">
            {form.id && <a className="mo-a" style={{ marginRight: 'auto' }} href={`/objetivos/${form.id}`}>Abrir el objetivo →</a>}
            {form.id && <button type="button" className="mo-btn" onClick={() => { onChange((p) => deleteGoal(p, form.id)); setForm(null); }}><Trash2 size={14} /> Borrar</button>}
            <button type="button" className="mo-btn" onClick={() => setForm(null)}>Cancelar</button>
            <button type="submit" className="mo-btn go" disabled={!form.text.trim()}>Guardar</button>
          </div>
        </form>
      )}
    </section>
  );
}
