import React, { useState, useMemo, useEffect } from 'react';
import { ArrowLeft, Palette, Plus, Pencil, Settings2, ChevronDown, Check, CalendarPlus, CalendarDays } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './SchoolPage.css';
import { SchoolDates } from './SchoolDates';
import { Widget, WidgetProvider } from '../ui/Widget';
import { Sheet } from '../ui/Sheet';
import { Ring } from '../ui/charts';
import { DeleteButton } from './FinanzasPage';
import * as Sch from '../lib/school';
import { isoOf, dayLabel, fmtMin } from '../lib/areaPlan';

const num = (n) => (n === null || n === undefined ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));

function CourseForm({ init, gradeCount, onSave, onDelete }) {
  const [name, setName] = useState(init.name || '');
  const [coef, setCoef] = useState(init.coef !== undefined ? String(init.coef).replace('.', ',') : '1');
  const [target, setTarget] = useState(init.target !== undefined ? String(init.target).replace('.', ',') : '');
  const [code, setCode] = useState(init.code || '');
  const [mode, setMode] = useState(init.mode || 'examen');
  const [sem, setSem] = useState(init.sem || Sch.semOf(init));
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Ponle un nombre.');
    if (!(Sch.parseCoef(coef) > 0)) return setErr('El coeficiente tiene que ser un número mayor que 0.');
    if (target.trim() && !(Sch.parseCoef(target) > 0)) return setErr('El objetivo tiene que ser un número, o déjalo vacío.');
    onSave({ name, coef, target: target.trim(), code, mode, sem });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Nombre del curso</span><input className="nx-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} /></label>
      <label className="nx-field"><span>Coeficiente (cuánto pesa en tu promedio general)</span><input className="nx-input" inputMode="decimal" value={coef} onChange={(e) => setCoef(e.target.value)} /></label>
      <label className="nx-field"><span>Nota que quieres sacar (opcional; si está vacío, la de aprobar)</span><input className="nx-input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="por ejemplo 14" /></label>
      <label className="nx-field"><span>Carpeta del curso (el nombre de su carpeta en tu repo de clases; abre la conversación de estudio ahí)</span><input className="nx-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="26_S1_POO" maxLength={60} autoCapitalize="off" autoCorrect="off" /></label>
      <div className="nx-field"><span>Semestre</span><div className="nx-seg">{Sch.SEMESTERS.map((x) => <button key={x} type="button" aria-pressed={sem === x} onClick={() => setSem(x)}>{Sch.SEMESTER_ES[x]}</button>)}</div></div>
      <div className="nx-field"><span>Cómo se evalúa</span><div className="nx-seg">{Sch.MODES.map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}</div></div>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" warning={`Se borra el curso y ${gradeCount} ${gradeCount === 1 ? 'nota' : 'notas'}. No se puede deshacer.`} onConfirm={onDelete} />}</div>
    </form>
  );
}

function GradeForm({ init, max, parts, onSave, onDelete }) {
  const [label, setLabel] = useState(init.label || '');
  const [score, setScore] = useState(init.score !== undefined ? String(init.score).replace('.', ',') : '');
  const [weight, setWeight] = useState(init.weight !== undefined ? String(init.weight).replace('.', ',') : '');
  const [part, setPart] = useState(init.part || '');
  const [err, setErr] = useState('');
  const pick = (id) => {
    setPart(id);
    const p = parts.find((x) => x.id === id);
    if (p && !weight.trim()) setWeight(String(p.weight).replace('.', ','));
    if (p && !label.trim()) setLabel(p.label);
  };
  const submit = (e) => {
    e.preventDefault();
    const s = Sch.parseCoef(score), w = Sch.parseCoef(weight);
    if (!label.trim()) return setErr('Ponle un nombre (por ejemplo “TP 1” o “Parcial”).');
    if (!(s >= 0) || s > max) return setErr(`La nota va entre 0 y ${max}.`);
    if (!(w > 0) || w > 100) return setErr('El peso va entre 1 y 100: es el porcentaje de la nota final del curso.');
    onSave({ label, score, weight, part });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      {parts.length > 0 && (
        <label className="nx-field"><span>Parte de la evaluación</span>
          <select className="nx-input" value={part} onChange={(e) => pick(e.target.value)}>
            <option value="">Ninguna (suelta)</option>
            {parts.map((p) => <option key={p.id} value={p.id}>{p.label} · {String(p.weight).replace('.', ',')}%</option>)}
          </select>
        </label>
      )}
      <label className="nx-field"><span>Trabajo o examen</span><input className="nx-input" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus={!parts.length} maxLength={60} /></label>
      <div className="nx-row2">
        <label className="nx-field"><span>Nota (sobre {max})</span><input className="nx-input" inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} placeholder="0" /></label>
        <label className="nx-field"><span>Peso en % del curso</span><input className="nx-input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="20" /></label>
      </div>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" onConfirm={onDelete} />}</div>
    </form>
  );
}

