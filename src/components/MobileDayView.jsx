import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AREA_COLORS, BANDS, DAY_FROM, DAY_TO, SNAP,
  hidesDone, toggleHideDone, uid, isoOf, fromIso, addDays, dayLabel, fmtMin, durLabel, durOf, completePastClasses, daysBetween
} from '../lib/areaPlan';
import { WhenPicker, slotFor } from './WhenPicker';
import { placeFor } from '../lib/settle';
import { openReel } from '../lib/contentPlan';
import { PlanTabs } from './PlanTabs';
import { DayRows, StyleToggle, useDayStyle } from './DayRows';
import { dropTime } from '../lib/dayLine';
import './MobileDayView.css';

// The day as a phone wants it: the areas as a bar, a checklist below, and nothing that moves or creates by
// accident. Taps only check things off; moving, editing and deleting live in a sheet opened on purpose with "⋯";
// adding is the "+" button. Nothing here listens for drags on the blocks, so scrolling can never grab one.
// It reads and writes the same plan as every other tab (onChange gets an updater function).

const STORAGE_KEY_FILTER = 'el_boceto_mobile_day_filter_v1';
const BAND_START = { am: 8 * 60, pm: 13 * 60, ev: 19 * 60 };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DOW_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const SWIPE_MIN_PX = 72; // a day swipe is deliberate: long, mostly horizontal and quick
const SWIPE_RATIO = 2.2;
const SWIPE_MAX_MS = 700;

const sortKey = (it) => (it.urgent && !it.done ? -1 : typeof it.at === 'number' ? it.at : BAND_START[it.at] ?? 24 * 60 + 1); // urgent first
const clampAt = (m) => Math.max(DAY_FROM, Math.min(DAY_TO - SNAP, Math.round(m / SNAP) * SNAP));
// Work that is not the person's own to tick through the day: what IRIS opens by herself and the pieces of the development queue.
export const isBackstage = (it) => !!(it.dev || (it.iris && it.iris.launch === true));
const toMin = (hhmm) => (/^\d{2}:\d{2}$/.test(hhmm || '') ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : null);

function relName(iso, today) {
  const n = daysBetween(today, iso);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  const d = new Date(`${iso}T00:00:00`);
  return DOW_LONG[d.getDay()];
}

function timeLabel(it) {
  const tag = it.urgent && !it.done ? 'Urgente · ' : '';
  if (typeof it.at === 'number') return `${tag}${fmtMin(it.at)}–${fmtMin(it.at + durOf(it))}`;
  const band = BANDS.find((b) => b.id === it.at);
  return `${tag}${band ? band.label : 'Sin hora'}`;
}

// "hoy dom 29 nov", "mañana lun 30 nov", "sáb 5 dic", "sin fecha"
function whenText(iso, today) {
  if (iso === 'later') return 'sin fecha';
  const n = daysBetween(today, iso);
  if (n === 0) return `hoy ${dayLabel(iso)}`;
  if (n === 1) return `mañana ${dayLabel(iso)}`;
  return dayLabel(iso);
}
const LockIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" className="md-lock">
    <rect x="2" y="5.2" width="8" height="5.6" rx="1" fill="currentColor" />
    <path d="M3.8 5.2V3.8a2.2 2.2 0 0 1 4.4 0v1.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

