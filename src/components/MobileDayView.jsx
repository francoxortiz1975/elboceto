import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AREA_COLORS, BANDS, DAY_FROM, DAY_TO, SNAP,
  hidesDone, toggleHideDone, uid, isoOf, fromIso, addDays, dayLabel, fmtMin, durLabel, durOf, completePastClasses, daysBetween
} from '../lib/areaPlan';
import { openReel } from '../lib/contentPlan';
import { getScheduler, kindDur } from '../lib/scheduler/config';
import { PlanTabs } from './PlanTabs';
import './MobileDayView.css';

// The day as a phone wants it: the areas as a bar, a checklist below, and nothing that moves or creates by
// accident. Taps only check things off; moving, editing and deleting live in a sheet opened on purpose with "⋯";
// adding is the "+" button. Nothing here listens for drags on the blocks, so scrolling can never grab one.
// It reads and writes the same plan as every other tab (onChange gets an updater function).

const STORAGE_KEY_FILTER = 'el_boceto_mobile_day_filter_v1';
const BAND_START = { am: 8 * 60, pm: 13 * 60, ev: 19 * 60 };
const DURATIONS = [15, 30, 45, 60, 90, 120, 180];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DOW_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const SWIPE_MIN_PX = 72; // a day swipe is deliberate: long, mostly horizontal and quick
const SWIPE_RATIO = 2.2;
const SWIPE_MAX_MS = 700;

const sortKey = (it) => (it.urgent && !it.done ? -1 : typeof it.at === 'number' ? it.at : BAND_START[it.at] ?? 24 * 60 + 1); // urgent first
const clampAt = (m) => Math.max(DAY_FROM, Math.min(DAY_TO - SNAP, Math.round(m / SNAP) * SNAP));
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

// Next date strictly after `iso` that falls on weekday `dow` (0 = Sunday).
function nextDow(iso, dow) {
  let d = addDays(iso, 1);
  while (fromIso(d).getDay() !== dow) d = addDays(d, 1);
  return d;
}
// "hoy dom 29 nov", "mañana lun 30 nov", "sáb 5 dic", "sin fecha"
function whenText(iso, today) {
  if (iso === 'later') return 'sin fecha';
  const n = daysBetween(today, iso);
  if (n === 0) return `hoy ${dayLabel(iso)}`;
  if (n === 1) return `mañana ${dayLabel(iso)}`;
  return dayLabel(iso);
}
const slotOf = (it) => {
  if (typeof it.at === 'number') return { kind: 'time', min: it.at };
  if (BANDS.some((b) => b.id === it.at)) return { kind: 'band', id: it.at };
  return { kind: 'any' };
};
const sameSlot = (a, b) => a.kind === b.kind && a.min === b.min && a.id === b.id;
function slotText(slot, dur) {
  if (slot.kind === 'time') return `${fmtMin(slot.min)}–${fmtMin(slot.min + dur)}`;
  if (slot.kind === 'band') return BANDS.find((b) => b.id === slot.id).label.toLowerCase();
  return 'sin hora';
}

const LockIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" className="md-lock">
    <rect x="2" y="5.2" width="8" height="5.6" rx="1" fill="currentColor" />
    <path d="M3.8 5.2V3.8a2.2 2.2 0 0 1 4.4 0v1.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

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

  const inFilter = (it) => !activeFilter || it.area === activeFilter;
  const visible = (it) => !(hide && it.done && !recent.has(it.id));
  const everyOne = [...overdue.filter(inFilter), ...dayItems.filter(inFilter)]; // the counts include the ones that are hidden
  const shownOverdue = overdue.filter(inFilter).filter(visible);
  const shownDay = dayItems.filter(inFilter).filter(visible);
  const shown = [...shownOverdue, ...shownDay];
  const doneCount = everyOne.filter((it) => it.done).length;
  const hiddenDone = everyOne.filter((it) => it.done && !visible(it)).length;
  const pendingBy = (areaId) => [...overdue, ...dayItems].filter((it) => it.area === areaId && !it.done).length;
  const pendingAll = [...overdue, ...dayItems].filter((it) => !it.done).length;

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
    const cfg = getScheduler(plan);
    const day = viewDay < today ? today : viewDay;
    const timed = typeof at === 'number';
    const item = {
      id: uid(), area, text, done: false, day, at: timed ? at : 'any',
      ...(timed ? { dur: Math.min(kindDur(cfg, area, 'task') || 60, DAY_TO - at) } : {})
    };
    onChange((p) => ({ ...p, items: [...p.items, item] }));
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

  const renderRow = (it, { showDay }) => {
    const area = areaById(it.area);
    const timed = typeof it.at === 'number';
    return (
      <li key={it.id} className={`md-row${it.done ? ' done' : ''}`} style={{ '--c': colorOf(area) }}>
        <button
          type="button" role="checkbox" aria-checked={it.done} className="md-chk"
          aria-label={`${it.done ? 'Marcar pendiente' : 'Marcar hecho'}: ${it.text || 'sin título'}`}
          onClick={() => toggleDone(it)}
        >
          <span className="md-box" aria-hidden="true" />
        </button>
        <button type="button" className="md-body" onClick={() => setSheet({ kind: 'item', id: it.id })} aria-label={`Abrir: ${it.text || 'sin título'}`}>
          <span className="md-time">{showDay ? `${dayLabel(it.day)} · ` : ''}{timeLabel(it)}{timed ? ` · ${durLabel(durOf(it))}` : ''}</span>
          <span className="md-title">{it.text || '(sin título)'}</span>
          <span className="md-area"><i />{area.name}{it.lock ? <LockIcon /> : null}{it.kind === 'meeting' ? ' · reunión' : ''}{it.reel ? ' · reel' : ''}</span>
        </button>
        <button type="button" className="md-more" aria-label="Opciones del bloque" onClick={() => setSheet({ kind: 'item', id: it.id })}>⋯</button>
      </li>
    );
  };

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
        className="md-list"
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
            <ul>{shownDay.map((it) => renderRow(it, { showDay: false }))}</ul>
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
          key={openItem.id} it={openItem} areas={areas} colorOf={colorOf} today={today} cfg={getScheduler(plan)}
          pendingOn={(iso) => plan.items.filter((i) => i.day === iso && !i.done && i.id !== openItem.id).length}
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
      <label className="md-lab" htmlFor="md-add-time">Hora (opcional)</label>
      <div className="md-row2">
        <input id="md-add-time" className="md-input" type="time" step={SNAP * 60} min="07:00" max="23:45" value={time} onChange={(e) => setTime(e.target.value)} />
        {time && <button type="button" className="md-btn" onClick={() => setTime('')}>Sin hora</button>}
      </div>
      <button type="button" className="md-btn primary" disabled={!text.trim() || !area} onClick={submit}>Añadir</button>
    </Sheet>
  );
}

