import React, { useMemo, useState } from 'react';
import { Check, Palette, ChevronRight, Plus } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './DeskHome.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { AREA_COLORS, isoOf, durOf, fmtMin, dayLabel, hidesDone, toggleHideDone, completePastClasses } from '../lib/areaPlan';
import { addInbox, inboxSorted } from '../lib/inbox';
import { upcoming, daysText, hasSchool } from '../lib/school';
import { hasFinance, totals, monthKey, monthLabel } from '../lib/finance';
import { medilyftArea, sumayArea, ticketsOverview, contentOverview } from '../lib/panels';

const eur = (n) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(Math.round(n))} €`;
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const Go = ({ href, children }) => <a className="dh-go" href={href}>{children} <ChevronRight size={14} /></a>;

// Home on the computer: today, the inbox, the next dates and one line of each area, each linking to its screen.
export function DeskHome({ plan: raw, onChange }) {
  const [edit, setEdit] = useState(false);
  const [note, setNote] = useState('');
  const now = new Date();
  const today = isoOf(now);
  const plan = useMemo(() => completePastClasses(raw, new Date()), [raw]); // shown only; nothing is saved from here
  const areas = Object.fromEntries(plan.areas.map((a) => [a.id, a]));
  const colorOf = (id) => AREA_COLORS[(areas[id] ? areas[id].c : 6) % AREA_COLORS.length];
  const hide = hidesDone(plan);
  const all = plan.items.filter((i) => i.day === today).sort((a, b) => (typeof a.at === 'number' ? a.at : 1e4) - (typeof b.at === 'number' ? b.at : 1e4));
  const shown = all.filter((i) => !(hide && i.done));
  const done = all.filter((i) => i.done).length;
  const inbox = inboxSorted(plan);
  const dates = hasSchool(plan) ? upcoming(plan, today).slice(0, 5) : [];
  const fin = hasFinance(plan) ? totals(plan, monthKey()) : null;
  const ml = medilyftArea(plan); const sm = sumayArea(plan);
  const tk = ml ? ticketsOverview(plan, ml.id) : null;
  const ct = sm ? contentOverview(plan, today, sm.id) : null;
  const toggle = (it) => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === it.id ? { ...i, done: !i.done } : i)) }));
  const capture = (e) => { e.preventDefault(); if (!note.trim()) return; onChange((p) => addInbox(p, note)); setNote(''); };

  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={edit}>
      <div className={`nx-root${edit ? ' nx-edit' : ''}`}><div className="nx-page dh-page">
        <div className="nx-top">
          <div>
            <div className="nx-eyebrow">{DOW[now.getDay()]} {now.getDate()} de {MON[now.getMonth()]}</div>
            <h1 className="nx-h1">Inicio</h1>
          </div>
          <button type="button" className="nx-iconbtn" aria-pressed={edit} aria-label="Cambiar colores" title="Cambiar colores" onClick={() => setEdit((v) => !v)}><Palette /></button>
        </div>

        <Widget id="home.today" def="azul" tint name="Hoy">
          <div className="nx-head"><div className="nx-title">Hoy</div><span className="nx-sub">{all.length ? `${done} de ${all.length} hechas` : 'sin tareas'}</span></div>
          {shown.length === 0 && <p className="dh-empty">{all.length ? 'Todo hecho ✓' : 'Nada para hoy.'}</p>}
          <ul className="dh-list">
            {shown.map((i) => (
              <li key={i.id} className={i.done ? 'done' : ''}>
                <button type="button" role="checkbox" aria-checked={i.done} aria-label={`${i.done ? 'Marcar pendiente' : 'Marcar hecho'}: ${i.text}`} className="dh-check" onClick={() => toggle(i)}><Check size={14} /></button>
                <i className="dh-dot" style={{ background: colorOf(i.area) }} />
                <span className="dh-text">{i.text}<small>{typeof i.at === 'number' ? `${fmtMin(i.at)}–${fmtMin(i.at + durOf(i))}` : 'sin hora'} · {areas[i.area] ? areas[i.area].name : ''}</small></span>
              </li>
            ))}
          </ul>
          <div className="dh-foot">
            <button type="button" className="dh-link" onClick={() => onChange(toggleHideDone)}>{hide ? 'Mostrar hechas' : 'Ocultar hechas'}</button>
            <Go href="/?view=planner&tab=day">Abrir el día</Go>
          </div>
        </Widget>

        <Widget id="home.inbox" def="plata" name="Inbox">
          <div className="nx-head"><div className="nx-title">Inbox</div><span className="nx-sub">{inbox.length}</span></div>
          <form className="dh-capture" onSubmit={capture}>
            <input className="nx-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anota lo que sea…" aria-label="Anotar en el Inbox" maxLength={300} />
            <button type="submit" className="nx-iconbtn" aria-label="Guardar en el Inbox"><Plus /></button>
          </form>
          <ul className="dh-list">
            {inbox.slice(0, 6).map((n) => <li key={n.id}><span className="dh-text full">{n.text}</span></li>)}
          </ul>
          {inbox.length === 0 && <p className="dh-empty">Nada sin clasificar.</p>}
          <p className="nx-note" style={{ padding: 0 }}>Se clasifican en el celular, o pidiéndoselo a IRIS.</p>
        </Widget>

        <Widget id="home.dates" def="rojo" name="Próximas fechas">
          <div className="nx-head"><div className="nx-title">Próximas fechas</div></div>
          {dates.length === 0 && <p className="dh-empty">Sin fechas por delante.</p>}
          <ul className="dh-list">
            {dates.map(({ course, deadline, days }) => (
              <li key={deadline.id}><span className={`dh-days${days <= 7 ? ' soon' : ''}`}>{days === 0 ? 'hoy' : `${days}d`}</span><span className="dh-text">{deadline.label}<small>{course.name} · {dayLabel(deadline.date)} · {daysText(days)}</small></span></li>
            ))}
          </ul>
          <div className="dh-foot"><span /><Go href="/school">Abrir School</Go></div>
        </Widget>

        <Widget id="home.fin" def="verde" tint name="Finanzas">
          <div className="nx-eyebrow">{monthLabel(monthKey())}</div>
          <div className="dh-big">{fin ? <>Te queda <span className={fin.left >= 0 ? 'nx-pos' : 'nx-neg'}>{fin.left < 0 ? '−' : ''}{eur(Math.abs(fin.left))}</span></> : 'Sin presupuesto'}</div>
          {fin && <div className="nx-sub">Ingresos {eur(fin.income)} · gastos {eur(fin.spend)}</div>}
          <div className="dh-foot"><span /><Go href="/finanzas">Abrir Finanzas</Go></div>
        </Widget>

        {tk && (
          <Widget id="home.ml" def="naranja" tint name="MediLyft">
            <div className="nx-eyebrow">MediLyft</div>
            <div className="dh-big">{tk.counts.attention ? `${tk.counts.attention} ${tk.counts.attention === 1 ? 'espera' : 'esperan'} por ti` : 'Nada espera por ti'}</div>
            <div className="nx-sub">{tk.counts.active} en curso · {tk.counts.pending} pendientes · {tk.counts.closed} cerrados</div>
            <div className="dh-foot"><a className="dh-link" href="/tickets">Consola de tickets</a><Go href="/medilyft">Abrir panel</Go></div>
          </Widget>
        )}
        {ct && (
          <Widget id="home.sm" def="violeta" tint name="Sumay">
            <div className="nx-eyebrow">Sumay</div>
            <div className="dh-big">{ct.weekTotal ? `${ct.weekPosted} de ${ct.weekTotal} esta semana` : 'Nada esta semana'}</div>
            <div className="nx-sub">{ct.overdue.length} retrasadas · {ct.pending} por publicar</div>
            <div className="dh-foot"><span /><Go href="/sumay">Abrir panel</Go></div>
          </Widget>
        )}
      </div></div>
    </WidgetProvider>
  );
}
