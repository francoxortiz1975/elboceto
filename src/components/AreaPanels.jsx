import React, { useState, useMemo } from 'react';
import { ArrowLeft, Palette, ExternalLink } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './AreasView.css';
import './AreaPanels.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { isoOf, dayLabel, fmtMin } from '../lib/areaPlan';
import { medilyftArea, sumayArea, ticketsOverview, contentOverview } from '../lib/panels';

const TONE = { orange: 'warn', red: 'bad', green: 'ok', gray: '', black: '' };
const whenTxt = (day, at) => (!/^\d{4}/.test(day || '') ? 'sin fecha' : `${dayLabel(day)}${typeof at === 'number' ? ` · ${fmtMin(at)}` : ''}`);

function Shell({ title, plan, onChange, children }) {
  const [edit, setEdit] = useState(false);
  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={edit}>
      <div className={`nx-root${edit ? ' nx-edit' : ''}`}><div className="nx-page">
        <div className="nx-top">
          <a className="nx-iconbtn" href="/" aria-label="Volver"><ArrowLeft /></a>
          <h1>{title}</h1>
          <button type="button" className="nx-iconbtn" aria-pressed={edit} aria-label="Personalizar colores" title="Personalizar colores" onClick={() => setEdit((v) => !v)}><Palette /></button>
        </div>
        {edit && <div className="nx-hint" role="status">Toca un widget para cambiarle el color.</div>}
        {children}
        <div className="av-pad" />
      </div></div>
    </WidgetProvider>
  );
}

const Stat = ({ n, label, warn }) => <div className="nx-stat"><b className={warn && n ? 'nx-warn' : ''}>{n}</b><span>{label}</span></div>;

// MediLyft = the tickets system, seen at a glance. The full console (/tickets) stays the place to act.
export function MedilyftPage({ plan, onChange }) {
  const area = medilyftArea(plan);
  const o = useMemo(() => ticketsOverview(plan, area && area.id), [plan, area]);
  if (!area) return <Shell title="MediLyft" plan={plan} onChange={onChange}><Widget id="ml.empty" def="azul" name="Sin área"><p className="nx-note">No hay un área llamada MediLyft en tu plan. Crea una desde el tablero y aquí aparecen sus tickets.</p></Widget></Shell>;
  const List = ({ rows, empty }) => (rows.length === 0 ? <div className="ir-empty">{empty}</div> : rows.map((r) => (
    <div className="ir-row" key={r.id}>
      <i className="ir-dot" style={{ background: r.status.tone === 'orange' ? 'var(--amber)' : r.status.tone === 'red' ? 'var(--red)' : r.status.tone === 'green' ? 'var(--green)' : 'var(--silver)' }} />
      <div><div className="ir-tt">{r.text}</div><div className="ir-meta">{whenTxt(r.day, r.st.main.at)}</div></div>
      <span className={`ir-pill ${TONE[r.status.tone] || ''}`}>{r.status.label}</span>
    </div>
  )));
  return (
    <Shell title="MediLyft" plan={plan} onChange={onChange}>
      <Widget id="ml.hero" def="azul" tint name="Tickets">
        <div className="nx-eyebrow">Sistema de tickets</div>
        <div className="nx-h1">{o.counts.attention ? `${o.counts.attention} ${o.counts.attention === 1 ? 'espera' : 'esperan'} por ti` : 'Nada espera por ti'}</div>
        <div className="ap-stats">
          <Stat n={o.counts.attention} label="por ti" warn />
          <Stat n={o.counts.active} label="en curso" />
          <Stat n={o.counts.pending} label="pendientes" />
          <Stat n={o.counts.closed} label="en main" />
        </div>
        <a className="nx-btn solid block" href="/tickets"><ExternalLink /> Abrir la consola de tickets</a>
      </Widget>
      <div className="ir-sec">Esperan por ti</div>
      <Widget id="ml.attention" def="naranja" name="Esperan por ti" tint><List rows={o.attention} empty="Nada por revisar, subir o reagendar." /></Widget>
      <div className="ir-sec">En curso (agendados y en marcha)</div>
      <Widget id="ml.active" def="azul" name="En curso"><List rows={o.active} empty="Ningún ticket está agendado ni en marcha ahora." /></Widget>
      <div className="ir-sec">Pendientes</div>
      <Widget id="ml.pending" def="plata" name="Pendientes"><List rows={o.pending.slice(0, 8)} empty="No hay tickets sin empezar." />{o.pending.length > 8 && <div className="nx-note">y {o.pending.length - 8} más en la consola</div>}</Widget>
    </Shell>
  );
}

const KIND_ES = { reel: 'Reel', story: 'Story', post: 'Post' };
// Sumay = the social media pieces (reels, stories, posts). The full manager (Redes, in the planner) stays the place to edit them.
export function SumayPage({ plan, onChange }) {
  const area = sumayArea(plan);
  const today = isoOf(new Date());
  const c = useMemo(() => contentOverview(plan, today, area && area.id), [plan, today, area]);
  const openRedes = () => { try { localStorage.setItem('el_boceto_plan_tab_v1', 'social'); } catch { /* storage unavailable */ } window.location.href = '/?view=planner&tab=social'; };
  if (!area) return <Shell title="Sumay" plan={plan} onChange={onChange}><Widget id="sm.empty" def="violeta" name="Sin área"><p className="nx-note">No hay un área llamada Sumay en tu plan. Crea una desde el tablero y aquí aparece su contenido.</p></Widget></Shell>;
  const rows = (list, empty) => (list.length === 0 ? <div className="ir-empty">{empty}</div> : list.map((p) => (
    <div className="ir-row" key={p.id}>
      <i className="ir-dot" style={{ background: p.overdue ? 'var(--red)' : 'var(--silver)' }} />
      <div><div className="ir-tt">{p.name}</div><div className="ir-meta">{whenTxt(p.day, p.at)}</div></div>
      <span className={`ir-pill ${p.overdue ? 'bad' : ''}`}>{KIND_ES[p.kind] || p.kind}</span>
    </div>
  )));
  return (
    <Shell title="Sumay" plan={plan} onChange={onChange}>
      <Widget id="sm.hero" def="violeta" tint name="Contenido">
        <div className="nx-eyebrow">Redes sociales</div>
        <div className="nx-h1">{c.weekTotal ? `${c.weekPosted} de ${c.weekTotal} esta semana` : 'Nada programado esta semana'}</div>
        <div className="ap-stats">
          <Stat n={c.overdue.length} label="retrasadas" warn />
          <Stat n={c.pending} label="por publicar" />
          <Stat n={c.posted} label="publicadas" />
          <Stat n={c.total} label="en total" />
        </div>
        {Object.keys(c.kinds).length > 0 && <div className="nx-sub" style={{ marginBottom: 12 }}>Por publicar: {Object.entries(c.kinds).map(([k, n]) => `${n} ${KIND_ES[k] ? KIND_ES[k].toLowerCase() + (n === 1 ? '' : 's') : k}`).join(' · ')}</div>}
        <button type="button" className="nx-btn solid block" onClick={openRedes}><ExternalLink /> Abrir Redes sociales</button>
      </Widget>
      {c.overdue.length > 0 && (<><div className="ir-sec">Retrasadas</div><Widget id="sm.overdue" def="rojo" name="Retrasadas" tint>{rows(c.overdue, '')}</Widget></>)}
      <div className="ir-sec">Lo próximo</div>
      <Widget id="sm.next" def="violeta" name="Lo próximo">{rows(c.next, 'No hay piezas con fecha. Importa un plan de contenido o crea piezas en Redes.')}</Widget>
    </Shell>
  );
}
