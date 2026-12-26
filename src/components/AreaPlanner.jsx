import React, { useState, useEffect, useRef } from 'react';
import { ChevronUp } from 'lucide-react';
import {
  hidesDone, toggleHideDone, AREA_COLORS, AREA_DRAG_TYPE, SLOTS, BANDS, SLOT_STEP, SNAP, DAY_FROM, DAY_TO,
  hasAreaDrag, placeAreaItem, pickArea, uid, isoOf, addDays, dayLabel, fmtMin, durLabel, durOf, rowStart, effectiveSlot, computeLanes, completePastClasses
} from '../lib/areaPlan';
import { openReel } from '../lib/contentPlan';
import { mealRows, answer as answerMeal, setMealTime, SLOTS as MEAL_SLOTS } from '../lib/food';
import { PendingShelf } from './PendingShelf';
import { getScheduler, kindDur } from '../lib/scheduler/config';
import { PlanTabs } from './PlanTabs';
import { DeadlineStrip } from './DeadlineStrip';
import './AreaPlanner.css';

const LAST_BLOCK_START = DAY_TO - SNAP;
// One grid row (30 min) is ROW_PX tall; the same value feeds the --row CSS
// variable, so block geometry can never drift from the rows it sits on.
const ROW_PX = 36;
const PX_PER_MIN = ROW_PX / SLOT_STEP;
const isTimed = (e) => typeof e.eff.at === 'number';

