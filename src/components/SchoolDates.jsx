import React, { useState, useMemo } from 'react';
import { BookOpen, Plus, CalendarPlus, Sparkles } from 'lucide-react';
import { Widget } from '../ui/Widget';
import { Sheet } from '../ui/Sheet';
import * as Sch from '../lib/school';
import { dayLabel, fmtMin } from '../lib/areaPlan';
import * as P from '../lib/studyPlan';
import './SchoolDates.css';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const left = (n) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const tone = (n) => (n <= 3 ? 'bad' : n <= 14 ? 'warn' : '');

// A saved date (exam, control, delivery): what it is, what it is worth, how many study days it has and needs, and the button that proposes the rest.
function DateCard({ plan, entry, onOpen, onPropose }) {
  const { course, deadline, today } = entry;
  const days = Sch.daysUntil(deadline.date, today);
  const part = deadline.part && (course.parts || []).find((p) => p.id === deadline.part);
  const share = Sch.semShare(plan, course);
  const st = P.studyStatus(plan, today, course, deadline);
  return (
    <div className={`sd-card ${tone(days)}`}>
      <button type="button" className="sd-open" onClick={() => onOpen(course.id, deadline.id)}>
        <span className="sd-title">{deadline.label} · {course.name}</span>
        <span className="sd-sub">
          {deadline.time ? `${deadline.time} · ` : ''}{Sch.DEADLINE_KIND_ES[deadline.kind]}{part ? ` · vale ${num(part.weight)}% del curso` : ''} · curso {Math.round(share.pct)}% · {num(course.coef)} ECTS
        </span>
      </button>
      <span className="sd-pills">
        <span className={`sd-pill ${tone(days)}`}>{days < 0 ? `hace ${-days} d` : left(days)}</span>
        {days >= 0 && <span className={`sd-pill ${st.missing === 0 ? 'ok' : days <= 45 ? 'warn' : ''}`}>{st.have}/{st.need} días de estudio</span>}
        {days > 0 && st.missing > 0 && (
          <button type="button" className="sd-propose" onClick={() => onPropose([deadline.id])}><Sparkles size={14} /> Proponer sesiones (faltan {st.missing})</button>
        )}
      </span>
    </div>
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

function Timeline({ plan, days, today, onOpen, onSave, onPropose }) {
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
                {d.deadlines.map((e) => <DateCard key={e.deadline.id} plan={plan} entry={{ ...e, today }} onOpen={onOpen} onPropose={onPropose} />)}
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

// The calendar: months side by side (two columns), exams in red and study days in orange, so you see at a glance what stands behind each one.
function Calendar({ plan, today, onOpen, onSave, onPropose }) {
  const all = useMemo(() => {
    const map = new Map();
    const at = (date) => { if (!map.has(date)) map.set(date, { deadlines: [], tests: [], study: [] }); return map.get(date); };
    const { tests, study } = Sch.schoolBlocks(plan, today);
    const dls = Sch.upcoming(plan, today, { withPast: true });
    dls.forEach(({ course, deadline }) => at(deadline.date).deadlines.push({ course, deadline }));
    tests.filter((t) => !dls.some((d) => d.deadline.date === t.date && (!t.course || d.course.id === t.course.id))).forEach((t) => at(t.date).tests.push(t));
    study.forEach((s) => at(s.date).study.push(s));
    return map;
  }, [plan, today]);
  // from this month to the month of the last exam, at least four months, at most a year
  const months = useMemo(() => {
    const first = today.slice(0, 7);
    const lastExam = [...all.entries()].filter(([, e]) => e.deadlines.length || e.tests.length).map(([d]) => d.slice(0, 7)).sort().at(-1) || first;
    const out = [first];
    while (out.length < 12 && (out.length < 4 || out.at(-1) < lastExam)) out.push(Sch.shiftMonth(out.at(-1), 1));
    if (out.length % 2) out.push(Sch.shiftMonth(out.at(-1), 1));
    return out;
  }, [all, today]);
  const [pick, setPick] = useState(() => [...all.entries()].filter(([d, e]) => d >= today && (e.deadlines.length || e.tests.length)).map(([d]) => d).sort()[0] || today);
  const day = all.get(pick) || { deadlines: [], tests: [], study: [] };
  const empty = !day.deadlines.length && !day.tests.length && !day.study.length;
  return (
    <>
      <p className="sd-legend"><i className="exam" /> examen o entrega <i className="study" /> día de estudio</p>
      <div className="sd-months">
        {months.map((ym) => {
          const [y, m] = ym.split('-').map(Number);
          return (
            <div key={ym} className="sd-mini" role="group" aria-label={`${MONTHS[m - 1]} ${y}`}>
              <div className="sd-mname">{MONTHS[m - 1]}{m === 1 || ym === months[0] ? ` ${y}` : ''}</div>
              <div className="sd-grid">
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((w) => <span key={w} className="sd-wd">{w}</span>)}
                {Sch.monthCells(ym).flat().map((iso, i) => {
                  if (!iso) return <span key={`e${i}`} />;
                  const e = all.get(iso);
                  const exam = !!(e && (e.deadlines.length || e.tests.length));
                  const study = !!(e && e.study.length);
                  const cls = ['sd-cell', exam ? 'exam' : study ? 'study' : '', exam && study ? 'both' : '', iso === pick ? 'on' : '', iso === today ? 'today' : '', iso < today ? 'past' : ''].filter(Boolean).join(' ');
                  return (
                    <button key={iso} type="button" className={cls} aria-pressed={iso === pick} aria-label={`${dayLabel(iso)}${exam ? ': examen o entrega' : ''}${study ? ': estudio' : ''}`} onClick={() => setPick(iso)}>
                      {Number(iso.slice(8))}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sd-picked">
        <div className="nx-title">{dayLabel(pick)}</div>
        {empty && <p className="sd-empty">Nada este día.</p>}
        {day.deadlines.map((e) => <DateCard key={e.deadline.id} plan={plan} entry={{ ...e, today }} onOpen={onOpen} onPropose={onPropose} />)}
        {day.tests.map((t) => <CalendarCard key={t.item.id} entry={{ ...t, today }} onSave={onSave} />)}
        {day.study.map((s) => (
          <div key={s.item.id} className="sd-study"><BookOpen size={14} /><span>{s.item.text}<small>{s.time || 'sin hora'}{s.course ? ` · ${s.course.name}` : ''}</small></span></div>
        ))}
      </div>
    </>
  );
}

// The proposed sessions, to check before anything is created: change the number of days, untick or move any of them, then accept.
function Proposal({ plan, today, ids, onCreate }) {
  const [need, setNeed] = useState({});
  const [edits, setEdits] = useState({}); // key -> { off, date, time }
  const [nowMin] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  const res = useMemo(() => P.propose(plan, today, nowMin, ids, need), [plan, today, nowMin, ids, need]);
  const rows = res.proposals.map((x) => {
    const e = edits[x.key] || {};
    const time = e.time ?? fmtMin(x.at);
    const date = e.date ?? x.date;
    const at = Sch.validTime(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null;
    const valid = at !== null && Sch.validDay(date) && date >= today && date <= x.due;
    return { ...x, date, time, at, off: !!e.off, valid, clash: valid && (date !== x.date || at !== x.at) && P.overlaps(P.busyOn(plan, date), at, x.dur) };
  });
  const chosen = rows.filter((r) => !r.off && r.valid);
  const patch = (key, p) => setEdits((e) => ({ ...e, [key]: { ...e[key], ...p } }));
  const step = (g, n) => { setNeed((v) => ({ ...v, [g.deadlineId]: Math.max(0, Math.min(14, g.need + n)) })); setEdits({}); };
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p className="nx-note" style={{ padding: 0 }}>Nada se crea hasta que aceptes. Las sesiones no abren ninguna conversación solas.</p>
      {res.groups.map((g) => (
        <div key={g.deadlineId} className="sd-group">
          <div className="sd-ghead">
            <span><b>{g.course.name}</b><small>{g.deadline.label} · {dayLabel(g.deadline.date)} · ya tienes {g.have} {g.have === 1 ? 'día' : 'días'}</small></span>
            <span className="sd-step" aria-label="Días de estudio">
              <button type="button" aria-label="Un día menos" onClick={() => step(g, -1)}>−</button>
              <b>{g.need}</b>
              <button type="button" aria-label="Un día más" onClick={() => step(g, 1)}>+</button>
            </span>
          </div>
          {g.placed < g.missing && <p className="nx-note nx-warn" style={{ padding: 0 }}>Necesitas {g.missing} más y {g.placed === 0 ? 'no cabe ninguna' : g.placed === 1 ? 'solo cabe 1' : `solo caben ${g.placed}`} antes de la fecha.</p>}
          {g.missing === 0 && <p className="nx-note" style={{ padding: 0 }}>Ya tienes los días que hacen falta.</p>}
          {rows.filter((r) => r.deadlineId === g.deadlineId).map((r) => (
            <div key={r.key} className={`sd-prop${r.off ? ' off' : ''}`}>
              <input type="checkbox" checked={!r.off} aria-label={`Incluir ${r.text}`} onChange={(e) => patch(r.key, { off: !e.target.checked })} />
              <input type="date" value={r.date} min={today} max={r.due} aria-label="Día" onChange={(e) => patch(r.key, { date: e.target.value })} />
              <input type="time" value={r.time} step="900" aria-label="Hora" onChange={(e) => patch(r.key, { time: e.target.value })} />
              <span>{r.dur} min</span>
              {!r.off && !r.valid && <em className="bad">Revisa el día y la hora (entre hoy y la fecha).</em>}
              {!r.off && r.clash && <em>Pisa otro bloque de ese día.</em>}
            </div>
          ))}
        </div>
      ))}
      <div className="nx-actions">
        <button type="button" className="nx-btn solid" disabled={!chosen.length} onClick={() => onCreate(chosen)}>Crear {chosen.length} {chosen.length === 1 ? 'sesión' : 'sesiones'}</button>
      </div>
    </div>
  );
}

// The Fechas view of School: a timeline (the journey up to each test) and a month. It only reads the plan; every change goes through the forms.
export function SchoolDates({ plan, onChange, today, sem, onOpen, onNew, onSave }) {
  const [view, setView] = useState('line');
  const [proposing, setProposing] = useState(null); // ids of the dates being planned
  const [made, setMade] = useState(0);
  const days = useMemo(() => Sch.timeline(plan, today), [plan, today]);
  const missing = useMemo(() => Sch.undated(plan, sem, today), [plan, sem, today]);
  const lacking = useMemo(() => Sch.upcoming(plan, today).filter((e) => e.days > 0 && P.studyStatus(plan, today, e.course, e.deadline).missing > 0), [plan, today]);
  const propose = (ids) => { setMade(0); setProposing(ids); };
  return (
    <>
      <div className="nx-seg" role="tablist" aria-label="Cómo ver las fechas">
        <button type="button" role="tab" aria-selected={view === 'line'} onClick={() => setView('line')}>Línea de tiempo</button>
        <button type="button" role="tab" aria-selected={view === 'calendar'} onClick={() => setView('calendar')}>Calendario</button>
      </div>
      <button type="button" className="nx-btn block" onClick={onNew}><Plus /> Nueva fecha</button>
      {lacking.length > 0 && <button type="button" className="nx-btn solid block" onClick={() => propose(lacking.map((e) => e.deadline.id))}><Sparkles /> Proponer sesiones para {lacking.length === 1 ? '1 fecha' : `las ${lacking.length} fechas`}</button>}
      {made > 0 && <div className="nx-hint" role="status">{made} {made === 1 ? 'sesión creada' : 'sesiones creadas'}. Las ves en Hoy y aquí.</div>}
      <Widget id="sch.timeline" def="azul" name="Fechas">
        {view === 'line'
          ? <Timeline plan={plan} days={days} today={today} onOpen={onOpen} onSave={onSave} onPropose={propose} />
          : <Calendar plan={plan} today={today} onOpen={onOpen} onSave={onSave} onPropose={propose} />}
      </Widget>
      {missing.length > 0 && (
        <Widget id="sch.undated" def="plata" name="Sin fecha">
          <div className="nx-title">Sin fecha todavía · {Sch.SEMESTER_ES[sem]}</div>
          <div className="sd-missing">
            {missing.map((c) => <button key={c.id} type="button" className="sd-chip" onClick={() => onSave({ course: c.id })}>{c.name} · {num(c.coef)} ECTS</button>)}
          </div>
        </Widget>
      )}
      {proposing && (
        <Sheet title="Sesiones propuestas" onClose={() => setProposing(null)}>
          <Proposal plan={plan} today={today} ids={proposing} onCreate={(list) => { onChange((p) => P.createSessions(p, list)); setMade(list.length); setProposing(null); }} />
        </Sheet>
      )}
    </>
  );
}