function PartForm({ init, onSave, onDelete }) {
  const [label, setLabel] = useState(init.label || '');
  const [weight, setWeight] = useState(init.weight !== undefined ? String(init.weight).replace('.', ',') : '');
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const w = Sch.parseCoef(weight);
    if (!label.trim()) return setErr('Ponle un nombre (por ejemplo “Examen final” o “Proyecto”).');
    if (!(w > 0) || w > 100) return setErr('El porcentaje va entre 1 y 100.');
    onSave({ label, weight });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Parte de la evaluación</span><input className="nx-input" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus maxLength={60} placeholder="Examen final" /></label>
      <label className="nx-field"><span>Cuánto vale en la nota del curso (%)</span><input className="nx-input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="60" /></label>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" warning="Se borra la parte; las notas que tenía se quedan sueltas." onConfirm={onDelete} />}</div>
    </form>
  );
}

function DeadlineForm({ init, onSave, onDelete }) {
  const [label, setLabel] = useState(init.label || '');
  const [date, setDate] = useState(init.date || '');
  const [time, setTime] = useState(init.time || '');
  const [kind, setKind] = useState(init.kind || 'exam');
  const [note, setNote] = useState(init.note || '');
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!label.trim()) return setErr('Ponle un nombre (por ejemplo “Examen final”).');
    if (!Sch.validDay(date)) return setErr('Elige la fecha.');
    if (time && !Sch.validTime(time)) return setErr('La hora no es válida.');
    onSave({ label, date, time, kind, note });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <div className="nx-field"><span>Tipo</span><div className="nx-seg sch-seg4">{Sch.DEADLINE_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{Sch.DEADLINE_KIND_ES[k]}</button>)}</div></div>
      <label className="nx-field"><span>Nombre</span><input className="nx-input" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus maxLength={60} /></label>
      <div className="nx-row2">
        <label className="nx-field"><span>Fecha</span><input className="nx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="nx-field"><span>Hora (opcional)</span><input className="nx-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <label className="nx-field"><span>Nota (opcional: qué entra, duración, documentos…)</span><input className="nx-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} /></label>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" onConfirm={onDelete} />}</div>
    </form>
  );
}

