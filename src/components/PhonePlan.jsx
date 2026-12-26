import React, { useEffect, useRef, useState } from 'react';
import { placeFor } from '../lib/settle';
import { Check, ChevronLeft, ChevronRight, Plus, Grid3x3 } from 'lucide-react';
import { PlanTabs } from './PlanTabs';
import { AREA_COLORS, isoOf, addDays, fromIso, fmtMin, dayLabel, hidesDone, toggleHideDone, uid, completePastClasses, isClass } from '../lib/areaPlan';
import { deadlinesOn } from '../lib/school';
import { DeadlineStrip } from './DeadlineStrip';
import './PhonePlan.css';

// Board, week and month made for a thumb: one area per screen on the board; on the calendars a small overview on top and the
// chosen day as a list below. The full grids are one tap away.
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
const slot = (i) => `${i.day}${String(typeof i.at === 'number' ? i.at : 99999).padStart(5, '0')}`;
const sorted = (list) => list.slice().sort((a, b) => slot(a).localeCompare(slot(b)));
const mondayOf = (iso) => addDays(iso, -((fromIso(iso).getDay() + 6) % 7));

function usePlan(raw) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  return { plan: completePastClasses(raw, now), today: isoOf(now) };
}

function Row({ item, color, area, onToggle, onOpen, showDay }) {
  return (
    <li className={item.done ? 'done' : ''} style={{ '--c': color }}>
      <button type="button" role="checkbox" aria-checked={!!item.done} aria-label={`${item.done ? 'Marcar pendiente' : 'Marcar hecho'}: ${item.text}`} className="pp-check" onClick={onToggle}><Check size={15} /></button>
      <button type="button" className="pp-text" onClick={onOpen}>
        <span>{item.text}</span>
        <small>{showDay && ISO.test(item.day || '') ? `${dayLabel(item.day)} · ` : ''}{typeof item.at === 'number' ? fmtMin(item.at) : 'sin hora'}{area ? ` · ${area}` : ''}{isClass(item) ? ' · clase' : ''}</small>
      </button>
    </li>
  );
}

const toggler = (onChange) => (it) => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === it.id ? { ...i, done: !it.done } : i)) }));

function Head({ tab, onTabChange, onGrid }) {
  return (
    <div className="pp-head">
      <PlanTabs value={tab} onChange={onTabChange} />
      {onGrid && <button type="button" className="pp-grid" onClick={onGrid}><Grid3x3 size={14} /> Ver la rejilla</button>}
    </div>
  );
}

function AreaPage({ plan, area, today, onChange, onOpenDay }) {
  const [text, setText] = useState('');
  const [time, setTime] = useState('');
  const hide = hidesDone(plan);
  const mine = plan.items.filter((i) => i.area === area.id);
  const show = (list) => list.filter((i) => !(hide && i.done));
  const groups = [
    ['Hoy', show(sorted(mine.filter((i) => i.day === today))), false],
    ['Atrasadas', sorted(mine.filter((i) => !i.done && ISO.test(i.day || '') && i.day < today)), true],
    ['Lo que viene', sorted(mine.filter((i) => !i.done && ISO.test(i.day || '') && i.day > today)).slice(0, 8), true],
    ['Sin fecha', mine.filter((i) => !i.done && i.day === 'later'), false] // empty once the engine has placed them
  ];
  const toggle = toggler(onChange);
  const add = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const m = /^(\d{2}):(\d{2})$/.exec(time);
    const draft = { id: uid(), area: area.id, text: t, done: false };
    const slot = placeFor(plan, draft, [today], m ? Number(m[1]) * 60 + Number(m[2]) : undefined);
    onChange((p) => ({ ...p, items: [...p.items, { ...draft, day: slot.day, at: slot.at, dur: slot.dur }] }));
    setText(''); setTime('');
  };
  return (
    <section className="pp-page" data-area={area.id} style={{ '--c': colorOf(area) }} aria-label={area.name}>
      <h2><i />{area.name}<small>{mine.filter((i) => !i.done).length} abiertas</small></h2>
      <form className="pp-add" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Añadir para hoy…" aria-label={`Añadir en ${area.name}`} enterKeyHint="done" />
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Hora (opcional)" />
        <button type="submit" disabled={!text.trim()} aria-label="Añadir"><Plus size={18} /></button>
      </form>
      {groups.every((g) => !g[1].length) && <p className="pp-empty">Nada pendiente aquí.</p>}
      {groups.map(([title, list, showDay]) => (list.length ? (
        <div key={title}>
          <h3>{title} · {list.length}</h3>
          <ul>{list.map((i) => <Row key={i.id} item={i} color={colorOf(area)} showDay={showDay} onToggle={() => toggle(i)} onOpen={() => ISO.test(i.day) && onOpenDay(i.day)} />)}</ul>
        </div>
      ) : null))}
    </section>
  );
}