function ItemSheet({ it, areas, colorOf, today, cfg, pendingOn, onPatch, onReschedule, onDelete, onClose }) {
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
        <MovePanel it={it} today={today} cfg={cfg} pendingOn={pendingOn} onBack={() => setView('main')} onConfirm={onReschedule} />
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

// Second step of the sheet: pick a day (shortcuts, any date or no date) and an hour, a band (mañana / tarde / noche) or no
// hour, then confirm. Nothing changes until the confirm button, so a stray tap here moves nothing.
function MovePanel({ it, today, cfg, pendingOn, onBack, onConfirm }) {
  const origSlot = slotOf(it);
  const kind = it.kind === 'meeting' ? 'meeting' : 'task';
  const origDur = typeof it.at === 'number' ? durOf(it) : (kindDur(cfg, it.area, kind) || 60);
  const [day, setDay] = useState(it.day);
  const [slot, setSlot] = useState(origSlot);
  const [dur, setDur] = useState(origDur);
  const picker = useRef(null);
  const later = day === 'later';
  const eff = later ? { kind: 'any' } : slot;
  const shortcuts = [
    ['Hoy', today],
    ['Mañana', addDays(today, 1)],
    ['Fin de semana', nextDow(today, 6)],
    ['Próxima semana', nextDow(today, 1)]
  ];
  const custom = !later && !shortcuts.some(([, iso]) => iso === day);
  const durChoices = DURATIONS.includes(dur) ? DURATIONS : [...DURATIONS, dur].sort((a, b) => a - b);

  const unchanged = day === it.day
    && sameSlot(eff, later ? { kind: 'any' } : origSlot)
    && (eff.kind !== 'time' || dur === origDur);
  const summary = `${whenText(day, today)}${later ? '' : ` · ${slotText(eff, dur)}`}`;
  const busy = !later ? pendingOn(day) : 0;

  const confirm = () => {
    if (unchanged) return;
    let patch;
    if (later) patch = { day: 'later', at: 'any', dur: undefined };
    else if (eff.kind === 'time') patch = { day, at: eff.min, dur: Math.min(dur, DAY_TO - eff.min) };
    else if (eff.kind === 'band') patch = { day, at: eff.id, dur: undefined };
    else patch = { day, at: 'any', dur: undefined };
    onConfirm(patch, `Movida a ${summary}`);
  };
  const openPicker = () => { const el = picker.current; if (!el) return; try { el.showPicker(); } catch { el.focus(); el.click(); } };

  return (
    <>
      <p className="md-when"><b>{it.text || '(sin título)'}</b><br />ahora: {whenText(it.day, today)}{it.day !== 'later' ? ` · ${timeLabel(it).toLowerCase()}` : ''}</p>

      <span className="md-lab">Día</span>
      <div className="md-grid" role="group" aria-label="Día">
        {shortcuts.map(([label, iso]) => (
          <button key={label} type="button" className="md-opt" aria-pressed={day === iso} onClick={() => setDay(iso)}>
            <b>{label}</b><small>{dayLabel(iso)}</small>
          </button>
        ))}
        <button type="button" className="md-opt" aria-pressed={later} onClick={() => setDay('later')}>
          <b>Sin fecha</b><small>más adelante</small>
        </button>
        <button type="button" className="md-opt" aria-pressed={custom} onClick={openPicker}>
          <b>Elegir fecha…</b><small>{custom ? dayLabel(day) : 'calendario'}</small>
        </button>
        <input
          ref={picker} type="date" className="md-datein" tabIndex={-1} aria-hidden="true" min={today}
          value={ISO.test(day || '') ? day : today}
          onChange={(e) => { if (ISO.test(e.target.value) && e.target.value >= today) setDay(e.target.value); }}
        />
      </div>

      {!later && (
        <>
          <span className="md-lab">Hora o franja</span>
          <div className="md-pick" role="group" aria-label="Franja">
            {BANDS.map((b) => (
              <button key={b.id} type="button" className="md-chip plain" aria-pressed={eff.kind === 'band' && eff.id === b.id} onClick={() => setSlot({ kind: 'band', id: b.id })}>
                {b.label} <small>{b.note}</small>
              </button>
            ))}
            <button type="button" className="md-chip plain" aria-pressed={eff.kind === 'any'} onClick={() => setSlot({ kind: 'any' })}>Sin hora</button>
          </div>
          <div className="md-row2">
            <input
              className="md-input" type="time" step={SNAP * 60} min="07:00" max="23:45" aria-label="Hora exacta"
              value={eff.kind === 'time' ? fmtMin(eff.min) : ''}
              onChange={(e) => { const m = toMin(e.target.value); if (m !== null) setSlot({ kind: 'time', min: clampAt(m) }); }}
            />
            {eff.kind === 'time' && (
              <select className="md-input" aria-label="Duración" value={dur} onChange={(e) => setDur(Number(e.target.value))}>
                {durChoices.map((d) => <option key={d} value={d}>{durLabel(d)}</option>)}
              </select>
            )}
          </div>
        </>
      )}

      {busy > 0 && <p className="md-note">Ese día ya tiene {busy} pendiente{busy === 1 ? '' : 's'}.</p>}
      <button type="button" className="md-btn primary" disabled={unchanged} onClick={confirm}>
        {unchanged ? 'Elige otro día u hora' : `Reagendar a ${summary}`}
      </button>
      <button type="button" className="md-btn" onClick={onBack}>‹ Volver</button>
    </>
  );
}
