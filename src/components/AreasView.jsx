import React, { useMemo, useState } from 'react';
import { Palette, ChevronRight, Wallet, GraduationCap, Ticket, Clapperboard } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './AreasView.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { Ring } from '../ui/charts';
import { AREA_COLORS, isoOf, durOf, fmtMin } from '../lib/areaPlan';
import { hexRgb } from '../ui/widgetColors';
import { hasFinance, totals, monthKey } from '../lib/finance';
import { hasSchool, overall, upcoming, daysText, currentSemester, SEMESTER_ES } from '../lib/school';
import { medilyftArea, sumayArea, ticketsOverview, contentOverview } from '../lib/panels';

// The default widget color of an area follows the hue of the color it already has in the plan; the user can change it per widget.
export function keyForHex(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.12 || mx < 0.25) return 'plata';
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 20 || h >= 330) return 'rojo';
  if (h < 70) return 'naranja';
  if (h < 175) return 'verde';
  if (h < 262) return 'azul';
  return 'violeta';
}

const eur = (n) => `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(Math.round(n))} €`;
const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Areas: one card per area with today's progress and what is next. Tap a card to open the board; Life carries Finanzas.
export function AreasView({ plan, onChange, onOpenArea }) {
  const [edit, setEdit] = useState(false);
  const today = isoOf(new Date());
  const now = new Date();
  const stats = useMemo(() => plan.areas.map((a) => {
    const mine = plan.items.filter((i) => i.area === a.id);
    const todayItems = mine.filter((i) => i.day === today || (i.day < today && !i.done));
    const done = todayItems.filter((i) => i.done).length;
    const open = todayItems.filter((i) => !i.done)
      .sort((x, y) => (typeof x.at === 'number' ? x.at : 9999) - (typeof y.at === 'number' ? y.at : 9999));
    return { a, done, total: todayItems.length, open, pending: mine.filter((i) => !i.done).length };
  }), [plan.areas, plan.items, today]);
  const fin = useMemo(() => {
    const t = totals(plan, monthKey());
    return { has: hasFinance(plan), left: t.left, income: t.income };
  }, [plan]);
  const sch = useMemo(() => ({ has: hasSchool(plan), ...overall(plan, currentSemester()), semName: SEMESTER_ES[currentSemester()], next: upcoming(plan, today)[0] || null }), [plan, today]);
  const mlArea = medilyftArea(plan); const smArea = sumayArea(plan);
  const ml = useMemo(() => (mlArea ? ticketsOverview(plan, mlArea.id) : null), [plan, mlArea]);
  const sm = useMemo(() => (smArea ? contentOverview(plan, today, smArea.id) : null), [plan, today, smArea]);
  const totalOpen = stats.reduce((n, s) => n + s.open.length, 0);

  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={edit}>
      <div className={`nx-root embed${edit ? ' nx-edit' : ''}`}>
        <div className="nx-page av-page">
          <div className="nx-top">
            <div>
              <div className="nx-eyebrow">{DOW[now.getDay()]} {now.getDate()} de {MON[now.getMonth()]}</div>
              <h1 className="nx-h1">Áreas</h1>
            </div>
            <button type="button" className="nx-iconbtn" aria-pressed={edit} aria-label="Cambiar colores de las tarjetas" title="Cambiar colores" onClick={() => setEdit((v) => !v)}>
              <Palette />
            </button>
          </div>
          {edit && <p className="nx-note">Toca una tarjeta para elegir su color. Se guarda en tu cuenta.</p>}
          <p className="nx-sub av-sum">{totalOpen === 0 ? 'Todo al día por hoy.' : `${totalOpen} ${totalOpen === 1 ? 'pendiente' : 'pendientes'} entre todas las áreas.`}</p>

          {stats.map(({ a, done, total, open, pending }) => {
            const hex = AREA_COLORS[a.c % AREA_COLORS.length];
            const isLife = a.id === 'life' || /^life$/i.test(a.name);
            const isSchool = a.id === 'school';
            const isMl = mlArea && a.id === mlArea.id; const isSm = smArea && a.id === smArea.id;
            const next = open[0];
            const hasSub = isLife || isSchool || (isMl && ml) || (isSm && sm);
            const quiet = total === 0 && !hasSub; // nothing today and no shortcut: a slim row instead of a tall card
            return (
              <Widget key={a.id} id={`area.${a.id}`} def={keyForHex(hex)} name={a.name} tint className={`av-card${quiet ? ' av-quiet' : ''}`}>
                <button type="button" className="av-main" onClick={() => onOpenArea(a.id)} aria-label={`Abrir ${a.name}`}>
                  <Ring frac={total ? done / total : 0} size={quiet ? 40 : 56}>
                    <b className="av-ringn">{total ? `${done}/${total}` : '–'}</b>
                  </Ring>
                  <div className="av-info">
                    <div className="nx-title">{a.name}</div>
                    <div className="nx-sub">
                      {total === 0 ? 'Nada para hoy' : open.length === 0 ? 'Hoy está completo' : `${open.length} por hacer hoy`}
                      {pending > open.length ? ` · ${pending} en total` : ''}
                    </div>
                    {next && (
                      <div className="av-next">
                        {typeof next.at === 'number' ? <span className="av-time">{fmtMin(next.at)}–{fmtMin(next.at + durOf(next))}</span> : null}
                        <span className="av-text">{next.text}</span>
                      </div>
                    )}
                  </div>
                  <ChevronRight className="av-go" size={18} />
                </button>
                {isLife && (
                  <a className="av-sub" href="/finanzas" onClick={(e) => { if (edit) e.preventDefault(); }}>
                    <Wallet size={18} />
                    <span>
                      <b>Finanzas</b>
                      <small>{fin.has ? `Te queda ${eur(fin.left)} este mes` : 'Empieza tu presupuesto'}</small>
                    </span>
                    <ChevronRight size={16} />
                  </a>
                )}
                {isMl && ml && (
                  <a className="av-sub" href="/medilyft" onClick={(e) => { if (edit) e.preventDefault(); }}>
                    <Ticket size={18} />
                    <span>
                      <b>Tickets</b>
                      <small>{ml.total === 0 ? 'Sin tickets todavía' : ml.counts.attention ? `${ml.counts.attention} ${ml.counts.attention === 1 ? 'espera' : 'esperan'} por ti · ${ml.counts.active} en curso` : `${ml.counts.active} en curso · ${ml.counts.pending} pendientes`}</small>
                    </span>
                    <ChevronRight size={16} />
                  </a>
                )}
                {isSm && sm && (
                  <a className="av-sub" href="/sumay" onClick={(e) => { if (edit) e.preventDefault(); }}>
                    <Clapperboard size={18} />
                    <span>
                      <b>Contenido</b>
                      <small>{sm.total === 0 ? 'Sin piezas todavía' : sm.overdue.length ? `${sm.overdue.length} retrasadas · ${sm.pending} por publicar` : `${sm.weekPosted} de ${sm.weekTotal} esta semana · ${sm.pending} por publicar`}</small>
                    </span>
                    <ChevronRight size={16} />
                  </a>
                )}
                {isSchool && (
                  <a className="av-sub" href="/school" onClick={(e) => { if (edit) e.preventDefault(); }}>
                    <GraduationCap size={18} />
                    <span>
                      <b>Notas y promedio</b>
                      <small>{sch.next ? `${sch.next.deadline.label} · ${sch.next.course.name} ${daysText(sch.next.days)}` : sch.has && sch.avg !== null ? `Promedio ${sch.semName} ${String(sch.avg).replace('.', ',')} de ${sch.max}` : sch.has ? 'Aún sin notas ni fechas' : 'Carga tus cursos'}</small>
                    </span>
                    <ChevronRight size={16} />
                  </a>
                )}
              </Widget>
            );
          })}
          <div className="av-pad" />
        </div>
      </div>
    </WidgetProvider>
  );
}
