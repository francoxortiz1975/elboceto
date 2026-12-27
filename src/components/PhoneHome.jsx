import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './PhoneHome.css';
import { useNow, useTempo, USAGE_URL, TEMPO_URL } from './MandoWidgets';
import { Card } from './Card';
import { NowStrip } from './NowStrip';
import { WeekStrip } from './WeekStrip';
import { EvalStrip } from './EvalStrip';
import { WeekChecks } from './WeekChecks';
import { MoneyCard } from './MoneyCard';
import { ToolChips } from './ToolChips';
import { HomeDay } from './HomeDay';
import { isBackstage } from './MobileDayView';
import { AREA_COLORS, isoOf, fmtMin, dayLabel, uid } from '../lib/areaPlan';
import { WhenPicker, slotFor } from './WhenPicker';
import { addInbox, inboxOf } from '../lib/inbox';
import { todayBlocks } from '../lib/mando';
import { macOf, resetDate, untilReset } from '../lib/macStatus';
import { possibleColors } from '../lib/tempo';
import { TempoWindow } from './TempoWindow';
import { nextRun, runs } from '../lib/irisControl';
import { hasSchool } from '../lib/school';
import { medilyftArea, ticketsOverview } from '../lib/panels';

const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// A panel that comes up from the bottom. On <body>, so it sits over the header and the dock.
export function Sheet({ title, color, note, onClose, children }) {
  return createPortal(
    <div className="nx-root mo-root ph-back" onClick={onClose}>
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

// The two things to glance at on the phone: today's EDF Tempo colour (tap: the week) and the Claude limits (session · week).
function Glance({ plan, now }) {
  const mac = macOf(plan);
  const tempo = useTempo(now);
  const [week, setWeek] = useState(false);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const maybe = possibleColors(next);
  const tomorrow = (tempo && tempo.tomorrow) || (maybe.length === 1 ? maybe[0] : null);
  const usage = mac && mac.usage;
  const read = (d) => { const reset = d ? resetDate(d.reset, now) : null; return d && reset && reset > now ? { pct: d.pct, reset } : null; };
  const s = read(usage && usage.session);
  const w = read(usage && usage.week);
  const worst = Math.max(s ? s.pct : 0, w ? w.pct : 0);
  const stamp = mac && mac.t ? `lectura del ${new Date(mac.t).getDate()} ${MON[new Date(mac.t).getMonth()].slice(0, 3)}` : 'sin lectura';
  return (
    <>
    <div className="ph-strip two">
      <a className="ph-c" href={TEMPO_URL} onClick={(e) => { e.preventDefault(); setWeek(true); }}>
        <small>EDF Tempo</small>
        <strong className="cap">{(tempo && tempo.today) || (tempo === undefined ? '…' : 'sin dato')}</strong>
        <small>mañana: {tomorrow || (tempo === undefined ? '…' : 'pronto')}</small>
        <i className={(tempo && tempo.today) || ''} />
      </a>
      <a className="ph-c" href={USAGE_URL} target="_blank" rel="noopener noreferrer">
        <small>Claude</small>
        <strong>{s || w ? `${s ? `${s.pct}%` : '—'} · ${w ? `${w.pct}%` : '—'}` : '—'}</strong>
        <small>{s ? `5 h ${untilReset(s.reset, now)}` : w ? `semana ${untilReset(w.reset, now)}` : stamp}</small>
        <i><u style={{ width: `${worst}%`, background: worst >= 85 ? 'var(--mo-red)' : worst >= 60 ? 'var(--mo-or)' : 'var(--mo-cy)' }} /></i>
      </a>
    </div>
    {week && <TempoWindow now={now} left={tempo && tempo.left} log={plan.tempoLog} onClose={() => setWeek(false)} />}
    </>
  );
}

// Home on the phone, no header: Tempo and Claude, now, the week's goals, today (done ones never shown), the next 7 days, evaluations, finances and the pills.
export function PhoneHome({ plan, onChange, onGo }) {
  const now = useNow(30000);
  const today = isoOf(now);
  const day = useMemo(() => todayBlocks(plan, now), [plan, now]);
  const own = day.list.filter((i) => !isBackstage(i)); // what is counted: the person's own
  const pending = day.list.filter((i) => !i.done); // done ones are never shown, as on the computer
  const next = nextRun(plan);
  const unclosed = runs(plan).filter((r) => r.kind === 'open').length;
  const ml = medilyftArea(plan);
  const tk = ml ? ticketsOverview(plan, ml.id) : null;

  return (
    <div className="nx-root mo-root embed">
      <div className="mo-hud ph">
        <Glance plan={plan} now={now} />

        <NowStrip plan={plan} now={now} onChange={onChange} />

        <WeekChecks plan={plan} onChange={onChange} now={now} />

        <Card href="/?view=planner&tab=day" onOpen={() => onGo('day')} title={`Hoy · ${own.filter((i) => i.done).length} de ${own.length}`}>
          {day.classes > 0 && <div className="mo-classes mo-mu mo-mono">{day.classes} {day.classes === 1 ? 'clase' : 'clases'}{day.classSpan ? ` · ${fmtMin(day.classSpan[0])}–${fmtMin(day.classSpan[1])}` : ''}</div>}
          {pending.length === 0 && <div className="mo-mu">{day.list.length ? 'Todo hecho ✓' : 'Nada para hoy fuera de clase.'}</div>}
          <HomeDay plan={plan} onChange={onChange} list={day.list} current={day.current} today={today} hide />
        </Card>

        <WeekStrip plan={plan} now={now} onOpen={() => onGo('week')} />

        {hasSchool(plan) && <EvalStrip plan={plan} now={now} fold />}

        <MoneyCard plan={plan} onChange={onChange} />

        <ToolChips bare irisNext={next} unclosed={unclosed} tk={tk} inbox={{ count: inboxOf(plan).length, onOpen: () => onGo('inbox') }} />
      </div>
    </div>
  );
}
