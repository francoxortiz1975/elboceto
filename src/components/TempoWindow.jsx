import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { fetchWeek, guessOf, quotaNote, scoreboard, seasonMonths } from '../lib/tempoForecast';
import './PhoneHome.css';
import './TempoWindow.css';

const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
let memo = null; // { t, rows }: the same answer for 30 minutes, so opening it twice does not ask again

// The week ahead as a window: the official colour where it is already published, a weather-based guess for the rest.
// The whole season, November to March: the colour of each day as it is published; the coming days show the weather guess dashed.
function Season({ now, official, rows, log }) {
  const guess = {}; rows.forEach((d) => { if (!d.official) { const g = guessOf(d.probs); if (g) guess[d.iso] = g.startsWith('posible') ? 'rojo' : g; } });
  return (
    <div className="tw-season">
      {seasonMonths(now).map(({ year, month }) => {
        const n = new Date(year, month + 1, 0).getDate();
        const lead = (new Date(year, month, 1).getDay() + 6) % 7; // weeks start on Monday
        const count = (c) => Array.from({ length: n }, (_, k) => official[iso(year, month, k + 1)]).filter((x) => x === c).length;
        return (
          <section key={`${year}-${month}`} className="tw-month">
            <h3>{MONTHS[month]} <small>{year}</small><span className="mo-mu">{count('rojo')} rojos · {count('blanco')} blancos</span></h3>
            <div className="tw-grid">
              {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x, k) => <em key={k}>{x}</em>)}
              {Array.from({ length: lead }, (_, k) => <i key={`b${k}`} />)}
              {Array.from({ length: n }, (_, k) => { const d = iso(year, month, k + 1); const c = official[d]; const g = !c && guess[d]; return <b key={d} className={`${c || ''}${g ? ` guess ${g}` : ''}${c && log && log[d] ? (log[d].g === c ? ' hit' : ' miss') : ''}${d === iso(now.getFullYear(), now.getMonth(), now.getDate()) ? ' today' : ''}`.trim()} title={c ? `${c} · oficial${log && log[d] ? ` (estimé ${log[d].g})` : ''}` : g ? `${g} · estimación` : ''}>{k + 1}</b>; })}
            </div>
          </section>
        );
      })}
      <p className="mo-p mo-mu tw-foot">Sólido: color oficial ya publicado. Punteado: estimación por el tiempo (próximos días). En blanco: aún no hay dato.</p>
    </div>
  );
}

// How the guess has done since it started being written down.
function Board({ log, official }) {
  const b = scoreboard(log, official);
  const since = b.since ? new Date(`${b.since}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : null;
  return (
    <div className="tw-board">
      <strong>Marcador</strong>
      {!b.since ? <span className="mo-mu">Empieza hoy: cada día se guarda la estimación y se compara con el color oficial.</span>
        : b.total === 0 ? <span className="mo-mu">Desde el {since}. Aún no hay días comparados: el primero cuenta cuando se publique su color.</span>
        : <span>Desde el {since}: acertó el color en <b>{b.hits} de {b.total}</b> días ({Math.round((100 * b.hits) / b.total)} %). Rojos: {b.redsCaught} de {b.reds} detectados{b.saidRed ? `; de ${b.saidRed} días que dio por rojos, ${b.saidRedHit} lo fueron` : ''}.</span>}
    </div>
  );
}

export function TempoWindow({ now, left, log, onClose }) {
  const [data, setData] = useState(() => (memo && Date.now() - memo.t < 1800000 ? memo.data : undefined));
  const [tab, setTab] = useState('semana');
  const rows = data === undefined ? undefined : data && data.rows;
  useEffect(() => {
    if (data !== undefined) return undefined;
    let alive = true;
    fetchWeek().then((r) => { if (alive) { if (r) memo = { t: Date.now(), data: r }; setData(r); } });
    return () => { alive = false; };
  }, [data]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const note = quotaNote(left, now);
  const risk = (rows || []).filter((d) => !d.official && d.probs && d.probs.rojo >= 50);
  return createPortal(
    <div className="nx-root mo-root nx-themed ph-back" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="ph-sheet tw" role="dialog" aria-modal="true" aria-label="Tempo: la semana" onClick={(e) => e.stopPropagation()}>
        <div className="ph-sheethead"><h2>Tempo · la semana</h2><span className="mo-mu">próximos 10 días</span><button type="button" className="ph-x" aria-label="Cerrar" onClick={onClose}><X size={18} /></button></div>
        <div className="tw-tabs" role="tablist">{[['semana', 'La semana'], ['temporada', 'Temporada nov–mar']].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        {tab === 'temporada' && data && <Season now={now} official={data.official} rows={data.rows} log={log} />}
        {rows === undefined && <p className="mo-p mo-mu">Mirando el tiempo…</p>}
        {rows === null && <p className="mo-p mo-mu">No pude leer la previsión del tiempo. Prueba más tarde.</p>}
        {tab === 'semana' && rows && risk.length > 0 && <p className="tw-alert">Ojo: {risk.map((d) => `${DOW[d.date.getDay()]} ${d.date.getDate()}`).join(', ')} {risk.length > 1 ? 'tienen' : 'tiene'} pinta de rojo ({risk.map((d) => `${Math.round(d.temp)} °C`).join(', ')}).</p>}
        {tab === 'semana' && rows && (
          <ul className="tw-list">
            {rows.map((d) => {
              const p = d.probs; const g = d.official || guessOf(p);
              return (
                <li key={d.iso} className={d.official ? `of ${d.official}` : ''}>
                  <span className="tw-d">{DOW[d.date.getDay()]} {d.date.getDate()}</span>
                  <span className="tw-t">{d.temp === null ? '—' : `${d.temp.toFixed(1).replace('.', ',')} °C`}</span>
                  {d.official ? <strong className={`tw-c ${d.official}`}>{d.official} · oficial</strong>
                    : p ? <>
                      <span className="tw-bar" role="img" aria-label={`azul ${p.azul} %, blanco ${p.blanco} %, rojo ${p.rojo} %`}><b className="azul" style={{ width: `${p.azul}%` }} /><b className="blanco" style={{ width: `${p.blanco}%` }} /><b className="rojo" style={{ width: `${p.rojo}%` }} /></span>
                      <span className="tw-g">{g}{p.rojo > 0 ? ` · ${p.rojo} % rojo` : ''}</span>
                    </> : <span className="tw-g tw-mu">azul o blanco (no hay rojos fuera de nov-mar)</span>}
                </li>
              );
            })}
          </ul>
        )}
        {note && <p className="mo-p">{note}</p>}
        {data && <Board log={log} official={data.official} />}
        {tab === 'semana' && <p className="mo-p mo-mu tw-foot">Es una estimación con la temperatura media de 8 ciudades, no el color oficial, que sale la mañana anterior. En las temporadas que no vio, acertó el color unas 7 de cada 10 veces; en febrero y marzo falla más, porque los rojos que sobran se gastan sin frío. Datos: api-couleur-tempo.fr y Open-Meteo.</p>}
      </div>
    </div>,
    document.body
  );
}
