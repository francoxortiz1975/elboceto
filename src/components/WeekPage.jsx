// /semana: the picture of one week (what got done per area, and where it sat on the calendar) and what the weeks teach.
import React, { useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './GoalPages.css';
import './WeekPage.css';
import { isoOf, addDays, dayLabel, fmtMin, durOf, AREA_COLORS } from '../lib/areaPlan';
import { weekOf, mondayOf, lessons } from '../lib/weekStats';

const PX = 0.55; // height of one minute in the calendar picture

export function WeekPage({ plan }) {
  const today = isoOf(new Date());
  const [monday, setMonday] = useState(() => mondayOf(today));
  const [sel, setSel] = useState(null);
  const week = weekOf(plan, monday, today);
  const learned = lessons(plan, today);
  const byId = Object.fromEntries(plan.areas.map((a) => [a.id, a]));
  const color = (id) => AREA_COLORS[(byId[id] ? byId[id].c : 6) % AREA_COLORS.length];
  const timed = week.items.filter((i) => typeof i.at === 'number');
  const from = Math.floor(Math.min(8 * 60, ...timed.map((i) => i.at)) / 60) * 60;
  const to = Math.ceil(Math.max(22 * 60, ...timed.map((i) => i.at + durOf(i))) / 60) * 60;
  const most = Math.max(1, ...week.areas.map((a) => a.done + a.open));
  const move = (n) => { setSel(null); setMonday(addDays(monday, 7 * n)); };
  const day = (d) => {
    // blocks that overlap share the column side by side
    const list = timed.filter((i) => i.day === d).sort((a, b) => a.at - b.at);
    const ends = [];
    const placed = list.map((i) => { let k = ends.findIndex((e) => e <= i.at); if (k < 0) k = ends.length; ends[k] = i.at + durOf(i); return [i, k]; });
    const lanes = Math.max(1, ends.length);
    return placed.map(([i, k]) => (
      <button type="button" key={i.id} className={`wk-block${i.done ? ' done' : ''}${sel === i.id ? ' sel' : ''}`} onClick={() => setSel(sel === i.id ? null : i.id)}
        aria-label={`${i.text}, ${dayLabel(d)} ${fmtMin(i.at)}, ${i.done ? 'hecha' : 'sin hacer'}`}
        style={{ '--c': color(i.area), top: (i.at - from) * PX, height: Math.max(8, durOf(i) * PX - 1), left: `${(k / lanes) * 100}%`, width: `${100 / lanes}%` }}>
        <span>{i.text}</span>
      </button>
    ));
  };
  const chosen = week.items.find((i) => i.id === sel);

  return (
    <div className="nx-root mo-root nx-themed"><div className="mo-hud mo-iris wk">
      <header className="mo-top">
        <a className="gp-back" href="/inicio"><ArrowLeft size={15} /> Inicio</a><h1>Semana</h1>
        <span className="wk-nav"><button type="button" className="mo-btn" aria-label="Semana anterior" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
          <span className="mo-mu">{dayLabel(week.monday)} – {dayLabel(week.sunday)}</span>
          <button type="button" className="mo-btn" aria-label="Semana siguiente" onClick={() => move(1)}><ChevronRight size={16} /></button></span>
      </header>

      <section className="mo-w wk-nums">
        <div><b>{week.done}</b><span>hechas{week.auto ? ` · ${week.auto} en auto` : ''}</span></div>
        <div><b>{Math.round(week.hours)} h</b><span>completadas</span></div>
        <div><b>{week.missed}</b><span>sin hacer</span></div>
        <div><b>{week.open}</b><span>por delante</span></div>
      </section>

      <section className="mo-w">
        <h2 className="mo-h">Por área</h2>
        {week.areas.length === 0 && <p className="mo-mu">Nada esta semana.</p>}
        {week.areas.map((a) => (
          <div className="wk-area" key={a.area.id}>
            <span>{a.area.name}</span>
            <i><u style={{ width: `${(a.done / most) * 100}%`, background: color(a.area.id) }} /><u style={{ width: `${(a.open / most) * 100}%`, background: color(a.area.id), opacity: 0.3 }} /></i>
            <em>{a.done}/{a.done + a.open} · {Math.round(a.hours)} h</em>
          </div>
        ))}
      </section>

      <section className="mo-w">
        <h2 className="mo-h">Horario</h2>
        <div className="wk-grid">
          <div className="wk-hours" style={{ height: (to - from) * PX }}>{Array.from({ length: (to - from) / 120 }, (_, k) => <span key={k} style={{ top: k * 120 * PX }}>{(from / 60 + k * 2)}h</span>)}</div>
          {Array.from({ length: 7 }, (_, k) => addDays(week.monday, k)).map((d, k) => (
            <div key={d} className="wk-col">
              <small className={d === today ? 'now' : ''}>{'LMXJVSD'[k]}</small>
              <div style={{ height: (to - from) * PX }}>{day(d)}</div>
            </div>
          ))}
        </div>
        <p className="mo-mu wk-pick">{chosen ? `${chosen.text} · ${byId[chosen.area] ? byId[chosen.area].name : '—'} · ${dayLabel(chosen.day)} ${fmtMin(chosen.at)} · ${chosen.done ? 'hecha' : 'sin hacer'}` : 'Lleno: hecho. Solo borde: sin hacer. Toca un bloque para verlo.'}</p>
      </section>

      <section className="mo-w">
        <h2 className="mo-h">Lo aprendido</h2>
        {learned.list.length === 0 && <p className="mo-mu">Aún no hay suficientes semanas.</p>}
        {learned.list.map((l) => <div className="wk-lesson" key={l.key}><b>{l.title}</b><span className="mo-mu">{l.detail}</span></div>)}
        <p className="mo-mu wk-pick">Son observaciones: ninguna cambia el motor sola.{learned.timed < 10 ? ` La hora real a la que marcas cada cosa se guarda desde ahora (${learned.timed} de 10 para empezar a compararla).` : ''}</p>
      </section>
    </div></div>
  );
}
