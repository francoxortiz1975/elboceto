import React, { useState, useMemo } from 'react';
import { ArrowLeft, Palette, Plus, Pencil, Settings2, ChevronDown, Check } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './SchoolPage.css';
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
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Ponle un nombre.');
    if (!(Sch.parseCoef(coef) > 0)) return setErr('El coeficiente tiene que ser un número mayor que 0.');
    if (target.trim() && !(Sch.parseCoef(target) > 0)) return setErr('El objetivo tiene que ser un número, o déjalo vacío.');
    onSave({ name, coef, target: target.trim() });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Nombre del curso</span><input className="nx-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} /></label>
      <label className="nx-field"><span>Coeficiente (cuánto pesa en tu promedio general)</span><input className="nx-input" inputMode="decimal" value={coef} onChange={(e) => setCoef(e.target.value)} /></label>
      <label className="nx-field"><span>Nota que quieres sacar (opcional; si está vacío, la de aprobar)</span><input className="nx-input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="por ejemplo 14" /></label>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" warning={`Se borra el curso y ${gradeCount} ${gradeCount === 1 ? 'nota' : 'notas'}. No se puede deshacer.`} onConfirm={onDelete} />}</div>
    </form>
  );
}

function GradeForm({ init, max, onSave, onDelete }) {
  const [label, setLabel] = useState(init.label || '');
  const [score, setScore] = useState(init.score !== undefined ? String(init.score).replace('.', ',') : '');
  const [weight, setWeight] = useState(init.weight !== undefined ? String(init.weight).replace('.', ',') : '');
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const s = Sch.parseCoef(score), w = Sch.parseCoef(weight);
    if (!label.trim()) return setErr('Ponle un nombre (por ejemplo “TP 1” o “Parcial”).');
    if (!(s >= 0) || s > max) return setErr(`La nota va entre 0 y ${max}.`);
    if (!(w > 0) || w > 100) return setErr('El peso va entre 1 y 100: es el porcentaje de la nota final del curso.');
    onSave({ label, score, weight });
  };
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
      <label className="nx-field"><span>Trabajo o examen</span><input className="nx-input" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus maxLength={60} /></label>
      <div className="nx-row2">
        <label className="nx-field"><span>Nota (sobre {max})</span><input className="nx-input" inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} placeholder="0" /></label>
        <label className="nx-field"><span>Peso en % del curso</span><input className="nx-input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="20" /></label>
      </div>
      {err && <p className="nx-err" role="alert">{err}</p>}
      <div className="nx-actions"><button type="submit" className="nx-btn solid">Guardar</button>{onDelete && <DeleteButton label="Borrar" onConfirm={onDelete} />}</div>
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
  const sch = Sch.schoolOf(plan);
  const today = isoOf(new Date());
  const all = useMemo(() => Sch.overall(plan), [plan]);
  const tasks = useMemo(() => Sch.pendingTasks(plan, today), [plan, today]);
  const close = () => setSheet(null);
  const apply = (fn) => { onChange(fn); close(); };
  const toggle = (id) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const course = sheet && sheet.course ? sch.courses.find((c) => c.id === sheet.course) : null;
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
              <button type="button" className="nx-btn solid block" onClick={() => setSheet({ type: 'course' })}><Plus /> Crear mi primer curso</button>
            </div>
          </Widget>
        ) : (
          <>
            <Widget id="sch.hero" def="azul" tint name="Promedio general">
              <div className="sch-hero">
                <Ring frac={all.avg === null ? 0 : all.avg / sch.max} size={104}>
                  <b>{num(all.avg)}</b><div className="nx-sub" style={{ fontSize: '.66rem' }}>de {sch.max}</div>
                </Ring>
                <div>
                  <div className="nx-eyebrow">Promedio general</div>
                  <div className="nx-title">{all.avg === null ? 'Aún sin notas' : all.avg >= sch.pass ? 'Vas por encima de aprobar' : 'Vas por debajo de aprobar'}</div>
                  {all.avg !== null && <div className="nx-sub">Si el resto sale perfecto: {num(all.best)} · si sale en cero: {num(all.worst)}</div>}
                  <div className="nx-sub">{all.graded} de {all.courses} cursos con notas · aprobar con {sch.pass}</div>
                </div>
              </div>
            </Widget>

            <Widget id="sch.tareas" def="naranja" name="Pendiente de School" pad={false}>
              <div className="nx-head" style={{ padding: '16px 16px 0' }}><div className="nx-title">Pendiente</div><span className="nx-sub">{tasks.length}</span></div>
              {tasks.length === 0 ? <p className="nx-note" style={{ padding: '0 16px 16px' }}>No tienes nada pendiente de School. Las tareas se agregan desde Hoy o el Inbox.</p> : (
                <ul className="sch-tasks">
                  {tasks.slice(0, 8).map((t) => (
                    <li key={t.id}>
                      <button type="button" className="sch-check" aria-label={`Marcar hecha: ${t.text}`} onClick={() => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === t.id ? { ...i, done: true } : i)) }))}><Check size={16} /></button>
                      <span className="sch-ttext">{t.text}<small className={t.overdue ? 'nx-neg' : ''}>{t.day === 'later' ? 'más adelante' : dayLabel(t.day)}{typeof t.at === 'number' ? ` · ${fmtMin(t.at)}` : ''}{t.overdue ? ' · atrasada' : ''}</small></span>
                    </li>
                  ))}
                </ul>
              )}
            </Widget>

            {sch.courses.map((c) => {
              const st = Sch.courseStats(c, sch);
              const v = verdict(st, sch.max);
              const isOpen = open.has(c.id);
              return (
                <Widget key={c.id} id={`sch.c.${c.id}`} def="violeta" name={c.name} tint pad={false}>
                  <div className="sch-chead">
                    <button type="button" className="sch-ctitle" aria-expanded={isOpen} onClick={() => toggle(c.id)}>
                      <span className="sch-avg">{num(st.avg)}</span>
                      <span className="sch-cname"><b>{c.name}</b><small>coef. {num(c.coef)} · {st.graded > 0 ? `${num(st.graded)}% calificado` : 'sin notas'}</small></span>
                      <ChevronDown size={18} className={`sch-chev${isOpen ? ' up' : ''}`} />
                    </button>
                    <button type="button" className="nx-iconbtn sm" aria-label={`Editar ${c.name}`} onClick={() => setSheet({ type: 'course', course: c.id })}><Pencil /></button>
                  </div>
                  <div className="sch-bar" role="img" aria-label={`${num(st.graded)}% calificado`}><i style={{ width: `${Math.min(100, st.graded)}%` }} /></div>
                  <div className={`sch-verdict ${v.cls}`}>{v.text}{st.over ? ' · los pesos suman más de 100%' : ''}</div>
                  {isOpen && (
                    <div className="sch-grades">
                      {c.grades.length === 0 && <p className="nx-note">Aún no hay notas en este curso.</p>}
                      {c.grades.map((g) => (
                        <button key={g.id} type="button" className="sch-grade" onClick={() => setSheet({ type: 'grade', course: c.id, id: g.id })}>
                          <span>{g.label}<small>pesa {num(g.weight)}%</small></span>
                          <b>{num(g.score)}<small>/{sch.max}</small></b>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="sch-add"><button type="button" className="nx-btn block" onClick={() => setSheet({ type: 'grade', course: c.id })}><Plus /> Añadir nota</button></div>
                </Widget>
              );
            })}
            <button type="button" className="nx-btn block" onClick={() => setSheet({ type: 'course' })}><Plus /> Nuevo curso</button>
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
            <GradeForm init={grade || {}} max={sch.max}
              onSave={(v) => apply((p) => (grade ? Sch.editGrade(p, course.id, grade.id, v) : Sch.addGrade(p, course.id, v).plan))}
              onDelete={grade ? () => apply((p) => Sch.deleteGrade(p, course.id, grade.id)) : null} />
          </Sheet>
        )}
        {sheet && sheet.type === 'scale' && (
          <Sheet title="Escala de notas" onClose={close}><ScaleForm init={sch} onSave={(v) => apply((p) => Sch.setScale(p, v))} /></Sheet>
        )}
      </div></div>
    </WidgetProvider>
  );
}