// One block as a row: tick, time and length, title, area, and "⋯" for everything else. Also used by the home screens.
export function DayRow({ it, area, color, showDay, now, late, grip, drag, onToggle, onOpen }) {
  const timed = typeof it.at === 'number';
  return (
    <li
      data-id={it.id}
      className={`md-row${it.done ? ' done' : ''}${now && !it.done ? ' now' : ''}${grip ? ' movable' : ''}${drag && drag.id === it.id ? ' dragging' : ''}${drag && drag.over === it.id ? ` drop-${drag.side}` : ''}`}
      style={{ '--c': color, ...(drag && drag.id === it.id ? { transform: `translateY(${drag.dy}px)` } : {}) }}
    >
      <button
        type="button" role="checkbox" aria-checked={it.done} className="md-chk"
        aria-label={`${it.done ? 'Marcar pendiente' : 'Marcar hecho'}: ${it.text || 'sin título'}`}
        onClick={onToggle}
      >
        <span className="md-box" aria-hidden="true" />
      </button>
      <button type="button" className="md-body" onClick={onOpen} aria-label={`Abrir: ${it.text || 'sin título'}`}>
        <span className="md-time">{showDay ? `${dayLabel(it.day)} · ` : ''}{timeLabel(it)}{timed ? ` · ${durLabel(durOf(it))}` : ''}{late ? ` · ${late}` : ''}</span>
        <span className="md-title">{it.text || '(sin título)'}</span>
        <span className="md-area"><i />{area.name}{it.lock ? <LockIcon /> : null}{it.kind === 'meeting' ? ' · reunión' : ''}{it.reel ? ' · reel' : ''}{it.iris && it.iris.launch ? ' · automática' : ''}</span>
      </button>
      {grip && <button type="button" className="md-grip" aria-label={`Mover: ${it.text || 'sin título'} (arrastra)`} {...grip}><span aria-hidden="true">≡</span></button>}
      <button type="button" className="md-more" aria-label="Opciones del bloque" onClick={onOpen}>⋯</button>
    </li>
  );
}

