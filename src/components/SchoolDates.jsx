import React, { useState, useMemo } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Plus, CalendarPlus } from 'lucide-react';
import { Widget } from '../ui/Widget';
import * as Sch from '../lib/school';
import { dayLabel } from '../lib/areaPlan';
import './SchoolDates.css';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const left = (n) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const tone = (n) => (n <= 3 ? 'bad' : n <= 14 ? 'warn' : '');

// A saved date (exam, control, delivery): what it is, what it is worth, and whether there is study planned before it.
function DateCard({ plan, entry, onOpen }) {
  const { course, deadline, prep } = entry;
  const days = Sch.daysUntil(deadline.date, entry.today);
  const part = deadline.part && (course.parts || []).find((p) => p.id === deadline.part);
  const share = Sch.semShare(plan, course);
  return (
    <button type="button" className={`sd-card ${tone(days)}`} onClick={() => onOpen(course.id, deadline.id)}>
      <span className="sd-title">{deadline.label} · {course.name}</span>
      <span className="sd-sub">
        {deadline.time ? `${deadline.time} · ` : ''}{Sch.DEADLINE_KIND_ES[deadline.kind]}{part ? ` · vale ${num(part.weight)}% del curso` : ''} · curso {Math.round(share.pct)}% · {num(course.coef)} ECTS
      </span>
      <span className="sd-pills">
        <span className={`sd-pill ${tone(days)}`}>{left(days)}</span>
        <span className={`sd-pill ${prep ? 'ok' : days <= 45 ? 'warn' : ''}`}>{prep ? `${prep} ${prep === 1 ? 'sesión antes' : 'sesiones antes'}` : 'sin sesiones'}</span>
      </span>
    </button>
  );
}

// A test that is on the calendar but has no date saved in School: one tap saves it (you confirm in the form; the calendar block is not touched).
function CalendarCard({ entry, onSave }) {
  const { item, course, time, date, today } = entry;
  const days = Sch.daysUntil(date, today);
  return (
    <div className={`sd-card static ${tone(days)}`}>
      <span className="sd-title">{item.text.replace(/\s*\(app\)\s*$/i, '')}</span>
      <span className="sd-sub">{time ? `${time} · ` : ''}{course ? course.name : 'sin materia reconocida'}</span>
      <span className="sd-pills">
        <span className={`sd-pill ${tone(days)}`}>{left(days)}</span>
        <span className="sd-pill warn">solo en el calendario</span>
        <button type="button" className="sd-save" onClick={() => onSave({ course: course ? course.id : '', date, time, label: item.text.replace(/\s*\(app\)\s*$/i, '').split('·')[0].trim().slice(0, 60), kind: Sch.testKind(item.text) })}>
          <CalendarPlus size={14} /> Guardar como fecha
        </button>
      </span>
    </div>
  );
}

function Timeline({ plan, days, today, onOpen, onSave }) {
  let prev = today;
  if (days.length === 0) return <p className="sd-empty">No hay fechas ni sesiones por delante. Añade una con “Nueva fecha”.</p>;
  return (
    <ol className="sd-line">
      {days.map((d) => {
        const gap = Sch.daysUntil(d.date, prev);
        prev = d.date;
        const big = d.deadlines.length + d.tests.length > 0;
        const [wd, n, mon] = dayLabel(d.date).split(' ');
        return (
          <React.Fragment key={d.date}>
            {gap > 13 && <li className="sd-gap"><span /><i /><p>{Math.round(gap / 7)} semanas</p></li>}
            <li className="sd-day">
              <div className="sd-date">{d.days === 0 ? 'hoy' : wd}<b>{n}</b>{mon}</div>
              <i className={`sd-dot${d.days === 0 ? ' today' : big ? ` ${tone(d.days) || 'big'}` : ''}`} />
              <div className="sd-body">
                {d.deadlines.map((e) => <DateCard key={e.deadline.id} plan={plan} entry={{ ...e, today }} onOpen={onOpen} />)}
                {d.tests.map((t) => <CalendarCard key={t.item.id} entry={{ ...t, today }} onSave={onSave} />)}
                {d.study.map((s) => (
                  <div key={s.item.id} className="sd-study">
                    <BookOpen size={14} />
                    <span>{s.item.text}<small>{s.time || 'sin hora'}{s.course ? ` · ${s.course.name}` : ''}</small></span>
                  </div>
                ))}
              </div>
            </li>
          </React.Fragment>
        );
      })}
    </ol>
  );
}