function autoSize(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

// plan: { hidden: [areaId], areas: [{id,name,c}], items: [...] }
// lens: 'areas' (one column per area) or 'day' (every area merged into one timeline).
// onChange receives an updater function (prev => next), so edits made in the
// same tick (blur + Enter) never overwrite each other.
export function AreaPlanner({ plan, onChange, onBack, compact, tab, onTabChange, lens }) {
  const [clock, setClock] = useState(() => new Date());
  const [focusId, setFocusId] = useState(null);
  const [overKey, setOverKey] = useState(null);
  const [movingId, setMovingId] = useState(null);
  const [toast, setToast] = useState('');
  const [dayTarget, setDayTarget] = useState(''); // area that receives new blocks in the full-day lens
  const gestureEnd = useRef(0); // time a stretch/drag last ended; swallows its trailing click
  const lastPointer = useRef('mouse'); // 'touch' | 'mouse' | 'pen': a finger never creates, drags or stretches anything
  const wrapRef = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  // Classes that already ended are ticked by themselves (each minute and on opening).
  useEffect(() => { onChange((prev) => completePastClasses(prev, clock)); }, [clock]);

  const today = isoOf(clock);
  const tomorrow = addDays(today, 1);
  const curMin = clock.getHours() * 60 + clock.getMinutes();

  // Open at the current hour.
  useEffect(() => {
    const wrap = wrapRef.current;
    const now = wrap && wrap.querySelector('.ap-rail.now');
    if (now) wrap.scrollTop = Math.max(0, now.offsetTop - 180);
  }, []);

  const mutate = (fn) => onChange(fn);
  const isHidden = (id) => plan.hidden.includes(id);
  const areaOf = (id) => plan.areas.find((a) => a.id === id) || plan.areas[0];
  const colorOf = (area) => AREA_COLORS[area.c % AREA_COLORS.length];
  const flash = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  };

  // "Más adelante" is only for items with no date. Dated items further than a week ahead are not in this view
  // (they show in Semana and Mes), so they do not pile up in the backlog.
  const entries = plan.items
    .filter((it) => !(hidesDone(plan) && it.done))
    .map((it) => ({ it, eff: effectiveSlot(it, today) }))
    .filter((e) => !(e.eff.day === 'later' && e.it.day !== 'later'));
  const visibleAreas = plan.areas.filter((a) => !isHidden(a.id));
  // The meals of today and tomorrow sit in the full-day timeline as blocks of their own (they belong to no area)
  const mealEntries = [today, tomorrow].flatMap((d) => mealRows(plan, d)).map((m) => { const it = { ...m, area: m.area || '__meal' }; return { it, eff: effectiveSlot(it, today) }; });
  const areaMode = (lens || plan.view) === 'areas';

  const cols = !areaMode
    ? [{ id: '__day', kind: 'day' }]
    : [
        ...visibleAreas.map((a) => ({ id: a.id, kind: 'area', area: a })),
        ...(visibleAreas.length < plan.areas.length ? [{ id: '__rest', kind: 'rest' }] : [])
      ];

  const colEntries = (col) => {
    if (col.kind === 'area') return entries.filter((e) => e.it.area === col.id);
    if (col.kind === 'day') return [...entries, ...mealEntries].filter((e) => !isHidden(e.it.area) || isTimed(e));
    return entries.filter((e) => isHidden(e.it.area) && isTimed(e));
  };
  const colData = cols.map((col) => {
    const list = colEntries(col);
    return { col, list, lanes: computeLanes(list) };
  });

  // What has no hour yet lives in the pending shelf above: today starts clean at the first hour.
  const detailedRows = (day) => [
    ...(day === today ? [] : [{ day, at: 'any', label: 'Cuando sea', tall: true }]),
    ...SLOTS.map((m) => ({ day, at: m, label: fmtMin(m), slot: true, half: m % 60 === 30 }))
  ];
  const dayAfter = addDays(today, 2);
  const tomorrowOpen = !plan.tomorrowCollapsed;
  const sections = [
    {
      id: 'hoy', title: 'Hoy', sub: `${dayLabel(today)} · bloques de 15 min`,
      rows: detailedRows(today)
    },
    {
      id: 'man', title: 'Mañana', sub: `${dayLabel(tomorrow)} · bloques de 15 min`,
      rows: tomorrowOpen ? detailedRows(tomorrow) : [{ day: tomorrow, at: 'any', label: 'Cuando sea', tall: true }]
    },
    {
      id: 'pas', title: 'Pasado mañana', sub: `${dayLabel(dayAfter)} · por franja`,
      rows: BANDS.map((b) => ({ day: dayAfter, at: b.id, label: b.label, note: b.note }))
    },
    {
      id: 'sem', title: 'Próximos días', sub: 'por día',
      rows: [3, 4, 5, 6].map((i) => ({ day: addDays(today, i), at: 'any', label: dayLabel(addDays(today, i)) }))
    }
  ];

  const timedToday = entries.filter((e) => isTimed(e) && e.eff.day === today);
  const plannedMin = timedToday.reduce((s, e) => s + durOf(e.it), 0);
  const aheadMin = timedToday
    .filter((e) => !e.it.done && e.eff.at + durOf(e.it) > curMin)
    .reduce((s, e) => s + durOf(e.it), 0);
  const todaySub = `${dayLabel(today)} · bloques de 15 min · ${plannedMin ? durLabel(plannedMin) : '0h'} planificadas · ${aheadMin ? durLabel(aheadMin) : '0h'} por delante`;

  // ── mutations ──────────────────────────────────────────────────────────
  const schedCfg = getScheduler(plan);
  const makeItem = (area, pos, dur) => ({
    id: uid(), area, text: '', done: false, day: pos.day, at: pos.at,
    ...(typeof pos.at === 'number' ? { dur: dur || kindDur(schedCfg, area, 'task') || 60 } : {})
  });
  // Task <-> meeting: a meeting reserves its area's meeting length (60 min by default).
  const toggleKind = (it) => {
    const kind = it.kind === 'meeting' ? 'task' : 'meeting';
    const d = kindDur(schedCfg, it.area, kind);
    patchItem(it.id, { kind: kind === 'meeting' ? 'meeting' : undefined, ...(typeof it.at === 'number' && d ? { dur: d } : {}) });
  };
  // Minute of the day under the pointer: the top half of a 30-min row is :00,
  // the bottom half is :15.
  const pointAt = (row, ev) => {
    if (!row.slot) return row.at;
    const r = ev.currentTarget.getBoundingClientRect();
    const steps = SLOT_STEP / SNAP;
    const k = Math.floor(((ev.clientY - r.top) / r.height) * steps);
    return row.at + Math.max(0, Math.min(k, steps - 1)) * SNAP;
  };
  const insertAfter = (items, afterId, item) => {
    const idx = afterId ? items.findIndex((i) => i.id === afterId) + 1 : items.length;
    return [...items.slice(0, idx), item, ...items.slice(idx)];
  };
  const addItem = (row, areaId, at) => {
    const item = makeItem(areaId, { day: row.day, at: at === undefined ? row.at : at });
    mutate((p) => ({ ...p, items: [...p.items, item] }));
    setFocusId(item.id);
  };
  const patchItem = (id, patch) => mutate((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const removeItem = (id) => mutate((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
  const onTextKeyDown = (e, it, eff) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const text = e.currentTarget.value.trim();
      if (!text) { e.currentTarget.blur(); return; }
      // In today's grid the next block starts where this one ends.
      const next = typeof eff.at === 'number'
        ? { day: eff.day, at: Math.min(eff.at + durOf(it), LAST_BLOCK_START) }
        : { day: eff.day, at: eff.at };
      const item = makeItem(it.area, next);
      mutate((p) => ({
        ...p,
        items: insertAfter(p.items.map((i) => (i.id === it.id ? { ...i, text } : i)), it.id, item)
      }));
      setFocusId(item.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Backspace' && e.currentTarget.value === '') {
      e.preventDefault();
      removeItem(it.id);
    }
  };

  // Move a block (or list item) by grabbing it anywhere that isn't a control.
  // The block follows the pointer: the cell under it picks the day/area, and
  // inside the detailed grid the minute snaps to SNAP.
  const startMove = (e, it, eff) => {
    if (e.button !== 0) return;
    if (e.target.closest('textarea, .ap-chk, .ap-del, .ap-rs, .ap-lock, .ap-kind')) return;
    // A finger scrolls; it never drags a block. (Blocks are moved from the day checklist's menu, or with a mouse.)
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const grabMin = typeof eff.at === 'number' ? (e.clientY - rect.top) / PX_PER_MIN : 0;
    const startX = e.clientX;
    const startY = e.clientY;
    const dur = durOf(it);
    let active = false;
    let last = '';
    const move = (ev) => {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        active = true;
        setMovingId(it.id);
        document.body.classList.add('ap-moving');
      }
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      if (hit && hit.closest('.sh')) { if (last !== 'shelf') { last = 'shelf'; setOverKey(null); patchItem(it.id, { day: 'later', at: 'any' }); } return; }
      const cell = hit && hit.closest('.ap-cell');
      if (!cell || !cell.dataset.kind || cell.dataset.kind === 'rest') return;
      let at;
      if (cell.dataset.slot) {
        const r = cell.getBoundingClientRect();
        const minute = Number(cell.dataset.at) + (ev.clientY - r.top) / PX_PER_MIN - grabMin;
        at = Math.max(DAY_FROM, Math.min(DAY_TO - dur, Math.round(minute / SNAP) * SNAP));
      } else {
        at = Number.isNaN(Number(cell.dataset.at)) ? cell.dataset.at : Number(cell.dataset.at);
      }
      const area = cell.dataset.kind === 'area' ? cell.dataset.col : null;
      const key = `${cell.dataset.day}|${at}|${area}`;
      setOverKey(`${cell.dataset.day}|${cell.dataset.at}|${cell.dataset.col}`);
      if (key === last) return;
      last = key;
      patchItem(it.id, {
        day: cell.dataset.day,
        at,
        ...(area ? { area } : {}),
        ...(typeof at === 'number' ? { dur } : {})
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('ap-moving');
      if (active) gestureEnd.current = Date.now();
      setMovingId(null);
      setOverKey(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // A meal block moves only inside its own day: the minute under the pointer becomes that day's time for the meal.
  const startMealMove = (e, it) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target.closest('.ap-chk, .ap-del, a')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const grabMin = (e.clientY - rect.top) / PX_PER_MIN;
    const startX = e.clientX; const startY = e.clientY;
    let active = false; let last = it.at;
    const move = (ev) => {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        active = true; setMovingId(it.id); document.body.classList.add('ap-moving');
      }
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const cell = hit && hit.closest('.ap-cell');
      if (!cell || !cell.dataset.slot || cell.dataset.day !== it.day) return;
      const r = cell.getBoundingClientRect();
      const minute = Number(cell.dataset.at) + (ev.clientY - r.top) / PX_PER_MIN - grabMin;
      const at = Math.max(DAY_FROM, Math.min(DAY_TO - (it.dur || 30), Math.round(minute / SNAP) * SNAP));
      if (at === last) return;
      last = at;
      mutate((p) => setMealTime(p, it.day, it.meal, at));
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      document.body.classList.remove('ap-moving');
      if (active) gestureEnd.current = Date.now();
      setMovingId(null);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };

  const startResize = (e, it, eff) => {
    if (e.pointerType === 'touch') return;
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startDur = durOf(it);
    const maxDur = DAY_TO - eff.at;
    const move = (ev) => {
      const delta = Math.round((ev.clientY - startY) / PX_PER_MIN / SNAP) * SNAP;
      patchItem(it.id, { dur: Math.max(SNAP, Math.min(maxDur, startDur + delta)) });
    };
    const up = () => {
      gestureEnd.current = Date.now();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Explicit "+" for touch screens: a block without hour in today's "Cuando sea" row, focused to type.
  const addToday = (areaId) => {
    const item = makeItem(areaId, { day: today, at: 'any' });
    mutate((p) => ({ ...p, items: [...p.items, item] }));
    setFocusId(item.id);
  };
  const addArea = () => {
    const used = plan.areas.map((a) => a.c);
    const c = AREA_COLORS.findIndex((_, i) => !used.includes(i));
    const area = { id: uid(), name: 'Nueva área', c: c < 0 ? plan.areas.length % AREA_COLORS.length : c };
    mutate((p) => ({ ...p, areas: [...p.areas, area] }));
    setFocusId(area.id);
  };
  // ── render pieces ──────────────────────────────────────────────────────
  const renderItem = (e, col, lane) => {
    const { it, eff } = e;
    if (it.meal) {
      const [mlabel, memoji] = MEAL_SLOTS[it.meal];
      const marea = areaOf(it.area);
      const mtagged = col.kind !== 'area';
      const mdur = it.dur || 30;
      const mstyle = { '--c': colorOf(marea), '--dur': mdur, '--off': eff.at % SLOT_STEP };
      if (lane) { mstyle['--l'] = lane.lane; mstyle['--n'] = lane.n; }
      return (
        <li key={it.id} className={`ap-item block meal${movingId === it.id ? ' moving' : ''}`} style={mstyle} onPointerDown={(ev) => startMealMove(ev, it)} data-short={mdur <= SNAP ? 2 : mdur <= SLOT_STEP ? 1 : undefined}>
          <div className="ap-bh">
            <span className="ap-grip" title="Arrastrar para cambiar la hora de hoy">⋮⋮</span>
            <button className="ap-chk" aria-label={`Comí: ${mlabel}`} title="Comí" onClick={() => mutate((p) => answerMeal(p, it.day, it.meal, 'ate'))} />
            <a className="ap-mealtxt" href="/comida" title="Abrir en Comida">{memoji} {it.text}</a>
            <span />
            <button className="ap-del" aria-label="No comí" title="No comí" onClick={() => mutate((p) => answerMeal(p, it.day, it.meal, 'skipped'))}>×</button>
          </div>
          <div className="ap-meta">{mtagged ? `${marea.name} · ` : ''}Comida · {mlabel} · {fmtMin(eff.at)}–{fmtMin(eff.at + mdur)} · {durLabel(mdur)}</div>
        </li>
      );
    }
    const area = areaOf(it.area);
    const ghost = col.kind !== 'area' && isHidden(it.area);
    const tagged = col.kind !== 'area';
    const timed = typeof eff.at === 'number';
    const dur = durOf(it);
    const locked = !!it.lock;
    const cls = 'ap-item' + (locked ? ' locked' : '') + (it.done ? ' done' : '') + (ghost ? ' ghost' : '') + (timed ? ' block' : '') + (movingId === it.id ? ' moving' : '');
    const grab = ghost || locked ? undefined : (ev) => startMove(ev, it, eff);
    const style = { '--c': colorOf(area) };
    if (timed) {
      style['--dur'] = dur;
      style['--off'] = eff.at % SLOT_STEP;
      if (lane) { style['--l'] = lane.lane; style['--n'] = lane.n; }
    }
    const head = (
      <>
        <span className="ap-grip" title={locked ? 'Con candado' : 'Arrastrar'}>{locked ? '' : '⋮⋮'}</span>
        <button
          className="ap-chk" aria-label={it.done ? 'Marcar pendiente' : 'Marcar hecho'}
          onClick={() => patchItem(it.id, { done: !it.done })}
        />
        <textarea
          className="ap-txt" rows={1} defaultValue={it.text} placeholder="Escribe…" spellCheck={false}
          readOnly={ghost || !!it.reel} tabIndex={ghost ? -1 : 0}
          autoFocus={focusId === it.id}
          ref={autoSize}
          onFocus={(ev) => {
            if (focusId === it.id) setFocusId(null);
            const n = ev.currentTarget.value.length;
            ev.currentTarget.setSelectionRange(n, n);
          }}
          onInput={(ev) => autoSize(ev.currentTarget)}
          onBlur={(ev) => {
            const text = ev.currentTarget.value.trim();
            if (!text) removeItem(it.id);
            else if (text !== it.text) patchItem(it.id, { text });
          }}
          onKeyDown={(ev) => onTextKeyDown(ev, it, eff)}
          onClick={(ev) => { ev.stopPropagation(); if (it.reel && Date.now() - gestureEnd.current > 400) openReel(it); }}
        />
        {ghost || it.day === 'later' ? <span /> : (
          <button
            className="ap-lock" aria-pressed={locked}
            aria-label={locked ? 'Quitar candado' : 'Poner candado'}
            title={locked ? 'Con candado: tiene que hacerse aquí. Clic para soltarla.' : 'Poner candado: tiene que hacerse en este bloque'}
            onClick={() => patchItem(it.id, { lock: locked ? undefined : true })}
          >
            <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
              <rect x="2" y="5.2" width="8" height="5.6" rx="1" fill={locked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.2" />
              <path d={locked ? 'M3.8 5.2V3.8a2.2 2.2 0 0 1 4.4 0v1.4' : 'M3.8 5.2V3.8a2.2 2.2 0 0 1 4.2-.9'} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>
        )}
        <button className="ap-del" aria-label="Borrar tarea" onClick={() => removeItem(it.id)}>×</button>
      </>
    );
    if (timed) {
      return (
        <li key={it.id} className={cls} style={style} title={it.note || undefined} onPointerDown={grab} data-short={dur <= SNAP ? 2 : dur <= SLOT_STEP ? 1 : undefined}>
          <div className="ap-bh">{head}</div>
          <div className="ap-meta">
            {tagged ? `${area.name} · ` : ''}{fmtMin(eff.at)}–{fmtMin(eff.at + dur)} · {durLabel(dur)}
            {!ghost && !locked && !it.reel && (
              <button className={`ap-kind${it.kind === 'meeting' ? ' on' : ''}`} onClick={() => toggleKind(it)} title={it.kind === 'meeting' ? 'Es una reunión. Clic para dejarla como tarea.' : 'Marcar como reunión (reserva su duración de reunión)'}>
                {it.kind === 'meeting' ? 'reunión' : 'tarea'}
              </button>
            )}
            {(ghost || locked || it.reel) && it.kind === 'meeting' ? ' · reunión' : ''}
            {it.iris && it.iris.launch ? ' · automática' : ''}
          </div>
          {!ghost && !locked && (
            <div className="ap-rs" title="Estirar para cambiar la duración" onPointerDown={(ev) => startResize(ev, it, eff)} />
          )}
        </li>
      );
    }
    return (
      <li key={it.id} className={cls} style={style} title={it.note || undefined} onPointerDown={grab}>
        {head}
        {tagged && <span className="ap-tag">{area.name}</span>}
      </li>
    );
  };

  const onCellClick = (row, col, ev) => {
    if (col.kind === 'rest') return;
    // A tap with a finger is a scroll that ended (or one that stopped the inertia): it never creates a block.
    if (lastPointer.current === 'touch') return;
    // Releasing a stretch fires a click on whatever is under the pointer, and
    // clicking a block's padding or time label bubbles up here too; neither
    // should create a new block.
    if (Date.now() - gestureEnd.current < 400) return;
    if (ev.target.closest('.ap-item')) return;
    const at = pointAt(row, ev);
    if (col.kind === 'day') {
      const target = visibleAreas.find((a) => a.id === dayTarget) || visibleAreas[0];
      if (!target) { flash('Activa un área para añadir tareas'); return; }
      addItem(row, target.id, at);
      return;
    }
    addItem(row, col.id, at);
  };

  // Columns share the full width equally, so every area is visible without
  // sideways scrolling; they only scroll once they would drop under their minimum.
  const RAIL_PX = 84;
  const ADD_PX = 44;
  const colMin = (c) => (c.kind === 'rest' ? 110 : c.kind === 'day' ? 280 : 128);
  const gridTemplate = `${RAIL_PX}px `
    + cols.map((c) => (c.kind === 'rest' ? 'minmax(110px, 0.6fr)' : c.kind === 'day' ? 'minmax(280px, 820px)' : 'minmax(128px, 1fr)')).join(' ')
    + (areaMode ? ` ${ADD_PX}px` : '');
  const boardMinWidth = RAIL_PX + cols.reduce((sum, c) => sum + colMin(c), 0) + (areaMode ? ADD_PX : 0);

  return (
    <div className={`ap-root${compact ? ' compact' : ''}`} style={{ '--row': `${ROW_PX}px` }}>
      <div className="ap-head">
        <h1 className="font-title">Plan por áreas</h1>
        <span className="ap-sub">{areaMode ? 'tiempo ↓ · áreas →' : 'día completo'}</span>
        {onBack && (
          <button className="ap-btn ap-back" onClick={onBack}>
            <ChevronUp size={12} style={{ verticalAlign: '-2px' }} /> Lienzo
          </button>
        )}
      </div>

      <div className="ap-filters">
        {onTabChange && <PlanTabs value={tab} onChange={onTabChange} />}
        <span className="ap-flabel">Mostrar</span>
        {plan.areas.map((a) => (
          <button
            key={a.id} className="ap-chip" style={{ '--c': colorOf(a) }}
            aria-pressed={!isHidden(a.id)}
            title="Clic: ver solo esta área · Mayús/Cmd + clic: añadir o quitar otra · Clic otra vez: todas"
            onClick={(e) => mutate((p) => pickArea(p, a.id, e.shiftKey || e.metaKey || e.ctrlKey))}
          >
            <i />{a.name}
          </button>
        ))}
        <button
          className="ap-chip all" aria-pressed={plan.hidden.length === 0}
          onClick={() => mutate((p) => ({ ...p, hidden: [] }))}
        >Todas</button>
        <button
          className="ap-chip" style={{ '--c': 'var(--text-ink)' }} aria-pressed={hidesDone(plan)}
          title="Al marcar una tarea como hecha, se oculta en todas las vistas"
          onClick={() => mutate(toggleHideDone)}
        ><i />Ocultar hechas</button>
        {!areaMode && visibleAreas.length > 0 && (
          <label className="ap-flabel ap-target">
            Nuevo en
            <select
              id="plan-day-target"
              className="ap-btn"
              value={visibleAreas.some((a) => a.id === dayTarget) ? dayTarget : visibleAreas[0].id}
              onChange={(e) => setDayTarget(e.target.value)}
            >
              {visibleAreas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button type="button" className="ap-btn ap-addtouch" onClick={() => addToday((visibleAreas.find((a) => a.id === dayTarget) || visibleAreas[0]).id)}>+ Añadir</button>
          </label>
        )}
      </div>

      <DeadlineStrip plan={plan} days={[0, 1, 2, 3, 4, 5, 6].map((i) => addDays(today, i))} />
      <PendingShelf plan={plan} onChange={mutate} />

      <div className="ap-wrap" ref={wrapRef} onPointerDownCapture={(e) => { lastPointer.current = e.pointerType || 'mouse'; }}>
        <div className="ap-board" style={{ gridTemplateColumns: gridTemplate, minWidth: boardMinWidth }}>
          <div className="ap-hcell corner">{areaMode ? 'Tiempo ↓ / Área →' : 'Tiempo ↓'}</div>
          {cols.map((col) => {
            if (col.kind !== 'area') {
              return (
                <div key={col.id} className={`ap-hcell pseudo ${col.kind}`}>
                  <div className="ap-aname"><i /><span>{col.kind === 'day' ? 'Día completo' : 'Resto del día'}</span></div>
                  <div className="ap-acount">
                    {col.kind === 'day'
                      ? `${visibleAreas.length} de ${plan.areas.length} áreas · el color indica el área`
                      : 'ocupado en áreas ocultas'}
                  </div>
                </div>
              );
            }
            const a = col.area;
            const open = entries.filter((e) => e.it.area === a.id && e.eff.day === today && !e.it.done).length;
            const total = entries.filter((e) => e.it.area === a.id && e.eff.day === today).length;
            return (
              <div key={col.id} className="ap-hcell" style={{ '--c': colorOf(a) }}>
                <div className="ap-aname">
                  <i />
                  <input
                    defaultValue={a.name} spellCheck={false} aria-label="Nombre del área"
                    autoFocus={focusId === a.id}
                    onFocus={(ev) => { if (focusId === a.id) setFocusId(null); ev.currentTarget.select(); }}
                    onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === 'Escape') ev.currentTarget.blur(); }}
                    onBlur={(ev) => {
                      const name = ev.currentTarget.value.trim();
                      if (!name) { ev.currentTarget.value = a.name; return; }
                      if (name !== a.name) mutate((p) => ({ ...p, areas: p.areas.map((x) => (x.id === a.id ? { ...x, name } : x)) }));
                    }}
                  />
                  <button className="ap-hadd" aria-label={`Añadir tarea a ${a.name}`} onClick={() => addToday(a.id)}>+</button>
                </div>
                <div className="ap-acount">
                  {total ? `${open} pendiente${open === 1 ? '' : 's'} hoy` : 'nada hoy'}
                </div>
              </div>
            );
          })}
          {areaMode && (
            <div className="ap-addcol"><button onClick={addArea} title="Añadir área" aria-label="Añadir área">+</button></div>
          )}

          {sections.map((sec) => (
            <React.Fragment key={sec.id}>
              <div className="ap-band">
                <div>
                  <h2 className="font-title">{sec.title}</h2>
                  <span className="ap-sub">{sec.id === 'hoy' ? todaySub : sec.sub}</span>
                  {sec.id === 'man' && (
                    <button
                      className="ap-btn ap-fold"
                      onClick={() => mutate((p) => ({ ...p, tomorrowCollapsed: !p.tomorrowCollapsed }))}
                    >
                      {tomorrowOpen ? 'Ocultar horas' : 'Mostrar horas'}
                    </button>
                  )}
                </div>
              </div>
              {sec.rows.map((row) => {
                const rowKey = `${row.day}|${row.at}`;
                const isToday = row.day === today;
                const isNow = isToday && row.slot && curMin >= row.at && curMin < row.at + SLOT_STEP;
                const past = isToday && row.slot && row.at + SLOT_STEP <= curMin;
                const sx = (row.slot ? ' slot' : '') + (row.half ? ' half' : '') + (past ? ' past' : '');
                const nowp = isNow ? { '--nowp': `${((curMin - row.at) / SLOT_STEP) * 100}%` } : undefined;
                return (
                  <React.Fragment key={rowKey}>
                    <div className={`ap-rail${sx}${isNow ? ' now' : ''}`} style={nowp}>
                      {row.label}
                      {row.note && <small>{row.note}</small>}
                    </div>
                    {colData.map(({ col, list, lanes }) => {
                      const cellKey = `${rowKey}|${col.id}`;
                      const here = list.filter((e) => e.eff.day === row.day
                        && (typeof e.eff.at === 'number' ? rowStart(e.eff.at) : e.eff.at) === row.at);
                      return (
                        <div
                          key={cellKey}
                          className={`ap-cell${sx}${isNow ? ' nowrow' : ''}${row.tall ? ' tall' : ''}${col.kind === 'rest' ? ' rest' : ''}${overKey === cellKey ? ' over' : ''}`}
                          style={nowp}
                          onClick={(ev) => onCellClick(row, col, ev)}
                          onDragOver={(ev) => {
                            if (!hasAreaDrag(ev) || col.kind === 'rest') return;
                            ev.preventDefault();
                            if (overKey !== cellKey) setOverKey(cellKey);
                          }}
                          onDragLeave={() => setOverKey((cur) => (cur === cellKey ? null : cur))}
                          onDrop={(ev) => {
                            if (!hasAreaDrag(ev) || col.kind === 'rest') return;
                            ev.preventDefault();
                            const id = ev.dataTransfer.getData(AREA_DRAG_TYPE);
                            const at = pointAt(row, ev);
                            // Into an area column the item takes that area; in the merged day it keeps its own.
                            mutate((p) => placeAreaItem(p, id, { day: row.day, at, area: col.kind === 'area' ? col.id : undefined }));
                            setOverKey(null);
                          }}
                          data-day={row.day} data-at={String(row.at)} data-slot={row.slot ? '1' : undefined}
                          data-col={col.id} data-kind={col.kind}
                        >
                          <ul>{here.map((e) => renderItem(e, col, lanes[e.it.id]))}</ul>
                        </div>
                      );
                    })}
                    {areaMode && <div className={`ap-cell rest${sx}`} style={{ cursor: 'default' }} />}
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      <p className="ap-hint">
        Clic en una casilla para escribir · <kbd>Enter</kbd> crea la siguiente (en las horas empieza donde termina la anterior) · <kbd>Esc</kbd> termina · arrastra un bloque para moverlo y estira su borde inferior para cambiar la duración (de 15 en 15 min)
      </p>
      {toast && <div className="ap-toast" role="status">{toast}</div>}
    </div>
  );
}
