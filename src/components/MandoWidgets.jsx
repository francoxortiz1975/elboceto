import React, { useEffect, useState } from 'react';
import { macOf, resetDate, untilReset } from '../lib/macStatus';
import { fetchTempo, possibleColors, tempoCost, TEMPO_TOTAL } from '../lib/tempo';
import { nextMidnight } from '../lib/irisControl';
import { Card } from './Card';
import { TempoWindow } from './TempoWindow';
import './TempoWindow.css';

export const USAGE_URL = 'https://claude.ai/settings/usage';
export const TEMPO_URL = 'https://www.api-couleur-tempo.fr/';

const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const two = (n) => String(n).padStart(2, '0');
export const hhmm = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
export const ago = (t, now) => { const m = Math.max(0, Math.round((now - Date.parse(t)) / 60000)); return m < 2 ? 'ahora' : m < 90 ? `hace ${m} min` : m < 2880 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };

export function useNow(ms) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function Countdown() {
  const now = useNow(1000);
  const s = Math.max(0, (nextMidnight(now) - now) / 1000);
  return <div className="mo-count">{two(Math.floor(s / 3600))}:{two(Math.floor((s / 60) % 60))}:{two(Math.floor(s % 60))}</div>;
}

function Gauge({ label, data, now }) {
  const reset = data ? resetDate(data.reset, now) : null;
  const over = !!reset && reset <= now; // the window restarted after the last reading: that number is no longer true
  const pct = data && !over ? data.pct : 0;
  const color = pct >= 85 ? 'var(--mo-red)' : pct >= 60 ? 'var(--mo-or)' : 'var(--mo-cy)';
  const len = 2 * Math.PI * 44;
  return (
    <div>
      <svg viewBox="0 0 108 108" role="img" aria-label={data && !over ? `${label}: ${pct}% usado` : `${label}: sin dato`}>
        <circle cx="54" cy="54" r="44" fill="none" style={{ stroke: 'var(--nx-ring, rgba(255,255,255,.08))' }} strokeWidth="8" />
        <circle cx="54" cy="54" r="44" fill="none" stroke={color} strokeWidth="8" strokeDasharray={`${(len * pct) / 100} ${len}`} transform="rotate(-90 54 54)" />
        <text x="54" y="62" textAnchor="middle">{data && !over ? `${pct}%` : '—'}</text>
      </svg>
      <div>{label}</div>
      <div className="mo-mu mo-mono">{!reset ? 'sin dato' : over ? 'ya reinició' : `reinicia ${untilReset(reset, now)}`}</div>
    </div>
  );
}

export function ClaudeUsage({ plan, now }) {
  const mac = macOf(plan);
  const usage = mac && mac.usage;
  return (
    <Card href={USAGE_URL} external title="Claude">
      <div className="mo-gauges"><Gauge label="Sesión 5 h" data={usage && usage.session} now={now} /><Gauge label="Semana" data={usage && usage.week} now={now} /></div>
      <p className="mo-p mo-mu mo-mono">{mac ? `leído por tu Mac ${ago(mac.t, now)}` : 'esperando la primera lectura de tu Mac'}</p>
    </Card>
  );
}

const CACHE = 'fldsmdfr_tempo_v1';
// undefined while asking, null when it could not be read, otherwise { today, tomorrow, left }.
export function useTempo(now) {
  const day = now.toDateString();
  const [data, setData] = useState(() => { try { const c = JSON.parse(localStorage.getItem(CACHE)); return c && c.day === day ? c.data : undefined; } catch { return undefined; } });
  useEffect(() => {
    let alive = true;
    const load = () => fetchTempo().then((d) => {
      if (!alive) return;
      setData((prev) => d || prev || null);
      if (d) { try { localStorage.setItem(CACHE, JSON.stringify({ day: new Date().toDateString(), data: d })); } catch { /* private mode */ } }
    });
    load();
    const t = setInterval(load, 20 * 60000);
    return () => { alive = false; clearInterval(t); };
  }, [day]);
  return data;
}

export function Tempo({ now, plan }) {
  const data = useTempo(now);
  const [week, setWeek] = useState(false);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const maybe = possibleColors(next);
  const dayBox = (when, date, color, empty) => (
    <div className={`mo-day ${color || 'none'}`}><i /><span className="mo-mu mo-mono">{when} · {DOW[date.getDay()]} {date.getDate()}</span><strong>{color || empty}</strong></div>
  );
  const left = data && data.left;
  return (
    <Card href={TEMPO_URL} external title="EDF Tempo" onOpen={() => setWeek(true)}>
      <div className="mo-days">
        {dayBox('hoy', now, data && data.today, data === undefined ? '…' : 'Sin dato')}
        {dayBox('mañana', next, (data && data.tomorrow) || (maybe.length === 1 ? maybe[0] : null), data === undefined ? '…' : 'Por publicar')}
      </div>
      {data && !data.tomorrow && maybe.length > 1 && <p className="mo-p mo-mu">{maybe.includes('rojo') ? 'Mañana todavía no está publicado. Suele salir a finales de la mañana.' : 'Mañana no puede ser rojo: será azul o blanco.'}</p>}
      {data === null && <p className="mo-p mo-mu">No pude consultar los colores. Reintento solo.</p>}
      {left && (
        <>
          {/* what matters: how many hard days are still to come; the bar fills as they go by */}
          <div className="mo-left">
            {[['rojos', left.rojo, TEMPO_TOTAL.rojo, 'var(--tp-rojo)'], ['blancos', left.blanco, TEMPO_TOTAL.blanco, 'var(--tp-blanco-soft)']].map(([n, v, max, c]) => (
              <div key={n} style={{ '--c': c }}>
                <span className="mo-mu">quedan</span>
                <strong>{v}</strong>
                <span>días {n}</span>
                <span className="mo-meter"><b style={{ width: `${Math.min(100, Math.max(0, ((max - v) / max) * 100))}%` }} /></span>
                <small className="mo-mu">ya pasaron {Math.max(0, max - v)} de {max}</small>
                <small className="mo-price">día: {tempoCost(n.slice(0, -1)).day}<br />noche: {tempoCost(n.slice(0, -1)).night}</small>
              </div>
            ))}
          </div>
          <p className="mo-p mo-mu mo-mono">azules: quedan {left.azul} de {left.azulTotal}<br />base: {tempoCost('azul').day} el kWh de día · {tempoCost('azul').night} de noche (22h–6h)</p>
        </>
      )}
      <button type="button" className="tw-open" onClick={() => setWeek(true)}>Pronóstico de la semana</button>
      {week && <TempoWindow now={now} left={left} log={plan && plan.tempoLog} onClose={() => setWeek(false)} />}
    </Card>
  );
}