function Month({ plan, today, onOpen, onSave }) {
  const [ym, setYm] = useState(today.slice(0, 7));
  const [pick, setPick] = useState(today);
  const all = useMemo(() => {
    const map = new Map();
    const at = (date) => { if (!map.has(date)) map.set(date, { deadlines: [], tests: [], study: [] }); return map.get(date); };
    const { tests, study } = Sch.schoolBlocks(plan, today);
    const dls = Sch.upcoming(plan, today, { withPast: true });
    dls.forEach(({ course, deadline }) => at(deadline.date).deadlines.push({ course, deadline, prep: study.filter((s) => s.course && s.course.id === course.id && s.date < deadline.date).length }));
    tests.filter((t) => !dls.some((d) => d.deadline.date === t.date && (!t.course || d.course.id === t.course.id))).forEach((t) => at(t.date).tests.push(t));
    study.forEach((s) => at(s.date).study.push(s));
    return map;
  }, [plan, today]);
  const day = all.get(pick) || { deadlines: [], tests: [], study: [] };
  const [y, m] = ym.split('-').map(Number);
  const move = (n) => { const next = Sch.shiftMonth(ym, n); setYm(next); setPick(next === today.slice(0, 7) ? today : `${next}-01`); };
  const empty = !day.deadlines.length && !day.tests.length && !day.study.length;
  return (
    <>
      <div className="nx-month">
        <button type="button" className="nx-iconbtn" aria-label="Mes anterior" onClick={() => move(-1)}><ChevronLeft /></button>
        <strong>{MONTHS[m - 1]} {y}</strong>
        <button type="button" className="nx-iconbtn" aria-label="Mes siguiente" onClick={() => move(1)}><ChevronRight /></button>
      </div>
      <div className="sd-grid" role="grid" aria-label={`${MONTHS[m - 1]} ${y}`}>
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => <span key={w} className="sd-wd">{w}</span>)}
        {Sch.monthCells(ym).flat().map((iso, i) => {
          if (!iso) return <span key={`e${i}`} />;
          const e = all.get(iso);
          const hard = e && (e.deadlines.length || e.tests.length);
          return (
            <button key={iso} type="button" className={`sd-cell${iso === pick ? ' on' : ''}${iso === today ? ' today' : ''}${hard ? ' hard' : ''}`} aria-pressed={iso === pick}
              aria-label={`${dayLabel(iso)}${e ? `: ${e.deadlines.length + e.tests.length} pruebas, ${e.study.length} sesiones` : ''}`} onClick={() => setPick(iso)}>
              {Number(iso.slice(8))}
              <span className="sd-dots">{e && e.deadlines.slice(0, 3).map((d) => <i key={d.deadline.id} className="bad" />)}{e && e.tests.slice(0, 2).map((t) => <i key={t.item.id} className="warn" />)}{e && e.study.length > 0 && <i className="study" />}</span>
            </button>
          );
        })}
      </div>
      <p className="sd-legend"><i className="bad" /> fecha <i className="warn" /> solo en calendario <i className="study" /> estudio</p>
      <div className="sd-picked">
        <div className="nx-title">{dayLabel(pick)}</div>
        {empty && <p className="sd-empty">Nada este día.</p>}
        {day.deadlines.map((e) => <DateCard key={e.deadline.id} plan={plan} entry={{ ...e, today }} onOpen={onOpen} />)}
        {day.tests.map((t) => <CalendarCard key={t.item.id} entry={{ ...t, today }} onSave={onSave} />)}
        {day.study.map((s) => (
          <div key={s.item.id} className="sd-study"><BookOpen size={14} /><span>{s.item.text}<small>{s.time || 'sin hora'}{s.course ? ` · ${s.course.name}` : ''}</small></span></div>
        ))}
      </div>
    </>
  );
}

// The Fechas view of School: a timeline (the journey up to each test) and a month. It only reads the plan; every change goes through the forms.
export function SchoolDates({ plan, today, sem, onOpen, onNew, onSave }) {
  const [view, setView] = useState('line');
  const days = useMemo(() => Sch.timeline(plan, today), [plan, today]);
  const missing = useMemo(() => Sch.undated(plan, sem, today), [plan, sem, today]);
  return (
    <>
      <div className="nx-seg" role="tablist" aria-label="Cómo ver las fechas">
        <button type="button" role="tab" aria-selected={view === 'line'} onClick={() => setView('line')}>Línea de tiempo</button>
        <button type="button" role="tab" aria-selected={view === 'month'} onClick={() => setView('month')}>Mes</button>
      </div>
      <button type="button" className="nx-btn block" onClick={onNew}><Plus /> Nueva fecha</button>
      <Widget id="sch.timeline" def="azul" name="Fechas">
        {view === 'line'
          ? <Timeline plan={plan} days={days} today={today} onOpen={onOpen} onSave={onSave} />
          : <Month plan={plan} today={today} onOpen={onOpen} onSave={onSave} />}
      </Widget>
      {missing.length > 0 && (
        <Widget id="sch.undated" def="plata" name="Sin fecha">
          <div className="nx-title">Sin fecha todavía · {Sch.SEMESTER_ES[sem]}</div>
          <div className="sd-missing">
            {missing.map((c) => <button key={c.id} type="button" className="sd-chip" onClick={() => onSave({ course: c.id })}>{c.name} · {num(c.coef)} ECTS</button>)}
          </div>
        </Widget>
      )}
    </>
  );
}
