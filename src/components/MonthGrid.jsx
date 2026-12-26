import React, { useEffect, useRef, useState } from 'react';
import { AREA_COLORS, hidesDone, toggleHideDone, pickArea, placeAreaItem, isoOf, fromIso, dayLabel, fmtMin, durLabel, durOf, isAuto, completePastClasses, uid } from '../lib/areaPlan';
import { placeFor } from '../lib/settle';
import { monthGrid } from '../lib/monthGrid';
import { deadlinesOn, schoolAreaId, DEADLINE_KIND_ES } from '../lib/school';
import { PlanTabs } from './PlanTabs';
import './AreaPlanner.css';
import './MonthGrid.css';

const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
const nameOf = (it) => (it.dev && it.dev.code ? `${it.dev.code} ${it.text}` : it.text) || 'Sin título';
const stored = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };

// Thirty days from today with the board's columns: where the tasks and the development are spread. Blocks move between
// days and areas by dragging (mouse); on a touch screen, tap one and change its date below.
export function MonthGrid({ plan: raw, onChange, tab, onTabChange, compact }) {
  const [now, setNow] = useState(() => new Date());
  const [small, setSmall] = useState(() => stored('boceto_grid30_small'));
  const [devOnly, setDevOnly] = useState(false);
  const [open, setOpen] = useState(null); // id of the block shown in the bar below
  const [drag, setDrag] = useState(null); // { id, over: 'day|area' }
  const [adding, setAdding] = useState(''); // 'day|area' of the cell being written in
  const [removed, setRemoved] = useState(null); // the last deleted block, to put it back
  const moved = useRef(false);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { try { localStorage.setItem('boceto_grid30_small', small ? '1' : '0'); } catch { /* storage unavailable */ } }, [small]);

  const plan = completePastClasses(raw, now);
  const today = isoOf(now);
  const areas = plan.areas.filter((a) => !plan.hidden.includes(a.id));
  const rows = monthGrid(plan, today, { devOnly });
  const schoolId = schoolAreaId(plan); // exams and deliveries of School show in its column, first in the day, read-only
  const item = open ? plan.items.find((i) => i.id === open) : null;
  const patch = (id, p) => onChange((prev) => ({ ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  const move = (id, day, area) => onChange((prev) => {
    const it = prev.items.find((i) => i.id === id);
    return it ? placeAreaItem(prev, id, { day, at: it.at === undefined ? 'any' : it.at, area }) : prev;
  });

  // "14:30 Call the bank" sets the hour; without one the engine chooses a free one of that day.
  const create = (day, area, value) => {
    setAdding('');
    const m = /^\s*(\d{1,2})[:h](\d{2})?\s+(.*)$/.exec(value);
    const timed = m && Number(m[1]) < 24 && Number(m[2] || 0) < 60;
    const text = (timed ? m[3] : value).trim();
    if (!text) return;
    const draft = { id: uid(), area, text, done: false };
    onChange((prev) => {
      const slot = placeFor(prev, draft, [day], timed ? Number(m[1]) * 60 + Number(m[2] || 0) : undefined);
      return { ...prev, items: [...prev.items, { ...draft, day: slot.day, at: slot.at, dur: slot.dur }] };
    });
    setDevOnly(false); // otherwise what was just written would not show
  };
  const remove = (it) => {
    if (it.lock) return;
    onChange((prev) => ({ ...prev, items: prev.items.filter((i) => i.id !== it.id) }));
    setRemoved(it);
    if (open === it.id) setOpen(null);
  };
  const restore = () => {
    onChange((prev) => (prev.items.some((i) => i.id === removed.id) ? prev : { ...prev, items: [...prev.items, removed] }));
    setRemoved(null);
  };

  const grab = (e, it) => {
    moved.current = false;
    if (e.button !== 0 || e.pointerType === 'touch' || it.lock) return;
    const from = { x: e.clientX, y: e.clientY };
    let over = null;
    const onMove = (ev) => {
      if (!moved.current && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 5) return;
      moved.current = true;
      const cell = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-cell]');
      over = cell ? cell.dataset.cell : null;
      setDrag({ id: it.id, over });
    };
    // the block moves on release, so passing over other days changes nothing
    const end = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDrag(null);
      if (ev.type === 'pointerup' && moved.current && over) { const [day, area] = over.split('|'); move(it.id, day, area); }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const weekDev = (i) => {
    let n = 0;
    for (let k = i; k < rows.length && (k === i || fromIso(rows[k].day).getDay() !== 1); k += 1) n += rows[k].dev;
    return n;
  };
  // every row gets the same definite widths, so the columns line up whatever their text is
  const rowStyle = { gridTemplateColumns: `74px repeat(${areas.length}, minmax(0, 1fr))`, minWidth: 74 + areas.length * (small ? 72 : 128) };

  return (
    <div className={`ap-root mg${compact ? ' compact' : ''}${small ? ' small' : ''}`}>
      <div className="ap-head">
        <h1 className="font-title">30 días</h1>
        <span className="ap-sub">{dayLabel(rows[0].day)} → {dayLabel(rows[rows.length - 1].day)} · {rows.reduce((s, r) => s + r.dev, 0)} de desarrollo</span>
      </div>
      <div className="ap-filters">
        {onTabChange && <PlanTabs value={tab} onChange={onTabChange} />}
        {areasChips()}
        <div className="ap-seg" role="group" aria-label="Cómo verlo">
          <button type="button" aria-pressed={!small} onClick={() => setSmall(false)}>Con texto</button>
          <button type="button" aria-pressed={small} onClick={() => setSmall(true)}>Resumen</button>
        </div>
        <div className="ap-seg" role="group" aria-label="Qué se ve">
          <button type="button" aria-pressed={devOnly} onClick={() => setDevOnly((v) => !v)}>Solo desarrollo</button>
          <button type="button" aria-pressed={hidesDone(plan)} onClick={() => onChange(toggleHideDone)}>Ocultar hechas</button>
        </div>
        <span className="mg-legend">color = área<i className="dev" />desarrollo<i />tarea</span>
      </div>

      <div className="ap-wrap">
        <div className="mg-row mg-head" style={rowStyle}>
          <div>Día</div>
          {areas.map((a) => <div key={a.id} style={{ '--c': colorOf(a) }}><i />{a.name}</div>)}
        </div>
        {rows.map((r, i) => {
          const d = fromIso(r.day);
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          return (
            <React.Fragment key={r.day}>
              {(i === 0 || d.getDay() === 1) && <div className="mg-week" style={{ minWidth: rowStyle.minWidth }}><span>{i === 0 ? 'Esta semana' : `Semana del ${dayLabel(r.day)}`} · {weekDev(i)} de desarrollo</span></div>}
              <div className={`mg-row${weekend ? ' weekend' : ''}${i === 0 ? ' today' : ''}`} style={rowStyle}>
                <div className="mg-day">{i === 0 ? 'Hoy' : dayLabel(r.day)}</div>
                {areas.map((a) => {
                  const key = `${r.day}|${a.id}`;
                  return (
                    <div
                      key={a.id} data-cell={key} className={drag && drag.over === key ? 'over' : ''} style={{ '--c': colorOf(a) }}
                      onClick={(e) => { if (e.target === e.currentTarget && !moved.current) setAdding(key); moved.current = false; }}
                    >
                      {a.id === schoolId && deadlinesOn(plan, r.day).map(({ course, deadline }) => (
                        <div key={`dl:${deadline.id}`} className={`mg-dl${deadline.kind === 'exam' ? ' exam' : ''}`} title={deadline.note || ''}>
                          {deadline.time && /^\d{1,2}:\d{2}$/.test(deadline.time) && <b>{deadline.time}</b>} {deadline.label || DEADLINE_KIND_ES[deadline.kind] || 'Fecha'} · {course.name}
                        </div>
                      ))}
                      {(r.cells[a.id] || []).map((it) => (
                        <div className="mg-wrap" key={it.id}>
                        <button
                          type="button"
                          className={`mg-item${it.dev ? ' dev' : ''}${isAuto(it) ? ' auto' : ''}${it.done ? ' done' : ''}${it.lock ? ' locked' : ''}${drag && drag.id === it.id ? ' dragging' : ''}${open === it.id ? ' open' : ''}`}
                          title={`${typeof it.at === 'number' ? `${fmtMin(it.at)} · ` : ''}${nameOf(it)}`}
                          onPointerDown={(e) => grab(e, it)}
                          onClick={() => { const dragged = moved.current; moved.current = false; if (!dragged) setOpen(open === it.id ? null : it.id); }}
                        >
                          {typeof it.at === 'number' && <b>{fmtMin(it.at)}</b>} {isAuto(it) && <em>auto</em>} {nameOf(it)}
                        </button>
                        {!it.lock && <button type="button" className="mg-x" aria-label={`Eliminar: ${nameOf(it)}`} onClick={() => remove(it)}>×</button>}
                        </div>
                      ))}
                      {adding === key ? (
                        <input
                          className="mg-new" autoFocus placeholder="14:30 Tarea" aria-label={`Nueva tarea en ${a.name}, ${dayLabel(r.day)}`} enterKeyHint="done"
                          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.currentTarget.value = ''; e.currentTarget.blur(); } }}
                          onBlur={(e) => create(r.day, a.id, e.currentTarget.value)}
                        />
                      ) : <button type="button" className="mg-add" aria-label={`Añadir en ${a.name}, ${dayLabel(r.day)}`} onClick={() => setAdding(key)}>+</button>}
                    </div>
                  );
                })}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {removed && (
        <div className="mg-bar" role="status">
          <span className="mg-what">Eliminada: {nameOf(removed)}</span>
          <button type="button" className="ap-btn" onClick={restore}>Deshacer</button>
          <button type="button" className="ap-btn" onClick={() => setRemoved(null)}>Cerrar</button>
        </div>
      )}

      {item && (
        <div className="mg-bar">
          <div className="mg-what">
            <input key={item.id} className="mg-name" defaultValue={item.text} aria-label="Nombre" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { const t = e.currentTarget.value.trim(); if (t && t !== item.text) patch(item.id, { text: t }); }} />
            <small>{(plan.areas.find((a) => a.id === item.area) || {}).name} · {durLabel(durOf(item))}{item.lock ? ' · con candado' : ''}{isAuto(item) ? ' · automática' : ''}</small>
          </div>
          <label>Área <select value={item.area} disabled={!!item.lock} onChange={(e) => move(item.id, item.day, e.target.value)}>{plan.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label>Día <input type="date" value={item.day === 'later' ? '' : item.day} disabled={!!item.lock} onChange={(e) => { if (e.target.value) move(item.id, e.target.value, item.area); }} /></label>
          <label>Hora <input type="time" step="900" value={typeof item.at === 'number' ? `${String(Math.floor(item.at / 60)).padStart(2, '0')}:${String(item.at % 60).padStart(2, '0')}` : ''} disabled={!!item.lock} onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (!Number.isNaN(m)) patch(item.id, { at: h * 60 + m, dur: durOf(item) }); }} /></label>
          <button type="button" className="ap-btn" onClick={() => patch(item.id, { done: !item.done })}>{item.done ? 'Marcar pendiente' : 'Marcar hecha'}</button>
          <button type="button" className="ap-btn mg-del" disabled={!!item.lock} onClick={() => remove(item)}>Eliminar</button>
          <button type="button" className="ap-btn" onClick={() => setOpen(null)}>Cerrar</button>
        </div>
      )}
    </div>
  );

  function areasChips() {
    return (
      <>
        {plan.areas.map((a) => (
          <button
            key={a.id} type="button" className="ap-chip" style={{ '--c': colorOf(a) }} aria-pressed={!plan.hidden.includes(a.id)}
            title="Clic: ver solo esta área · Mayús/Cmd + clic: añadir o quitar otra · Clic otra vez: todas"
            onClick={(e) => onChange((p) => pickArea(p, a.id, e.shiftKey || e.metaKey || e.ctrlKey))}
          ><i />{a.name}</button>
        ))}
        <button type="button" className="ap-chip all" aria-pressed={plan.hidden.length === 0} onClick={() => onChange((p) => ({ ...p, hidden: [] }))}>Todas</button>
      </>
    );
  }
}