export function MobileDayView({ plan, onChange, tab, onTabChange, initialDay, onSeen }) {
  const [clock, setClock] = useState(() => new Date());
  const today = isoOf(clock);
  const [viewDay, setViewDay] = useState(initialDay || today);
  useEffect(() => { if (initialDay && onSeen) onSeen(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [filter, setFilter] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY_FILTER) || ''; } catch { return ''; }
  });
  const [sheet, setSheet] = useState(null); // { kind: 'add' } | { kind: 'item', id }
  const dateInput = useRef(null);
  const swipe = useRef(null);
  const swipedAt = useRef(0);
  // Earlier-day items that were ticked while this view is open stay on the list (struck through), so the rows below
  // do not jump up under the finger while several are being ticked, and a mistaken tap can be undone.
  const [kept, setKept] = useState(() => new Set());
  // With "Ocultar hechas" on, a block you just ticked stays struck through for a moment (so you see it worked and can undo), then goes.
  const hide = hidesDone(plan);
  const [recent, setRecent] = useState(() => new Set());
  const recentTimers = useRef({});
  useEffect(() => () => Object.values(recentTimers.current).forEach(clearTimeout), []);
  const [toast, setToast] = useState(null); // { id, text, prev, day }: what "Reagendar" just did, with Deshacer
  const toastTimer = useRef(null);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  // Classes that already ended are ticked by themselves, like in the full-day grid.
  useEffect(() => { onChange((prev) => completePastClasses(prev, clock)); }, [clock]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_FILTER, filter); } catch { /* storage unavailable */ }
  }, [filter]);

  const areas = plan.areas;
  const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
  const areaById = (id) => areas.find((a) => a.id === id) || areas[0];
  const activeFilter = areas.some((a) => a.id === filter) ? filter : '';
  const isToday = viewDay === today;

  // What the day holds: its own blocks, plus (on today) what is still open from earlier days.
  const { overdue, dayItems } = useMemo(() => {
    const order = (list) => list
      .map((it, i) => ({ it, i }))
      .sort((a, b) => sortKey(a.it) - sortKey(b.it) || a.i - b.i)
      .map((x) => x.it);
    const own = plan.items.filter((it) => it.day === viewDay);
    const late = viewDay === today
      ? plan.items.filter((it) => (!it.done || kept.has(it.id) || recent.has(it.id)) && ISO.test(it.day || '') && it.day < today)
      : [];
    const byDay = (list) => list.slice().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : sortKey(a) - sortKey(b)));
    return { overdue: byDay(late), dayItems: order(own) };
  }, [plan.items, viewDay, today, kept, recent]);

  const [showAuto, setShowAuto] = useState(false);
  const inFilter = (it) => !activeFilter || it.area === activeFilter;
  const mine = (it) => !isBackstage(it);
  const visible = (it) => !(hide && it.done && !recent.has(it.id));
  const everyOne = [...overdue, ...dayItems].filter(inFilter).filter(mine); // the counts include the ones that are hidden
  const shownOverdue = overdue.filter(inFilter).filter(mine).filter(visible);
  const shownDay = dayItems.filter(inFilter).filter(mine).filter(visible);
  const shownAuto = [...overdue, ...dayItems].filter(inFilter).filter(isBackstage).filter(visible); // apart, folded away at the bottom
  const shown = [...shownOverdue, ...shownDay];
  const doneCount = everyOne.filter((it) => it.done).length;
  const hiddenDone = everyOne.filter((it) => it.done && !visible(it)).length;
  const pendingBy = (areaId) => [...overdue, ...dayItems].filter((it) => mine(it) && it.area === areaId && !it.done).length;
  const pendingAll = [...overdue, ...dayItems].filter((it) => mine(it) && !it.done).length;

  // ── mutations ─────────────────────────────────────────────────────────
  const patchItem = (id, patch) => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const removeItem = (id) => onChange((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
  const toggleDone = (it) => {
    if (!it.done && ISO.test(it.day || '') && it.day < today) setKept((k) => new Set(k).add(it.id));
    if (!it.done) {
      setRecent((r) => new Set(r).add(it.id));
      clearTimeout(recentTimers.current[it.id]);
      recentTimers.current[it.id] = setTimeout(() => setRecent((r) => { const n = new Set(r); n.delete(it.id); return n; }), 2500);
    }
    patchItem(it.id, { done: !it.done });
  };
  // Reagendar: any day (also out of this view), a time or a band. Says what happened and lets you undo it.
  const reschedule = (it, patch, text) => {
    const prev = { day: it.day, at: it.at, dur: it.dur };
    patchItem(it.id, patch);
    setSheet(null);
    clearTimeout(toastTimer.current);
    setToast({ id: it.id, text, prev, day: patch.day });
    toastTimer.current = setTimeout(() => setToast(null), 8000);
  };
  const undoReschedule = () => {
    if (!toast) return;
    patchItem(toast.id, toast.prev);
    setToast(null);
  };
  const addItem = ({ text, area, at }) => {
    const day = viewDay < today ? today : viewDay;
    const draft = { id: uid(), area, text, done: false };
    const slot = placeFor(plan, draft, [day], at);
    onChange((p) => ({ ...p, items: [...p.items, { ...draft, day: slot.day, at: slot.at, dur: slot.dur }] }));
    if (activeFilter && activeFilter !== area) setFilter('');
  };

  // ── day navigation ────────────────────────────────────────────────────
  const goDay = (n) => setViewDay((d) => addDays(d, n));
  const openDatePicker = () => {
    const el = dateInput.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.focus(); el.click(); }
  };
  // Horizontal swipe on the list changes the day. touch-action: pan-y leaves vertical panning to the browser (a
  // scroll never reaches us as a swipe: the browser cancels the pointer), and a click that ends a swipe is swallowed.
  const onPointerDown = (e) => {
    if (e.pointerType !== 'touch' || sheet) { swipe.current = null; return; }
    swipe.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const onPointerUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || sheet) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * SWIPE_RATIO && Date.now() - s.t <= SWIPE_MAX_MS) {
      swipedAt.current = Date.now();
      goDay(dx < 0 ? 1 : -1);
    }
  };
  const onPointerCancel = () => { swipe.current = null; };
  const swallowSwipeClick = (e) => {
    if (Date.now() - swipedAt.current < 400) { e.stopPropagation(); e.preventDefault(); }
  };

  const openItem = sheet && sheet.kind === 'item' ? plan.items.find((it) => it.id === sheet.id) : null;
  // The block under an open sheet can disappear (a sync, the nightly reschedule): close the sheet instead of leaving it empty.
  useEffect(() => {
    if (sheet && sheet.kind === 'item' && !openItem) setSheet(null);
  }, [sheet, openItem]);

  const [dayStyle, toggleStyle] = useDayStyle();
  const nowMin = isToday ? clock.getHours() * 60 + clock.getMinutes() : null;
  // ── dragging by the handle ────────────────────────────────────────────
  // Only the handle drags (the rest of the row still scrolls and swipes). The block takes the hour of where it lands.
  const [drag, setDrag] = useState(null); // { id, dy, over, side }
  const dragRef = useRef(null);
  const listRef = useRef(null);
  const gripFor = (it) => ({
    onPointerDown: (e) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { id: it.id, y: e.clientY, scroll: listRef.current.scrollTop, over: null, side: null, afterNow: false, aboveId: null, belowId: null, moved: false };
      setDrag({ id: it.id, dy: 0 });
    },
    onPointerMove: (e) => {
      const d = dragRef.current;
      if (!d || d.id !== it.id) return;
      const box = listRef.current.getBoundingClientRect();
      if (e.clientY > box.bottom - 90) listRef.current.scrollTop += 10;
      else if (e.clientY < box.top + 50) listRef.current.scrollTop -= 10;
      const dy = e.clientY - d.y + listRef.current.scrollTop - d.scroll;
      d.moved = d.moved || Math.abs(dy) > 12;
      // the rows and the "now" line in screen order, without the one in the hand
      const marks = [...e.currentTarget.closest('ul').children]
        .filter((li) => li.classList.contains('tl-now') || (li.dataset.id && li.dataset.id !== it.id));
      const before = marks.filter((li) => { const r = li.getBoundingClientRect(); return r.top + r.height / 2 < e.clientY; });
      const rows = (list) => list.filter((li) => li.dataset.id);
      const above = rows(before).pop();
      const below = rows(marks.slice(before.length))[0];
      d.aboveId = above ? above.dataset.id : null;
      d.belowId = below ? below.dataset.id : null;
      d.afterNow = before.some((li) => li.classList.contains('tl-now'));
      d.over = d.belowId || d.aboveId;
      d.side = d.belowId ? 'before' : 'after';
      setDrag({ id: d.id, dy, over: d.over, side: d.side });
    },
    onPointerUp: (e) => {
      e.stopPropagation();
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d || !d.moved) return;
      const byId = (id) => { const x = plan.items.find((i) => i.id === id); return x && typeof x.at === 'number' ? x : null; };
      const at = dropTime({ above: byId(d.aboveId), below: byId(d.belowId), dur: durOf(it), now: nowMin, afterNow: d.afterNow, from: DAY_FROM, to: DAY_TO, step: SNAP });
      if (at !== null && at !== it.at) reschedule(it, { at }, `Movida a las ${fmtMin(at)}`);
    },
    onPointerCancel: () => { dragRef.current = null; setDrag(null); }
  });
  const canDrag = (it) => it.day === viewDay && !it.done && !it.lock && !isBackstage(it);
  const renderRow = (it, { showDay, late }) => (
    <DayRow key={it.id} it={it} area={areaById(it.area)} color={colorOf(areaById(it.area))} showDay={showDay} late={late}
      grip={!showDay && canDrag(it) ? gripFor(it) : null} drag={drag}
      onToggle={() => toggleDone(it)} onOpen={() => setSheet({ kind: 'item', id: it.id })} />
  );

  const dayName = relName(viewDay, today);

  return (
    <div className="md-root">
      <div className="md-top">
        {onTabChange && <div className="md-tabs"><PlanTabs value={tab} onChange={onTabChange} /></div>}

        <div className="md-nav">
          <button type="button" className="md-navbtn" aria-label="Día anterior" onClick={() => goDay(-1)}>‹</button>
          <button type="button" className="md-daybtn" onClick={openDatePicker} aria-label={`${dayName} ${dayLabel(viewDay)}. Elegir otra fecha`}>
            <strong>{dayName}</strong>
            <span>{dayLabel(viewDay)}{everyOne.length ? ` · ${doneCount} de ${everyOne.length} hechas` : ' · sin tareas'}</span>
          </button>
          <input
            ref={dateInput} type="date" className="md-datein" tabIndex={-1} aria-hidden="true"
            value={viewDay} onChange={(e) => { if (ISO.test(e.target.value)) setViewDay(e.target.value); }}
          />
          <button type="button" className="md-navbtn" aria-label="Día siguiente" onClick={() => goDay(1)}>›</button>
          <button type="button" className="md-today" onClick={() => setViewDay(today)} disabled={isToday} aria-label="Volver a hoy">Hoy</button>
        </div>

        <div className="md-bar" role="progressbar" aria-label="Tareas hechas" aria-valuemin={0} aria-valuemax={everyOne.length} aria-valuenow={doneCount}>
          <div style={{ width: everyOne.length ? `${Math.round((doneCount / everyOne.length) * 100)}%` : 0 }} />
        </div>

        <div className="md-cats" role="group" aria-label="Áreas">
          <button type="button" className="md-chip all" aria-pressed={!activeFilter} onClick={() => setFilter('')}>
            Todas{pendingAll ? <b>{pendingAll}</b> : null}
          </button>
          {areas.map((a) => {
            const n = pendingBy(a.id);
            return (
              <button
                key={a.id} type="button" className="md-chip" style={{ '--c': colorOf(a) }}
                aria-pressed={activeFilter === a.id}
                onClick={() => setFilter(activeFilter === a.id ? '' : a.id)}
              >
                <i />{a.name}{n ? <b>{n}</b> : null}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="md-list" ref={listRef}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
        onClickCapture={swallowSwipeClick}
      >
        {shownOverdue.length > 0 && (
          <section aria-label="Pendientes de días anteriores">
            <h2 className="md-sec">De días anteriores <b>{shownOverdue.length}</b></h2>
            <ul>{shownOverdue.map((it) => renderRow(it, { showDay: true }))}</ul>
          </section>
        )}
        {shownDay.length > 0 && (
          <section aria-label={`Tareas de ${dayName}`}>
            {shownOverdue.length > 0 && <h2 className="md-sec">{dayName}</h2>}
            <DayRows style={dayStyle} items={shownDay} busy={dayItems.filter(mine)} now={nowMin} row={(it, late) => renderRow(it, { showDay: false, late })} />
          </section>
        )}
        {shown.length === 0 && hiddenDone > 0 && (
          <div className="md-empty">
            <p>Todo hecho ✓</p>
            <small>{hiddenDone === 1 ? 'Hay 1 hecha oculta.' : `Hay ${hiddenDone} hechas ocultas.`}</small>
            <button type="button" className="md-showdone" onClick={() => onChange(toggleHideDone)}>Mostrar hechas</button>
          </div>
        )}
        {shown.length === 0 && hiddenDone === 0 && (
          <div className="md-empty">
            <p>{activeFilter ? `Nada de ${areaById(activeFilter).name} ${isToday ? 'hoy' : 'este día'}.` : `Nada para ${isToday ? 'hoy' : 'este día'}.`}</p>
            <small>Desliza para cambiar de día o toca «+ Añadir».</small>
          </div>
        )}
        {shownAuto.length > 0 && (
          <section aria-label="Automáticas">
            <button type="button" className="md-autotoggle" aria-expanded={showAuto} onClick={() => setShowAuto((v) => !v)}>Auto <b>{shownAuto.length}</b> <span aria-hidden="true">{showAuto ? '⌄' : '›'}</span></button>
            {showAuto && <ul>{shownAuto.map((it) => renderRow(it, { showDay: it.day !== viewDay }))}</ul>}
          </section>
        )}
        {shownDay.length > 0 && <StyleToggle style={dayStyle} onToggle={toggleStyle} />}
      </div>

      <button type="button" className="md-fab" onClick={() => setSheet({ kind: 'add' })}>
        <span aria-hidden="true">+</span> Añadir
      </button>

      {toast && (
        <div className="md-toast" role="status">
          <span>{toast.text}</span>
          {ISO.test(toast.day || '') && toast.day !== viewDay && (
            <button type="button" onClick={() => { setViewDay(toast.day); setToast(null); }}>Ver</button>
          )}
          <button type="button" onClick={undoReschedule}>Deshacer</button>
        </div>
      )}

      {sheet && sheet.kind === 'add' && (
        <AddSheet
          areas={areas} colorOf={colorOf} dayText={`${relName(viewDay < today ? today : viewDay, today)} · ${dayLabel(viewDay < today ? today : viewDay)}`}
          initialArea={activeFilter || lastArea(areas)}
          onClose={() => setSheet(null)}
          onAdd={(data) => { addItem(data); try { localStorage.setItem('el_boceto_mobile_day_last_area', data.area); } catch { /* storage unavailable */ } setSheet(null); }}
        />
      )}
      {sheet && sheet.kind === 'item' && openItem && (
        <ItemSheet
          key={openItem.id} plan={plan} it={openItem} areas={areas} colorOf={colorOf} today={today}
          onPatch={(patch) => patchItem(openItem.id, patch)}
          onReschedule={(patch, text) => reschedule(openItem, patch, text)}
          onDelete={() => { removeItem(openItem.id); setSheet(null); }}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

function lastArea(areas) {
  try {
    const id = localStorage.getItem('el_boceto_mobile_day_last_area');
    if (id && areas.some((a) => a.id === id)) return id;
  } catch { /* storage unavailable */ }
  return areas[0] ? areas[0].id : '';
}

function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="md-back" onClick={onClose}>
      <div className="md-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="md-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="md-x" aria-label="Cerrar" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AreaPicker({ areas, colorOf, value, onPick }) {
  return (
    <div className="md-pick" role="group" aria-label="Área">
      {areas.map((a) => (
        <button key={a.id} type="button" className="md-chip" style={{ '--c': colorOf(a) }} aria-pressed={value === a.id} onClick={() => onPick(a.id)}>
          <i />{a.name}
        </button>
      ))}
    </div>
  );
}

function AddSheet({ areas, colorOf, dayText, initialArea, onClose, onAdd }) {
  const [text, setText] = useState('');
  const [area, setArea] = useState(initialArea);
  const [time, setTime] = useState('');
  const submit = () => {
    const t = text.trim();
    if (!t || !area) return;
    const m = toMin(time);
    onAdd({ text: t, area, at: m === null ? undefined : clampAt(m) });
  };
  return (
    <Sheet title={`Añadir · ${dayText}`} onClose={onClose}>
      <label className="md-lab" htmlFor="md-add-text">Tarea</label>
      <input
        id="md-add-text" className="md-input" value={text} autoFocus placeholder="¿Qué hay que hacer?" enterKeyHint="done"
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
      />
      <span className="md-lab">Área</span>
      <AreaPicker areas={areas} colorOf={colorOf} value={area} onPick={setArea} />
      <label className="md-lab" htmlFor="md-add-time">Hora (si la dejas vacía, la ubica según tus reglas)</label>
      <div className="md-row2">
        <input id="md-add-time" className="md-input" type="time" step={SNAP * 60} min="07:00" max="23:45" value={time} onChange={(e) => setTime(e.target.value)} />
        {time && <button type="button" className="md-btn" onClick={() => setTime('')}>Que la elija sola</button>}
      </div>
      <button type="button" className="md-btn primary" disabled={!text.trim() || !area} onClick={submit}>Añadir</button>
    </Sheet>
  );
}

export function ItemSheet({ plan, it, areas, colorOf, today, onPatch, onReschedule, onDelete, onClose }) {
  const [view, setView] = useState('main'); // 'main' | 'move'
  const [text, setText] = useState(it.text || '');
  const [confirmDel, setConfirmDel] = useState(false);
  // The second tap that really deletes is only valid for a few seconds.
  useEffect(() => {
    if (!confirmDel) return undefined;
    const t = setTimeout(() => setConfirmDel(false), 4000);
    return () => clearTimeout(t);
  }, [confirmDel]);
  const locked = !!it.lock;
  const area = areas.find((a) => a.id === it.area) || areas[0];
  const commitText = () => {
    const t = text.trim();
    if (!t) { setText(it.text || ''); return; }
    if (t !== it.text) onPatch({ text: t });
  };
  const close = () => { commitText(); onClose(); };

  if (view === 'move') {
    return (
      <Sheet title="Reagendar" onClose={close}>
        <MovePanel plan={plan} it={it} today={today} onBack={() => setView('main')} onConfirm={onReschedule} />
      </Sheet>
    );
  }

  return (
    <Sheet title="Bloque" onClose={close}>
      <label className="md-lab" htmlFor="md-item-text">Título</label>
      <input
        id="md-item-text" className="md-input" value={text} readOnly={!!it.reel} enterKeyHint="done"
        onChange={(e) => setText(e.target.value)} onBlur={commitText}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
      <p className="md-when" style={{ '--c': colorOf(area) }}>
        <i />{area.name} · {whenText(it.day, today)}{it.day !== 'later' ? ` · ${timeLabel(it).toLowerCase()}` : ''}
      </p>

      <div className="md-actions">
        <button type="button" className={`md-btn big${it.done ? ' on' : ''}`} onClick={() => onPatch({ done: !it.done })}>
          {it.done ? '✓ Hecha (deshacer)' : '✓ Marcar hecha'}
        </button>
        <button type="button" className="md-btn big accent" disabled={locked} onClick={() => setView('move')}>↻ Reagendar</button>
      </div>
      {locked && (
        <div className="md-lockbox">
          <p className="md-note">🔒 Tiene candado: tiene que hacerse en este bloque, así que no se puede reagendar.</p>
          <button type="button" className="md-btn" onClick={() => onPatch({ lock: undefined })}>Quitar candado</button>
        </div>
      )}

      <span className="md-lab">Área</span>
      <AreaPicker areas={areas} colorOf={colorOf} value={it.area} onPick={(id) => onPatch({ area: id })} />

      {!locked && it.day !== 'later' && (
        <button type="button" className="md-btn" onClick={() => onPatch({ lock: true })}>Poner candado (tiene que hacerse en este bloque)</button>
      )}
      {it.reel && it.stackId && <button type="button" className="md-btn" onClick={() => { onClose(); openReel(it); }}>Abrir guion del reel</button>}

      <button type="button" className={`md-btn danger${confirmDel ? ' on' : ''}`} onClick={() => { if (confirmDel) onDelete(); else setConfirmDel(true); }}>
        {confirmDel ? 'Toca otra vez para borrar' : 'Borrar'}
      </button>
    </Sheet>
  );
}

// Second step of the sheet: the day, and an hour only if wanted (otherwise the scheduling engine picks it). Nothing changes
// until the confirm button, so a stray tap here moves nothing.
function MovePanel({ plan, it, today, onBack, onConfirm }) {
  const [choice, setChoice] = useState({ id: 'tomorrow' });
  const [time, setTime] = useState('');
  const confirm = () => {
    const slot = slotFor(plan, it, today, choice, time);
    onConfirm({ day: slot.day, at: slot.at, dur: slot.dur }, `Movida a ${whenText(slot.day, today)} · ${fmtMin(slot.at)}`);
  };
  return (
    <>
      <p className="md-when"><b>{it.text || '(sin título)'}</b><br />ahora: {whenText(it.day, today)}{it.day !== 'later' ? ` · ${timeLabel(it).toLowerCase()}` : ''}</p>
      <WhenPicker plan={plan} item={it} today={today} choice={choice} onChoice={setChoice} time={time} onTime={setTime} />
      <button type="button" className="md-btn primary" onClick={confirm}>Reagendar</button>
      <button type="button" className="md-btn" onClick={onBack}>‹ Volver</button>
    </>
  );
}