// New date in three steps: 1) the course, 2) what it is (one of the course's own parts, or a generic type), 3) day and time.
// It can start further along when the click already says part of the answer (from a course, or from a slot).
function DeadlineWizard({ plan, init, onSave }) {
  const sch = Sch.schoolOf(plan);
  const [step, setStep] = useState(init.part || (init.course && init.date) ? 3 : init.course ? 2 : 1);
  const [courseId, setCourseId] = useState(init.course || '');
  const course = sch.courses.find((c) => c.id === courseId) || null;
  const partInit = course && init.part ? (course.parts || []).find((p) => p.id === init.part) : null;
  const [choice, setChoice] = useState(partInit ? { part: partInit.id, kind: Sch.kindForPart(partInit.label), label: partInit.label } : init.date ? { part: '', kind: init.kind || 'exam', label: init.label || '' } : null);
  const [date, setDate] = useState(init.date || '');
  const [time, setTime] = useState(init.time || '');
  const [label, setLabel] = useState(choice ? choice.label : '');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const dots = (
    <div className="sch-steps" aria-label={`Paso ${step} de 3`}>
      {[1, 2, 3].map((n) => <i key={n} className={n === step ? 'on' : n < step ? 'done' : ''} />)}
      <span>Paso {step} de 3</span>
    </div>
  );
  const back = step > 1 && !(step === 2 && init.course && !init.part && false) ? <button type="button" className="sch-link" onClick={() => setStep(step - 1)}>← Atrás</button> : null;

  if (step === 1) {
    return (
      <div style={{ display: 'grid', gap: 10 }}>
        {dots}
        <p className="nx-note" style={{ padding: 0 }}>¿De qué materia?</p>
        {Sch.SEMESTERS.map((sm) => {
          const list = Sch.byCoef(Sch.coursesOf(plan, sm));
          return list.length === 0 ? null : (
            <div key={sm} className="sch-pickgroup">
              <div className="sch-sec">{Sch.SEMESTER_ES[sm]}</div>
              {list.map((c) => (
                <button key={c.id} type="button" className="sch-pick" onClick={() => { setCourseId(c.id); setStep(init.date ? 3 : 2); }}>
                  <span>{c.name}</span><small>coef. {num(c.coef)}</small>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    );
  }
  if (step === 2 && course) {
    const parts = course.parts || [];
    const pick = (ch) => { setChoice(ch); setLabel(ch.label); setStep(3); };
    return (
      <div style={{ display: 'grid', gap: 10 }}>
        {dots}
        <p className="nx-note" style={{ padding: 0 }}><b>{course.name}</b> · ¿qué es?</p>
        {parts.length > 0 && <div className="sch-sec">Partes de su evaluación</div>}
        {parts.map((p) => (
          <button key={p.id} type="button" className="sch-pick" onClick={() => pick({ part: p.id, kind: Sch.kindForPart(p.label), label: p.label })}>
            <span>{p.label}</span><small>vale {num(p.weight)}%</small>
          </button>
        ))}
        <div className="sch-sec">{parts.length > 0 ? 'U otra cosa' : 'Tipo'}</div>
        {Sch.DEADLINE_KINDS.map((k) => (
          <button key={k} type="button" className="sch-pick" onClick={() => pick({ part: '', kind: k, label: Sch.DEADLINE_KIND_ES[k] === 'Fecha' ? '' : Sch.DEADLINE_KIND_ES[k] })}>
            <span>{Sch.DEADLINE_KIND_ES[k]}</span>
          </button>
        ))}
        {back}
      </div>
    );
  }
  const submit = (e) => {
    e.preventDefault();
    if (!label.trim()) return setErr('Ponle un nombre.');
    if (!Sch.validDay(date)) return setErr('Elige el día.');
    if (time && !Sch.validTime(time)) return setErr('La hora no es válida.');
    onSave(courseId, { label, date, time, kind: choice ? choice.kind : 'other', part: choice ? choice.part : '', note });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      {dots}
      <p className="nx-note" style={{ padding: 0 }}><b>{course ? course.name : ''}</b> · {choice && choice.part ? 'parte ' : ''}{choice ? (Sch.DEADLINE_KIND_ES[choice.kind]) : ''}</p>
      <div className="nx-row2">
        <label className="nx-field"><span>Día</span><input className="nx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} autoFocus /></label>
        <label className="nx-field"><span>Hora (opcional)</span><input className="nx-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <label className="nx-field"><span>Nombre</span><input className="nx-input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} /></label>
      <label className="nx-field"><span>Nota (opcional: qué entra, duración, documentos…)</span><input className="nx-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} /></label>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar fecha</button>{(init.part || init.date ? null : back)}</div>
    </form>
  );
}

function ScaleForm({ init, onSave }) {
  const [max, setMax] = useState(String(init.max));
  const [pass, setPass] = useState(String(init.pass));
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const m = Sch.parseCoef(max), p = Sch.parseCoef(pass);
    if (!(m > 0)) return setErr('La nota máxima tiene que ser mayor que 0.');
    if (!(p >= 0)) return setErr('La nota para aprobar tiene que ser un número.');
    if (p > m) return setErr('Aprobar no puede ser más que la nota máxima.');
    onSave({ max, pass });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <p className="nx-note" style={{ padding: 0 }}>Por defecto: sobre 20 y se aprueba con 10 (sistema francés). Cámbialo si tu escuela usa otra escala; las notas ya guardadas no se tocan.</p>
      <div className="nx-row2">
        <label className="nx-field"><span>Nota máxima</span><input className="nx-input" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} autoFocus /></label>
        <label className="nx-field"><span>Para aprobar</span><input className="nx-input" inputMode="decimal" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
      </div>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button></div>
    </form>
  );
}

// One part of the evaluation as a slot: its name, its percentage (editable here) and its grade (typed here). Nothing to link.
function Slot({ course, part, max, today, onWeight, onScore, onOpen, onDate, onEditDate }) {
  const dl = Sch.partDeadline(course, part.id, today);
  const many = Sch.partGradeCount(course, part.id) > 1;
  const score = Sch.partScore(course, part.id);
  const fmt = (n) => (n === null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));
  const [w, setW] = useState(String(part.weight).replace('.', ','));
  const [g, setG] = useState(fmt(score));
  useEffect(() => { setW(String(part.weight).replace('.', ',')); }, [part.weight]);
  useEffect(() => { setG(fmt(score)); }, [score]); // eslint-disable-line react-hooks/exhaustive-deps
  const commitW = () => { const v = Sch.parseCoef(w); if (v > 0 && v <= 100) { if (v !== part.weight) onWeight(v); } else setW(String(part.weight).replace('.', ',')); };
  const commitG = () => {
    if (g.trim() === '') { if (score !== null) onScore(''); return; }
    const v = Sch.parseCoef(g);
    if (v >= 0 && v <= max) { if (v !== score) onScore(g); } else setG(fmt(score));
  };
  const key = (fn) => (e) => { if (e.key === 'Enter') { e.currentTarget.blur(); fn(); } };
  return (
    <div className="sch-slotwrap">
    <div className={`sch-slot${score === null ? ' empty' : ''}`}>
      <span className="sch-slotlabel">
        <button type="button" className="sch-slotname" onClick={onOpen} aria-label={`Editar la parte ${part.label}`}>{part.label}</button>
        <button type="button" className="sch-cal" onClick={onDate} aria-label={`Agendar fecha de ${part.label}`} title="Agendar fecha"><CalendarPlus size={17} /></button>
      </span>
      <label className="sch-slotbox" aria-label={`Porcentaje de ${part.label}`}>
        <input value={w} inputMode="decimal" onChange={(e) => setW(e.target.value)} onBlur={commitW} onKeyDown={key(commitW)} /><span>%</span>
      </label>
      {many ? (
        <button type="button" className="sch-slotbox many" onClick={onOpen} title="Varias notas: promedio">{fmt(score)}<span>prom.</span></button>
      ) : (
        <label className="sch-slotbox grade" aria-label={`Nota de ${part.label}`}>
          <input value={g} inputMode="decimal" placeholder="—" onChange={(e) => setG(e.target.value)} onBlur={commitG} onKeyDown={key(commitG)} /><span>/{max}</span>
        </label>
      )}
    </div>
    {dl && (
      <button type="button" className={`sch-slotdate${dl.days < 0 ? ' past' : dl.days <= 7 ? ' soon' : ''}`} onClick={() => onEditDate(dl.deadline.id)}>
        <CalendarDays size={14} /> {dayLabel(dl.deadline.date)}{dl.deadline.time ? ` · ${dl.deadline.time}` : ''} · {Sch.daysText(dl.days)}
      </button>
    )}
    </div>
  );
}

// One pending task: tick it, see when it is, and which course it belongs to (tap the chip to change it; loose ones suggest a course).
function TaskRow({ t, suggest, onAccept, onDone, onPick }) {
  return (
    <li>
      <button type="button" className="sch-check" aria-label={`Marcar hecha: ${t.text}`} onClick={onDone}><Check size={16} /></button>
      <span className="sch-ttext">{t.text}
        <small className={t.overdue ? 'nx-neg' : ''}>{t.day === 'later' ? 'más adelante' : dayLabel(t.day)}{typeof t.at === 'number' ? ` · ${fmtMin(t.at)}` : ''}{t.overdue ? ' · atrasada' : ''}</small>
        {suggest !== undefined && (
          <span className="sch-tchips">
            {suggest ? <button type="button" className="sch-tchip sug" onClick={onAccept}>→ {suggest.name}</button> : null}
            <button type="button" className="sch-tchip" onClick={onPick}>{suggest ? 'Otra' : 'Asignar materia'}</button>
          </span>
        )}
        {suggest === undefined && <button type="button" className="sch-tchip quiet" onClick={onPick}>Cambiar materia</button>}
      </span>
    </li>
  );
}

function verdict(st, max) {
  if (st.status === 'none') return { text: 'Sin notas todavía', cls: '' };
  if (st.status === 'closed') return { text: `Nota final ${num(st.final)}`, cls: st.final >= st.target ? 'nx-pos' : 'nx-neg' };
  if (st.status === 'secured') return { text: `Objetivo ${num(st.target)} asegurado`, cls: 'nx-pos' };
  if (st.status === 'impossible') return { text: `Ya no llegas a ${num(st.target)} (máximo posible ${num(st.best)})`, cls: 'nx-neg' };
  return { text: `Necesitas ${num(st.needed)}/${num(max)} en el ${num(st.remaining)}% que falta para llegar a ${num(st.target)}`, cls: st.needed > max * 0.85 ? 'nx-warn' : '' };
}

export function SchoolPage({ plan, onChange }) {
  const [sheet, setSheet] = useState(null);
  const [open, setOpen] = useState(() => new Set());
  const [edit, setEdit] = useState(false);
  const [sem, setSem] = useState(() => Sch.currentSemester());
  const [view, setView] = useState('courses');
  const sch = Sch.schoolOf(plan);
  const today = isoOf(new Date());
  const all = useMemo(() => Sch.overall(plan, sem), [plan, sem]);
  const shown = useMemo(() => Sch.byCoef(Sch.coursesOf(plan, sem)), [plan, sem]);
  const tasks = useMemo(() => Sch.pendingTasks(plan, today), [plan, today]);
  const grouped = useMemo(() => Sch.tasksByCourse(plan, today), [plan, today]);
  const close = () => setSheet(null);
  const apply = (fn) => { onChange(fn); close(); };
  const toggle = (id) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const course = sheet && sheet.course ? sch.courses.find((c) => c.id === sheet.course) : null;
  const dl = sheet && sheet.type === 'deadline' && sheet.id && course ? (course.deadlines || []).find((d) => d.id === sheet.id) : null;
  const soon = useMemo(() => Sch.upcoming(plan, today), [plan, today]);
  const risk = useMemo(() => Sch.risks(plan), [plan]);
  const mcc = useMemo(() => Sch.mccPending(plan), [plan]);
  const missing = Sch.SEED_COURSES.length - Sch.SEED_COURSES.filter(([code]) => sch.courses.some((c) => (c.code || '').toLowerCase() === code.toLowerCase())).length;
  const part = sheet && sheet.type === 'part' && sheet.id && course ? (course.parts || []).find((x) => x.id === sheet.id) : null;
  const grade = sheet && sheet.type === 'grade' && sheet.id && course ? course.grades.find((g) => g.id === sheet.id) : null;

  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={edit}>
      <div className={`nx-root${edit ? ' nx-edit' : ''}`}><div className="nx-page">
        <div className="nx-top">
          <a className="nx-iconbtn" href="/" aria-label="Volver"><ArrowLeft /></a>
          <h1>School</h1>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="nx-iconbtn" aria-label="Escala de notas" title="Escala de notas" onClick={() => setSheet({ type: 'scale' })}><Settings2 /></button>
            <button type="button" className="nx-iconbtn" aria-pressed={edit} aria-label="Personalizar colores" title="Personalizar colores" onClick={() => setEdit((v) => !v)}><Palette /></button>
          </div>
        </div>
        {edit && <div className="nx-hint" role="status">Toca un widget para cambiarle el color.</div>}

        {!Sch.hasSchool(plan) ? (
          <Widget id="sch.empty" def="azul" tint name="Empezar">
            <div className="nx-empty">
              <h2>Tus cursos y tus notas</h2>
              <p>Crea un curso, apunta cada nota con su peso, y te digo qué necesitas en lo que falta para llegar a la nota que quieres.</p>
              <button type="button" className="nx-btn solid block" onClick={() => onChange((p) => Sch.seedCourses(p).plan)}>Cargar mis 19 cursos de 2026-27</button>
              <button type="button" className="nx-btn block" onClick={() => setSheet({ type: 'course' })}><Plus /> Crear un curso a mano</button>
            </div>
          </Widget>
        ) : (
          <>
            <div className="nx-seg" role="tablist" aria-label="Vista de School">
              <button type="button" role="tab" aria-selected={view === 'courses'} onClick={() => setView('courses')}>Cursos</button>
              <button type="button" role="tab" aria-selected={view === 'dates'} onClick={() => setView('dates')}>Fechas</button>
            </div>
            {view === 'dates' ? (
              <SchoolDates plan={plan} onChange={onChange} today={today} sem={sem}
                onNew={() => setSheet({ type: 'wizard' })}
                onSave={(init) => setSheet({ type: 'wizard', ...init })}
                onOpen={(courseId, id) => setSheet({ type: 'deadline', course: courseId, id })} />
            ) : (<>
            <div className="nx-seg" role="tablist" aria-label="Semestre">
              {Sch.SEMESTERS.map((x) => <button key={x} type="button" role="tab" aria-selected={sem === x} onClick={() => setSem(x)}>{Sch.SEMESTER_ES[x]} <small className="sch-cnt">{Sch.coursesOf(plan, x).length}</small></button>)}
            </div>
            <Widget id="sch.hero" def="azul" tint name="Promedio general">
              <div className="sch-hero">
                <Ring frac={all.avg === null ? 0 : all.avg / sch.max} size={104}>
                  <b>{num(all.avg)}</b><div className="nx-sub" style={{ fontSize: '.66rem' }}>de {sch.max}</div>
                </Ring>
                <div>
                  <div className="nx-eyebrow">Promedio · {Sch.SEMESTER_ES[sem]}</div>
                  <div className="nx-title">{all.avg === null ? 'Aún sin notas' : all.avg >= sch.pass ? 'Vas por encima de aprobar' : 'Vas por debajo de aprobar'}</div>
                  {all.avg !== null && <div className="nx-sub">Si el resto sale perfecto: {num(all.best)} · si sale en cero: {num(all.worst)}</div>}
                  <div className="nx-sub">{all.graded} de {all.courses} cursos con notas · aprobar con {sch.pass}</div>
                </div>
              </div>
            </Widget>

            {risk.year.avg !== null && (
              <Widget id="sch.riesgo" def={risk.courses.some((r) => r.level !== 'low') ? 'rojo' : risk.courses.length || risk.semesters.length ? 'naranja' : 'verde'} name="Riesgo y año" pad={false}>
                <div className="nx-head" style={{ padding: '16px 16px 0' }}><div className="nx-title">Año (provisional): {num(risk.year.avg)}{risk.year.mention ? ` · ${risk.year.mention}` : ''}</div><span className="nx-sub">{risk.year.graded}/{risk.year.courses}</span></div>
                <ul className="sch-risks">
                  {risk.courses.length === 0 && risk.semesters.length === 0 && <li><span className="sch-flag ok">Sin avisos</span><span>Ningún curso ni semestre en riesgo con las notas que hay.</span></li>}
                  {risk.semesters.map((x) => <li key={x.sem}><span className="sch-flag bad">{x.sem}</span><span>{Sch.SEMESTER_ES[x.sem]} va en {num(x.avg)}: por debajo de {sch.pass} quedaría aplazado.</span></li>)}
                  {risk.courses.map((r) => (
                    <li key={r.course.id}><span className={`sch-flag ${r.level === 'low' ? 'warn' : 'bad'}`}>{r.level === 'ajourne' ? 'Aplazado' : r.level === 'danger' ? `Bajo ${num(r.floor)}` : `Bajo ${sch.pass}`}</span>
                      <span>{r.course.name}{r.needFloor !== null ? ` · necesitas ${num(r.needFloor)} en lo que falta para no quedar aplazado` : r.level === 'ajourne' ? ' · iría a recuperación' : ' · se compensa si el semestre llega a ' + sch.pass}</span></li>
                  ))}
                </ul>
                <p className="nx-note" style={{ padding: '0 16px 14px' }}>Con las notas cargadas hasta ahora; los cursos sin nota no cuentan.</p>
              </Widget>
            )}

            <Widget id="sch.fechas" def="rojo" name="Próximas fechas" pad={false}>
              <div className="nx-head" style={{ padding: '16px 16px 0' }}><div className="nx-title">Próximas fechas</div><button type="button" className="nx-btn sch-newdate" onClick={() => setSheet({ type: 'wizard' })}><Plus /> Nueva fecha</button></div>
              {soon.length === 0 ? <p className="nx-note" style={{ padding: '0 16px 16px' }}>Aún no hay fechas. Abre un curso y añade su examen o su entrega: así IRIS puede planear tus repasos hacia atrás.</p> : (
                <ul className="sch-tasks">
                  {soon.slice(0, 6).map(({ course: c, deadline: d, days }) => (
                    <li key={d.id}>
                      <span className={`sch-days${days <= 7 ? ' soon' : ''}`}>{days === 0 ? 'hoy' : `${days}d`}</span>
                      <button type="button" className="sch-dl" onClick={() => setSheet({ type: 'deadline', course: c.id, id: d.id })}>
                        <span>{d.label}</span><small>{c.name} · {Sch.DEADLINE_KIND_ES[d.kind]} · {dayLabel(d.date)}{d.time ? ` · ${d.time}` : ''}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Widget>

            <Widget id="sch.tareas" def="naranja" name="Pendiente de School" pad={false}>
              <div className="nx-head" style={{ padding: '16px 16px 0' }}><div className="nx-title">Pendiente</div><span className="nx-sub">{tasks.length}</span></div>
              {tasks.length === 0 ? <p className="nx-note" style={{ padding: '0 16px 16px' }}>No tienes nada pendiente de School. Las tareas se agregan desde Hoy o el Inbox.</p> : (
                <div className="sch-tgroups">
                  {grouped.groups.map(({ course: c, tasks: list }) => (
                    <div key={c.id} className="sch-tgroup">
                      <div className="sch-thead"><b>{c.name}</b><span>{list.length}</span></div>
                      <ul className="sch-tasks">{list.slice(0, 6).map((t) => <TaskRow key={t.id} t={t} onDone={() => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === t.id ? { ...i, done: true } : i)) }))} onPick={() => setSheet({ type: 'taskcourse', id: t.id })} />)}</ul>
                      {list.length > 6 && <div className="nx-note">y {list.length - 6} más</div>}
                    </div>
                  ))}
                  {grouped.loose.length > 0 && (
                    <div className="sch-tgroup">
                      <div className="sch-thead loose"><b>Sin materia</b><span>{grouped.loose.length}</span></div>
                      <ul className="sch-tasks">{grouped.loose.slice(0, 8).map((t) => {
                        const sg = Sch.suggestCourse(plan, t.text);
                        return <TaskRow key={t.id} t={t} suggest={sg} onAccept={() => sg && onChange((p) => Sch.setTaskCourse(p, t.id, sg.id))} onDone={() => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === t.id ? { ...i, done: true } : i)) }))} onPick={() => setSheet({ type: 'taskcourse', id: t.id })} />;
                      })}</ul>
                      {grouped.loose.length > 8 && <div className="nx-note">y {grouped.loose.length - 8} más</div>}
                    </div>
                  )}
                </div>
              )}
            </Widget>

            {shown.length === 0 && <div className="nx-note" style={{ textAlign: 'center', padding: '12px 0' }}>No hay cursos en {Sch.SEMESTER_ES[sem].toLowerCase()}. Crea uno con “Nuevo curso” o cambia el semestre de uno existente.</div>}
            {shown.map((c) => {
              const st = Sch.courseStats(c, sch);
              const v = verdict(st, sch.max);
              const isOpen = open.has(c.id);
              const examOnly = Sch.isExamOnly(c);
              const loose = c.grades.filter((g) => !g.part || Sch.partGradeCount(c, g.part) > 1 || !(c.parts || []).some((x) => x.id === g.part));
              return (
                <Widget key={c.id} id={`sch.c.${c.id}`} def="violeta" name={c.name} tint pad={false}>
                  <div className="sch-chead">
                    <button type="button" className="sch-ctitle" aria-expanded={isOpen} onClick={() => toggle(c.id)}>
                      <span className="sch-avg">{num(st.avg)}</span>
                      <span className="sch-cname"><b>{c.name}</b><small>{st.graded > 0 ? `${num(st.graded)}% calificado` : 'sin notas'}</small></span>
                      <ChevronDown size={18} className={`sch-chev${isOpen ? ' up' : ''}`} />
                    </button>
                    <button type="button" className="nx-iconbtn sm" aria-label={`Editar ${c.name}`} onClick={() => setSheet({ type: 'course', course: c.id })}><Pencil /></button>
                  </div>
                  <div className="sch-chips">
                    {(() => { const sh = Sch.semShare(plan, c); return <span className="sch-chip coef" title={`Vale ${num(sh.num)}/${num(sh.den)} de tu ${sh.scope}`}>{Math.round(sh.pct)}% · {num(c.coef)} ECTS</span>; })()}
                    {(() => { const r = Sch.courseRisk(c, sch); return r.level === 'ajourne' ? <span className="sch-chip bad">Aplazado</span> : r.level === 'danger' ? <span className="sch-chip bad">Bajo {num(r.floor)}</span> : r.level === 'low' ? <span className="sch-chip low">Bajo {sch.pass}</span> : null; })()}
                    {examOnly ? <span className="sch-chip only">Solo examen</span> : (c.parts || []).length > 0 && <span className="sch-chip split">{Sch.splitText(c)}</span>}
                  </div>
                  <div className="sch-bar" role="img" aria-label={`${num(st.graded)}% calificado`}><i style={{ width: `${Math.min(100, st.graded)}%` }} /></div>
                  <div className="sch-slots">
                    {(c.parts || []).length === 0 && <p className="nx-note">Aún no hay partes. Añade las que tenga el curso (Examen, Contrôle continu, Projet…), con su porcentaje, y escribe cada nota ahí mismo.</p>}
                    {(c.parts || []).map((pt) => (
                      <Slot key={pt.id} course={c} part={pt} max={sch.max} today={today}
                        onDate={() => setSheet({ type: 'wizard', course: c.id, part: pt.id })}
                        onEditDate={(id) => setSheet({ type: 'deadline', course: c.id, id })}
                        onWeight={(x) => onChange((p) => Sch.editPart(p, c.id, pt.id, { weight: x }))}
                        onScore={(x) => onChange((p) => Sch.setPartScore(p, c.id, pt.id, x))}
                        onOpen={() => setSheet({ type: 'part', course: c.id, id: pt.id })} />
                    ))}
                    {(c.parts || []).length > 0 && Sch.partsTotal(c) !== 100 && <p className="nx-note nx-warn">Los porcentajes suman {num(Sch.partsTotal(c))}%, no 100%.</p>}
                    <button type="button" className="sch-link" onClick={() => setSheet({ type: 'part', course: c.id })}>+ Añadir parte</button>
                  </div>
                  <div className={`sch-verdict ${v.cls}`}>{v.text}{st.over ? ' · los pesos suman más de 100%' : ''}</div>
                  {(() => { const nx = Sch.nextDeadline(c, today); return nx ? <div className="sch-next">{Sch.DEADLINE_KIND_ES[nx.deadline.kind]}: {nx.deadline.label} · {Sch.daysText(nx.days)}</div> : null; })()}
                  {isOpen && (
                    <div className="sch-grades">
                      <div className="sch-sec">Fechas</div>
                      {(c.deadlines || []).length === 0 && <p className="nx-note">Sin fechas todavía.</p>}
                      {(c.deadlines || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map((d) => (
                        <button key={d.id} type="button" className="sch-grade" onClick={() => setSheet({ type: 'deadline', course: c.id, id: d.id })}>
                          <span>{d.label}<small>{Sch.DEADLINE_KIND_ES[d.kind]} · {dayLabel(d.date)}{d.time ? ` · ${d.time}` : ''}{d.note ? ` · ${d.note}` : ''}</small></span>
                          <b className="sch-dtxt">{Sch.daysText(Sch.daysUntil(d.date, today))}</b>
                        </button>
                      ))}
                      <button type="button" className="sch-link" onClick={() => setSheet({ type: 'wizard', course: c.id })}>+ Añadir fecha</button>
                      <div className="sch-sec">Otras notas (sueltas o de partes con varias notas)</div>
                      {loose.length === 0 && <p className="nx-note">Ninguna. Las notas de cada parte se escriben arriba, en su casilla.</p>}
                      {loose.map((g) => (
                        <button key={g.id} type="button" className="sch-grade" onClick={() => setSheet({ type: 'grade', course: c.id, id: g.id })}>
                          <span>{g.label}<small>pesa {num(g.weight)}%{g.part && (c.parts || []).find((x) => x.id === g.part) ? ` · ${(c.parts || []).find((x) => x.id === g.part).label}` : ''}</small></span>
                          <b>{num(g.score)}<small>/{sch.max}</small></b>
                        </button>
                      ))}
                      <button type="button" className="sch-link" onClick={() => setSheet({ type: 'grade', course: c.id })}>+ Añadir otra nota</button>
                    </div>
                  )}
                </Widget>
              );
            })}
            <button type="button" className="nx-btn block" onClick={() => setSheet({ type: 'course' })}><Plus /> Nuevo curso</button>
            {mcc > 0 && <button type="button" className="nx-btn block" onClick={() => onChange((p) => Sch.applyMcc(p).plan)}>Cargar créditos y reparto del reglamento ({mcc} {mcc === 1 ? 'curso' : 'cursos'})</button>}
            {missing > 0 && <button type="button" className="sch-link center" onClick={() => onChange((p) => Sch.seedCourses(p).plan)}>Añadir los {missing} cursos de 2026-27 que faltan</button>}
            </>)}
          </>
        )}

        {sheet && sheet.type === 'course' && (
          <Sheet title={course ? 'Editar curso' : 'Nuevo curso'} onClose={close}>
            <CourseForm init={course || {}} gradeCount={course ? course.grades.length : 0}
              onSave={(v) => apply((p) => (course ? Sch.editCourse(p, course.id, v) : Sch.addCourse(p, v).plan))}
              onDelete={course ? () => apply((p) => Sch.deleteCourse(p, course.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'grade' && course && (
          <Sheet title={grade ? 'Editar nota' : `Nueva nota · ${course.name}`} onClose={close}>
            <GradeForm init={grade || {}} max={sch.max} parts={course.parts || []}
              onSave={(v) => apply((p) => (grade ? Sch.editGrade(p, course.id, grade.id, v) : Sch.addGrade(p, course.id, v).plan))}
              onDelete={grade ? () => apply((p) => Sch.deleteGrade(p, course.id, grade.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'part' && course && (
          <Sheet title={part ? 'Editar parte' : `Nueva parte · ${course.name}`} onClose={close}>
            <PartForm init={part || {}}
              onSave={(v) => apply((p) => (part ? Sch.editPart(p, course.id, part.id, v) : Sch.addPart(p, course.id, v).plan))}
              onDelete={part ? () => apply((p) => Sch.deletePart(p, course.id, part.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'taskcourse' && (
          <Sheet title="¿De qué materia es?" onClose={close}>
            <div style={{ display: 'grid', gap: 10 }}>
              {Sch.SEMESTERS.map((sm) => {
                const list = Sch.byCoef(Sch.coursesOf(plan, sm));
                return list.length === 0 ? null : (
                  <div key={sm} className="sch-pickgroup">
                    <div className="sch-sec">{Sch.SEMESTER_ES[sm]}</div>
                    {list.map((c) => (
                      <button key={c.id} type="button" className="sch-pick" aria-pressed={(plan.items.find((i) => i.id === sheet.id) || {}).course === c.id} onClick={() => apply((p) => Sch.setTaskCourse(p, sheet.id, c.id))}>
                        <span>{c.name}</span><small>coef. {num(c.coef)}</small>
                      </button>
                    ))}
                  </div>
                );
              })}
              <button type="button" className="nx-btn block" onClick={() => apply((p) => Sch.setTaskCourse(p, sheet.id, ''))}>Sin materia</button>
            </div>
          </Sheet>
        )}
        {sheet && sheet.type === 'wizard' && (
          <Sheet title="Nueva fecha" onClose={close}>
            <DeadlineWizard plan={plan} init={sheet} onSave={(cid, v) => apply((p) => Sch.addDeadline(p, cid, v).plan)} />
          </Sheet>
        )}
        {sheet && sheet.type === 'deadline' && course && (
          <Sheet title={dl ? 'Editar fecha' : `Nueva fecha · ${course.name}`} onClose={close}>
            <DeadlineForm init={dl || {}}
              onSave={(v) => apply((p) => (dl ? Sch.editDeadline(p, course.id, dl.id, v) : Sch.addDeadline(p, course.id, v).plan))}
              onDelete={dl ? () => apply((p) => Sch.deleteDeadline(p, course.id, dl.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'scale' && (
          <Sheet title="Escala de notas" onClose={close}><ScaleForm init={sch} onSave={(v) => apply((p) => Sch.setScale(p, v))} /></Sheet>
        )}
      </div></div>
    </WidgetProvider>
  );
}