export function PhoneBoard({ plan: raw, onChange, tab, onTabChange, onOpenDay, onGrid, initialArea }) {
  const { plan, today } = usePlan(raw);
  const start = Math.max(0, plan.areas.findIndex((a) => a.id === initialArea));
  const [at, setAt] = useState(start);
  const pager = useRef(null);
  const chips = useRef(null);
  const go = (i) => pager.current.scrollTo({ left: i * pager.current.clientWidth, behavior: 'smooth' });
  const scrolled = () => { const el = pager.current; const i = Math.round(el.scrollLeft / el.clientWidth); if (i !== at) setAt(i); };
  // coming from a card, the pager starts on that area (no animation)
  useEffect(() => { if (start > 0 && pager.current) pager.current.scrollTo({ left: start * pager.current.clientWidth }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const row = chips.current; const chip = row && row.children[at];
    if (chip) row.scrollTo({ left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  }, [at]);
  return (
    <div className="pp pp-board">
      <Head tab={tab} onTabChange={onTabChange} onGrid={onGrid} />
      <div className="pp-chips" ref={chips} role="tablist" aria-label="Áreas">
        {plan.areas.map((a, i) => <button type="button" role="tab" key={a.id} aria-selected={at === i} style={{ '--c': colorOf(a) }} onClick={() => go(i)}><i />{a.name}</button>)}
      </div>
      <div className="pp-pager" ref={pager} onScroll={scrolled}>
        {plan.areas.map((a) => <AreaPage key={a.id} plan={plan} area={a} today={today} onChange={onChange} onOpenDay={onOpenDay} />)}
      </div>
    </div>
  );
}

// mode 'week': areas by days as coloured bars. mode 'month': a calendar with one dot per area that has something.
export function PhoneCalendar({ plan: raw, onChange, mode, onTabChange, onOpenDay, onGrid }) {
  const { plan, today } = usePlan(raw);
  const [day, setDay] = useState(today);
  const week = mode === 'week';
  const [past, setPast] = useState(false); // in this week the list starts at today
  const hide = hidesDone(plan);
  const byDay = (d) => sorted(plan.items.filter((i) => i.day === d));
  const areaOf = (id) => plan.areas.find((a) => a.id === id) || plan.areas[0];
  const monday = mondayOf(day);
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k));
  const first = `${day.slice(0, 7)}-01`;
  const grid = Array.from({ length: 42 }, (_, k) => addDays(mondayOf(first), k));
  const cells = grid.slice(35).some((d) => d.slice(0, 7) === day.slice(0, 7)) ? grid : grid.slice(0, 35);
  const shiftMonth = (n) => { const d = fromIso(first); d.setMonth(d.getMonth() + n); const iso = isoOf(d); setDay(iso.slice(0, 7) === today.slice(0, 7) ? today : iso); };
  const list = byDay(day);
  const shown = list.filter((i) => !(hide && i.done));
  // tapping a day of the week overview brings its list up
  const pick = (d) => {
    setDay(d);
    if (d < today) setPast(true);
    setTimeout(() => { const el = document.getElementById(`pp-${d}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  };
  const title = week ? `${dayLabel(days[0])} – ${dayLabel(days[6])}` : `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
  const toggle = toggler(onChange);
  return (
    <div className="pp pp-cal">
      <Head tab={mode} onTabChange={onTabChange} onGrid={onGrid} />
      <div className="pp-nav">
        <button type="button" aria-label="Anterior" onClick={() => (week ? setDay(addDays(day, -7)) : shiftMonth(-1))}><ChevronLeft size={18} /></button>
        <button type="button" className="pp-title" onClick={() => setDay(today)} title="Volver a hoy">{title}</button>
        <button type="button" aria-label="Siguiente" onClick={() => (week ? setDay(addDays(day, 7)) : shiftMonth(1))}><ChevronRight size={18} /></button>
      </div>

      {week ? (
        <div className="pp-week">
          <div className="pp-wrow head"><span />{days.map((d, k) => <button type="button" key={d} aria-pressed={d === day} className={d === today ? 'today' : ''} onClick={() => pick(d)}>{LETTERS[k]}<b>{Number(d.slice(8))}</b></button>)}</div>
          {plan.areas.map((a) => (
            <div className="pp-wrow" key={a.id} style={{ '--c': colorOf(a) }}>
              <span>{a.name}</span>
              {days.map((d) => <button type="button" key={d} className={d === day ? 'sel' : ''} aria-label={`${a.name}, ${dayLabel(d)}`} onClick={() => pick(d)}>{byDay(d).filter((i) => i.area === a.id).map((i) => <i key={i.id} className={`${i.done ? 'done' : ''}${isClass(i) ? ' cls' : ''}`} />)}</button>)}
            </div>
          ))}
        </div>
      ) : (
        <div className="pp-month">
          {LETTERS.map((l) => <em key={l}>{l}</em>)}
          {cells.map((d) => {
            const dots = [...new Set(byDay(d).filter((i) => !i.done).map((i) => i.area))];
            const dl = deadlinesOn(plan, d);
            return (
              <button type="button" key={d} aria-pressed={d === day} aria-label={`${dayLabel(d)}: ${byDay(d).length} bloques`} className={`${d.slice(0, 7) !== day.slice(0, 7) ? 'out' : ''}${d === today ? ' today' : ''}`} onClick={() => setDay(d)}>
                {Number(d.slice(8))}
                <span>{dl.length > 0 && <i title={dl.map((x) => x.course.name).join(', ')} style={{ background: dl.some((x) => x.deadline.kind === 'exam') ? '#ef4444' : '#f59e0b' }} />}{dots.slice(0, dl.length ? 3 : 4).map((id) => <i key={id} style={{ background: colorOf(areaOf(id)) }} />)}</span>
              </button>
            );
          })}
        </div>
      )}

      {week ? (
        <div className="pp-daylist">
          {days.includes(today) && days[0] < today && <button type="button" className="pp-showdone" onClick={() => setPast(!past)}>{past ? 'Ocultar los días anteriores' : 'Ver los días anteriores'}</button>}
          {days.filter((d) => past || !days.includes(today) || d >= today).map((d) => {
            const all = byDay(d);
            const rows = all.filter((i) => !(hide && i.done));
            return (
              <section key={d} id={`pp-${d}`} className={d === day ? 'sel' : ''}>
                <div className="pp-dayhead"><h3>{d === today ? 'Hoy · ' : ''}{dayLabel(d)} · {all.length}</h3><button type="button" onClick={() => onOpenDay(d)}>Abrir el día →</button></div>
                <DeadlineStrip plan={plan} days={[d]} withDay={false} />
                {rows.length === 0 && <p className="pp-empty">{all.length ? 'Todo hecho ✓' : 'Libre.'}</p>}
                <ul>{rows.map((i) => <Row key={i.id} item={i} color={colorOf(areaOf(i.area))} area={areaOf(i.area).name} onToggle={() => toggle(i)} onOpen={() => onOpenDay(d)} />)}</ul>
              </section>
            );
          })}
          {hide && days.some((d) => byDay(d).some((i) => i.done)) && <button type="button" className="pp-showdone" onClick={() => onChange(toggleHideDone)}>Mostrar las hechas</button>}
        </div>
      ) : (
        <div className="pp-daylist">
          <div className="pp-dayhead"><h3>{day === today ? 'Hoy · ' : ''}{dayLabel(day)} · {list.length}</h3><button type="button" onClick={() => onOpenDay(day)}>Abrir el día →</button></div>
          <DeadlineStrip plan={plan} days={[day]} withDay={false} />
          {shown.length === 0 && deadlinesOn(plan, day).length === 0 && <p className="pp-empty">{list.length ? 'Todo hecho ✓' : 'Nada este día.'}</p>}
          <ul>{shown.map((i) => <Row key={i.id} item={i} color={colorOf(areaOf(i.area))} area={areaOf(i.area).name} onToggle={() => toggle(i)} onOpen={() => onOpenDay(day)} />)}</ul>
          {list.length > shown.length && <button type="button" className="pp-showdone" onClick={() => onChange(toggleHideDone)}>Mostrar {list.length - shown.length} hechas</button>}
        </div>
      )}
    </div>
  );
}
