import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { NowStrip } from './NowStrip';
import { TodayActions, GroceryCard } from './TodayActions';
import { AreaDrawer } from './AreaDrawer';
import { SHOW_GOALS } from '../lib/nav';
import { SavingsPanel } from './SavingsPanel';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import { ClaudeUsage, Tempo, useNow, hhmm } from './MandoWidgets';
import { AREA_COLORS, isoOf, fmtMin, dayLabel } from '../lib/areaPlan';
import { addInbox, inboxSorted } from '../lib/inbox';
import { upcoming, hasSchool } from '../lib/school';
import { hasFinance, totals, monthKey, monthLabel } from '../lib/finance';
import { medilyftArea, ticketsOverview } from '../lib/panels';
import { mapNodes, todayBlocks, sleepLeft } from '../lib/mando';
import { runs, nextRun } from '../lib/irisControl';
import { Card } from './Card';
import { WeekGlance } from './WeekGlance';
import { EvalStrip } from './EvalStrip';
import { WeekChecks } from './WeekChecks';
import { HomeDay } from './HomeDay';
import { isBackstage } from './MobileDayView';
import { GoalTimeline } from './GoalTimeline';

const eur = (n) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(Math.round(n))} €`;
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const when = (i, today) => `${i.day === today ? 'hoy' : dayLabel(i.day)}${typeof i.at === 'number' ? ` ${fmtMin(i.at)}` : ''}`;

// Home: the areas as a map around today, with the systems on one side and the day on the other.
export function DeskHome({ plan, onChange }) {
  const now = useNow(30000);
  const today = isoOf(now);
  const [picked, setPicked] = useState(null);
  const [note, setNote] = useState('');
  const nodes = useMemo(() => mapNodes(plan, now), [plan, now]);
  const day = useMemo(() => todayBlocks(plan, now), [plan, now]);
  const sel = nodes.find((n) => n.id === picked) || null;
  const sleep = sleepLeft(now);
  const color = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
  const shown = day.list.filter((i) => !i.done && !isBackstage(i));
  const inbox = inboxSorted(plan);
  const dates = hasSchool(plan) ? upcoming(plan, today).slice(0, 5) : [];
  const fin = hasFinance(plan) ? totals(plan, monthKey()) : null;
  const ml = medilyftArea(plan);
  const tk = ml ? ticketsOverview(plan, ml.id) : null;
  const next = nextRun(plan);
  const unclosed = runs(plan).filter((r) => r.kind === 'open').length;
  const capture = (e) => { e.preventDefault(); if (!note.trim()) return; onChange((p) => addInbox(p, note)); setNote(''); };

  return (
    <div className="nx-root mo-root"><div className="mo-hud">
      <header className="mo-top">
        <a className="mo-back" href="/">← Volver</a>
        <h1>FLDSMDFR</h1>
        <span className="mo-mu mo-mono">{DOW[now.getDay()]} {now.getDate()} de {MON[now.getMonth()]}</span>
        <span className="mo-time">
          {sleep && <span className={`mo-sleep${sleep.total < 240 ? ' low' : sleep.total < 360 ? ' mid' : ''}`}>si duermes ya: <b>{sleep.text}</b> de sueño hasta las 7:30</span>}
          <span className="mo-clock">{hhmm(now)}</span>
        </span>
      </header>

      <NowStrip plan={plan} now={now} onChange={onChange} />

      <div className="mo-col mo-l">
        <ClaudeUsage plan={plan} now={now} />
        <Tempo now={now} plan={plan} />
        <Card href="/iris" title="IRIS">
          {next ? <><div>{(next.item.dev && next.item.dev.code) || 'Siguiente'} · {next.item.text}</div><div className="mo-mu mo-mono">{when(next.item, today)}</div></> : <div className="mo-mu">Nada en cola.</div>}
          {unclosed > 0 && <div style={{ color: 'var(--mo-or)', marginTop: 6 }}>{unclosed} {unclosed === 1 ? 'conversación sin cerrar' : 'conversaciones sin cerrar'}</div>}
        </Card>
        {tk && (
          <Card href="/medilyft" title="MediLyft">
            <div>{tk.counts.attention ? `${tk.counts.attention} ${tk.counts.attention === 1 ? 'espera' : 'esperan'} por ti` : 'Nada espera por ti'}</div>
            <div className="mo-mu">{tk.counts.active} en curso · {tk.counts.pending} pendientes</div>
          </Card>
        )}
      </div>

      {dates.length > 0 && <EvalStrip plan={plan} now={now} />}
      <WeekGlance plan={plan} now={now} horizontal />
      <div className="mo-col mo-mid">
        <WeekChecks plan={plan} onChange={onChange} now={now} />
        {SHOW_GOALS && <GoalTimeline plan={plan} now={now} onChange={onChange} />}
      </div>

      <div className="mo-col mo-r">
        {SHOW_GOALS && <TodayActions plan={plan} today={today} onChange={onChange} />}
        <Card href="/?view=planner&tab=day" title={`Lo que queda hoy · ${shown.length}`}>
          {day.classes > 0 && <a className="mo-classes mo-mu mo-mono" href="/?view=planner&tab=day">{day.classes} {day.classes === 1 ? 'clase' : 'clases'}{day.classSpan ? ` · ${fmtMin(day.classSpan[0])}–${fmtMin(day.classSpan[1])}` : ''}</a>}
          {shown.length === 0 && <div className="mo-mu">{day.list.length ? 'Todo hecho ✓' : 'Nada para hoy fuera de clase.'}</div>}
          <HomeDay plan={plan} onChange={onChange} list={day.list} current={day.current} today={today} hide />
          {day.done > 0 && <div className="mo-mu mo-mono" style={{ marginTop: 6 }}>{day.done} {day.done === 1 ? 'hecha' : 'hechas'}</div>}
        </Card>
        {fin && (
          <Card href="/finanzas" title={monthLabel(monthKey())}>
            <div className="mo-big" style={fin.left < 0 ? { color: 'var(--mo-red)' } : undefined}>{fin.left < 0 ? '−' : ''}{eur(Math.abs(fin.left))}</div>
            <div className="mo-mu">quedan de {eur(fin.income)} · gastos {eur(fin.spend)}</div>
            <span className="mo-meter" style={{ '--c': 'var(--mo-or)', marginTop: 8 }}><b style={{ width: `${fin.income > 0 ? Math.min(100, (fin.spend / fin.income) * 100) : 0}%` }} /></span>
          </Card>
        )}
        <GroceryCard plan={plan} today={today} />
        <Card href="/finanzas" title="Ahorro total">
          <SavingsPanel plan={plan} onChange={onChange} compact />
        </Card>
        <section className="mo-w">
          <h2 className="mo-h">Inbox · {inbox.length}</h2>
          <form className="mo-capture" onSubmit={capture}>
            <input className="mo-in" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anota lo que sea…" aria-label="Anotar en el Inbox" maxLength={300} />
            <button type="submit" className="mo-btn" aria-label="Guardar en el Inbox"><Plus size={15} /></button>
          </form>
          <ul className="mo-list" style={{ '--k': '0px' }}>{inbox.slice(0, 5).map((n) => <li key={n.id} style={{ display: 'block' }}>{n.text}</li>)}</ul>
        </section>
      </div>
    </div>
      {sel && <AreaDrawer plan={plan} node={sel} color={color(sel.area)} when={(i) => when(i, today)} onChange={onChange} onClose={() => setPicked(null)} />}
    </div>
  );
}
