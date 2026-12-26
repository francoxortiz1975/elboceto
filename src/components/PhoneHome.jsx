import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, X } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './PhoneHome.css';
import { useNow, useTempo, hhmm, USAGE_URL, TEMPO_URL } from './MandoWidgets';
import { Card } from './Card';
import { NowStrip } from './NowStrip';
import { TodayActions, GroceryCard } from './TodayActions';
import { SavingsPanel } from './SavingsPanel';
import { GoalRing } from './GoalRing';
import { WeekGlance } from './WeekGlance';
import { HomeDay } from './HomeDay';
import { isBackstage } from './MobileDayView';
import { GoalTimeline } from './GoalTimeline';
import { AreaGoals } from './AreaGoals';
import { SHOW_GOALS } from '../lib/nav';
import { AREA_COLORS, isoOf, fmtMin, dayLabel, hidesDone, toggleHideDone, uid } from '../lib/areaPlan';
import { WhenPicker, slotFor } from './WhenPicker';
import { addInbox, inboxOf } from '../lib/inbox';
import { mapNodes, todayBlocks, sleepLeft, ringPositions } from '../lib/mando';
import { consistency } from '../lib/goalSystems';
import { macOf, resetDate, untilReset } from '../lib/macStatus';
import { possibleColors, tempoCost } from '../lib/tempo';
import { TempoWindow } from './TempoWindow';
import { nextRun, runs } from '../lib/irisControl';
import { hasFinance, totals, monthKey, monthLabel } from '../lib/finance';

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const eur = (n) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(Math.round(n))} €`;
const when = (i, today) => `${i.day === today ? 'hoy' : dayLabel(i.day)}${typeof i.at === 'number' ? ` ${fmtMin(i.at)}` : ''}`;

// A panel that comes up from the bottom. On <body>, so it sits over the header and the dock.
export function Sheet({ title, color, note, onClose, children }) {
  return createPortal(
    <div className="nx-root mo-root nx-themed ph-back" onClick={onClose}>
      <div className="ph-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
        <div className="ph-sheethead"><h2 style={color ? { color } : undefined}>{title}</h2>{note && <span className="mo-mu">{note}</span>}<button type="button" className="ph-x" aria-label="Cerrar" onClick={onClose}><X size={18} /></button></div>
        {children}
      </div>
    </div>,
    document.body
  );
}

// Adding from anywhere: what, which area and when. Without an hour the engine places it; or it can wait in the Inbox.
const LAST_AREA = 'el_boceto_mobile_day_last_area';
export function Capture({ plan, onChange, onClose, onOpenInbox }) {
  const today = isoOf(new Date());
  const [text, setText] = useState('');
  const [area, setArea] = useState(() => { const id = localStorage.getItem(LAST_AREA); return plan.areas.some((a) => a.id === id) ? id : (plan.areas[0] || {}).id; });
  const [choice, setChoice] = useState({ id: 'today' });
  const [time, setTime] = useState('');
  const [done, setDone] = useState('');
  const [draftId, setDraftId] = useState(uid);
  const draft = { id: draftId, area, text: text.trim() || 'Nueva tarea', done: false };
  const reset = (note) => { setText(''); setTime(''); setDraftId(uid()); setDone(note); };
  const add = (e) => {
    e.preventDefault();
    if (!text.trim() || !area) return;
    const slot = slotFor(plan, draft, today, choice, time);
    onChange((p) => ({ ...p, items: [...p.items, { ...draft, day: slot.day, at: slot.at, dur: slot.dur }] }));
    try { localStorage.setItem(LAST_AREA, area); } catch { /* storage unavailable */ }
    reset(`Agendada: ${dayLabel(slot.day)} ${fmtMin(slot.at)} ✓`);
  };
  const toInbox = () => { if (!text.trim()) return; onChange((p) => addInbox(p, text)); reset('Guardada en el Inbox ✓'); };
  return (
    <Sheet title="Añadir" note={done} onClose={onClose}>
      <form className="ph-add-form" onSubmit={add}>
        <input className="mo-in" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="¿Qué hay que hacer?" aria-label="Tarea nueva" maxLength={300} enterKeyHint="send" />
        <div className="wp-areas" role="group" aria-label="Área">
          {plan.areas.map((a) => <button type="button" key={a.id} style={{ '--c': AREA_COLORS[a.c % AREA_COLORS.length] }} aria-pressed={area === a.id} onClick={() => setArea(a.id)}><i />{a.name}</button>)}
        </div>
        <WhenPicker plan={plan} item={draft} today={today} choice={choice} onChoice={setChoice} time={time} onTime={setTime} />
        <button type="submit" className="mo-btn go ph-wide" disabled={!text.trim()}>Añadir</button>
        <button type="button" className="mo-btn ph-wide" disabled={!text.trim()} onClick={toInbox}>Solo anotar en el Inbox</button>
      </form>
      <button type="button" className="mo-btn ph-wide" onClick={onOpenInbox}>Abrir el Inbox ({inboxOf(plan).length})</button>
    </Sheet>
  );
}

function Strip({ plan, now }) {
  const mac = macOf(plan);
  const tempo = useTempo(now);
  const [week, setWeek] = useState(false);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const maybe = possibleColors(next);
  const tomorrow = (tempo && tempo.tomorrow) || (maybe.length === 1 ? maybe[0] : null);
  const use = (label, d) => {
    const reset = d ? resetDate(d.reset, now) : null;
    const pct = d && reset && reset > now ? d.pct : null;
    return <a className="ph-c" href={USAGE_URL} target="_blank" rel="noopener noreferrer"><small>{label}</small><strong>{pct === null ? '—' : `${pct}%`}</strong>{pct !== null && <small>{untilReset(reset, now)}</small>}<i><u style={{ width: `${pct || 0}%`, background: pct >= 85 ? 'var(--mo-red)' : pct >= 60 ? 'var(--mo-or)' : 'var(--mo-cy)' }} /></i></a>;
  };
  const day = (label, color, empty) => <a className="ph-c" href={TEMPO_URL} onClick={(e) => { e.preventDefault(); setWeek(true); }}><small>{label}</small><strong className="cap">{color || empty}</strong><i className={color || ''} /></a>;
  const usage = mac && mac.usage;
  return (
    <>
    <div className="ph-strip">
      {use('Claude 5 h', usage && usage.session)}
      {use('Semana', usage && usage.week)}
      {day('Tempo', tempo && tempo.today, tempo === undefined ? '…' : 'sin dato')}
      {day('Mañana', tomorrow, tempo === undefined ? '…' : 'pronto')}
    </div>
    <div className="ph-prices" onClick={() => setWeek(true)} style={{ cursor: 'pointer' }}>
      {['azul', 'blanco', 'rojo'].map((c) => <span key={c} className={c}><b>{c === 'azul' ? 'azul · base' : c}</b>día {tempoCost(c).day}<br />noche {tempoCost(c).night}</span>)}
    </div>
    <button type="button" className="tw-open" onClick={() => setWeek(true)}>Tempo: pronóstico de la semana</button>
    {week && <TempoWindow now={now} left={tempo && tempo.left} log={plan.tempoLog} onClose={() => setWeek(false)} />}
    </>
  );
}

// Home on the phone: the state of things on top, the map of areas, today, the week, the objectives over time.
export function PhoneHome({ plan, onChange, onGo }) {
  const now = useNow(30000);
  const today = isoOf(now);
  const [picked, setPicked] = useState(null);
  const nodes = useMemo(() => mapNodes(plan, now), [plan, now]);
  const day = useMemo(() => todayBlocks(plan, now), [plan, now]);
  const sel = nodes.find((n) => n.id === picked) || null;
  const progress = consistency(plan, today);
  const sleep = sleepLeft(now);
  const pos = ringPositions(nodes.length);
  const color = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
  const hide = hidesDone(plan);
  const own = day.list.filter((i) => !isBackstage(i)); // what is counted: the person's own
  const pending = day.list.filter((i) => !(hide && i.done));
  const next = nextRun(plan);
  const unclosed = runs(plan).filter((r) => r.kind === 'open').length;
  const fin = hasFinance(plan) ? totals(plan, monthKey()) : null;
  const openArea = (n) => { if (n.href.startsWith('/?')) { setPicked(null); onGo('board'); } else window.location.href = n.href; };

  return (
    <div className="nx-root mo-root nx-themed embed">
      <div className="mo-hud ph">
        <header className="ph-head">
          <div><div className="mo-mu">{DOW[now.getDay()]} {now.getDate()} de {MON[now.getMonth()]}</div><h1>Inicio</h1></div>
          <div className="ph-time"><span className="mo-clock">{hhmm(now)}</span>{sleep && <span className={`mo-sleep${sleep.total < 240 ? ' low' : sleep.total < 360 ? ' mid' : ''}`}>si duermes ya: <b>{sleep.text}</b></span>}</div>
        </header>

        <Strip plan={plan} now={now} />

        <NowStrip plan={plan} now={now} onChange={onChange} />

        <div className="ph-map">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{nodes.map((n, i) => <line key={n.id} x1="50" y1="50" x2={pos[i].x} y2={pos[i].y} stroke={color(n.area)} vectorEffect="non-scaling-stroke" />)}</svg>
          <button type="button" className="ph-core" aria-label={`Constancia de esta semana: ${progress.pct}%. Abrir los objetivos`} onClick={() => window.location.assign('/objetivos')}><GoalRing progress={progress} /><strong>{progress.pct}%</strong></button>
          {nodes.map((n, i) => (
            <button type="button" key={n.id} className="ph-node" style={{ '--c': color(n.area), left: `${pos[i].x}%`, top: `${pos[i].y}%` }} onClick={() => setPicked(n.id)} aria-label={`${n.name}: ${n.open} abiertas`}>
              <b>{n.open}</b><span>{n.name}</span>
            </button>
          ))}
        </div>

        <Card href="/?view=planner&tab=day" onOpen={() => onGo('day')} title={`Hoy · ${own.filter((i) => i.done).length} de ${own.length}`}>
          {day.classes > 0 && <div className="mo-classes mo-mu mo-mono">{day.classes} {day.classes === 1 ? 'clase' : 'clases'}{day.classSpan ? ` · ${fmtMin(day.classSpan[0])}–${fmtMin(day.classSpan[1])}` : ''}</div>}
          {pending.length === 0 && <div className="mo-mu">{day.list.length ? 'Todo hecho ✓' : 'Nada para hoy fuera de clase.'}</div>}
          <HomeDay plan={plan} onChange={onChange} list={day.list} current={day.current} today={today} hide={hide} />
          <div className="ph-row">
            <button type="button" className="mo-btn" onClick={() => onChange(toggleHideDone)}>{hide ? 'Mostrar hechas' : 'Ocultar hechas'}</button>
          </div>
        </Card>

        {SHOW_GOALS && <TodayActions plan={plan} today={today} onChange={onChange} />}
        <WeekGlance plan={plan} now={now} onOpen={() => onGo('week')} />
        {SHOW_GOALS && <GoalTimeline plan={plan} now={now} onChange={onChange} />}

        <button type="button" className="mo-w ph-link" onClick={() => onGo('iris')}>
          <span><span className="mo-h">IRIS</span><span>{next ? `Siguiente: ${(next.item.dev && next.item.dev.code) || next.item.text}` : 'Nada en cola'}</span><small className="mo-mu">{next ? when(next.item, today) : ''}{unclosed ? `${next ? ' · ' : ''}${unclosed} sin cerrar` : ''}</small></span>
          <ChevronRight size={18} />
        </button>
        {fin && (
          <a className="mo-w ph-link" href="/finanzas">
            <span><span className="mo-h">{monthLabel(monthKey())}</span><span>{fin.left < 0 ? 'Te faltan' : 'Te quedan'} {eur(Math.abs(fin.left))}</span></span>
            <ChevronRight size={18} />
          </a>
        )}
        <GroceryCard plan={plan} today={today} />
        <Card href="/finanzas" title="Ahorro total">
          <SavingsPanel plan={plan} onChange={onChange} compact />
        </Card>
        <button type="button" className="mo-w ph-link" onClick={() => onGo('inbox')}>
          <span><span className="mo-h">Inbox</span><span>{inboxOf(plan).length ? `${inboxOf(plan).length} sin clasificar` : 'Nada sin clasificar'}</span></span>
          <ChevronRight size={18} />
        </button>
      </div>

      {sel && (
        <Sheet title={sel.name} color={color(sel.area)} note={`${sel.open} abiertas`} onClose={() => setPicked(null)}>
          {SHOW_GOALS && <><h3 className="ph-sub">Objetivos</h3>
          <AreaGoals key={sel.id} plan={plan} areaId={sel.id} areaName={sel.name} onChange={onChange} /></>}
          <h3 className="ph-sub">Lo que viene</h3>
          {sel.upcoming.length === 0 && <div className="mo-mu">Nada con fecha por delante.</div>}
          <ul className="mo-list" style={{ '--k': '108px' }}>{sel.upcoming.map((i) => <li key={i.id}><span className="mo-mu mo-mono">{when(i, today)}</span><span>{i.text}</span></li>)}</ul>
          <button type="button" className="mo-btn go ph-wide" onClick={() => openArea(sel)}>Abrir {sel.name}</button>
        </Sheet>
      )}
    </div>
  );
}
