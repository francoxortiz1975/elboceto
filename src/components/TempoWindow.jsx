import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { fetchWeek, guessOf, quotaNote } from '../lib/tempoForecast';
import './PhoneHome.css';
import './TempoWindow.css';

const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
let memo = null; // { t, rows }: the same answer for 30 minutes, so opening it twice does not ask again

// The week ahead as a window: the official colour where it is already published, a weather-based guess for the rest.
export function TempoWindow({ now, left, onClose }) {
  const [rows, setRows] = useState(() => (memo && Date.now() - memo.t < 1800000 ? memo.rows : undefined));
  useEffect(() => {
    if (rows) return undefined;
    let alive = true;
    fetchWeek().then((r) => { if (alive) { if (r) memo = { t: Date.now(), rows: r }; setRows(r); } });
    return () => { alive = false; };
  }, [rows]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const note = quotaNote(left, now);
  const risk = (rows || []).filter((d) => !d.official && d.probs && d.probs.rojo >= 50);
  return createPortal(
    <div className="nx-root mo-root ph-back" onClick={onClose}>
      <div className="ph-sheet tw" role="dialog" aria-modal="true" aria-label="Tempo: la semana" onClick={(e) => e.stopPropagation()}>
        <div className="ph-sheethead"><h2>Tempo · la semana</h2><span className="mo-mu">próximos 10 días</span><button type="button" className="ph-x" aria-label="Cerrar" onClick={onClose}><X size={18} /></button></div>
        {rows === undefined && <p className="mo-p mo-mu">Mirando el tiempo…</p>}
        {rows === null && <p className="mo-p mo-mu">No pude leer la previsión del tiempo. Prueba más tarde.</p>}
        {rows && risk.length > 0 && <p className="tw-alert">Ojo: {risk.map((d) => `${DOW[d.date.getDay()]} ${d.date.getDate()}`).join(', ')} {risk.length > 1 ? 'tienen' : 'tiene'} pinta de rojo ({risk.map((d) => `${Math.round(d.temp)} °C`).join(', ')}).</p>}
        {rows && (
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
        <p className="mo-p mo-mu tw-foot">Es una estimación con la temperatura media de 8 ciudades, no el color oficial, que sale la mañana anterior. En las temporadas que no vio, acertó el color unas 7 de cada 10 veces; en febrero y marzo falla más, porque los rojos que sobran se gastan sin frío. Datos: api-couleur-tempo.fr y Open-Meteo.</p>
      </div>
    </div>,
    document.body
  );
}
