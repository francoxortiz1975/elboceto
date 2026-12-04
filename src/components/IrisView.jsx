import React, { useMemo, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './AreasView.css';
import './Mando.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { useNow, hhmm, ago } from './MandoWidgets';
import { AREA_COLORS, dayLabel, fmtMin, isoOf } from '../lib/areaPlan';
import { notesOf, markRead, unreadFor } from '../lib/iris';
import { macOf } from '../lib/macStatus';
import { KINDS, runs, nextRun, runMinutes, timeline, perDay, runNow, pause, resume, reschedule, markDone, lastNight, undoMove, replanNow, stillLeft, leftTomorrow, leftDone, nextMidnight } from '../lib/irisControl';
import { undoRollover } from '../lib/scheduler/rollover';

const KIND_ES = { note: 'nota', order: 'encargo', change: 'cambio', report: 'avance' };
const STATE = { queued: ['Programadas', 'Programada', '#6fb1ff'], paused: ['En pausa', 'En pausa', '#5b6781'], open: ['Corrió, sin cerrar', 'Sin cerrar', '#f2762e'], ok: ['Corrió y cerrada', 'Cerrada', '#4fd1a1'], manual: ['Cerradas sin correr', 'Sin correr', '#5b6781'], missed: ['Perdidas', 'Perdida', '#ff5a52'] };
const WHO = { rollover: 'replanificado', area: 'conversación', user: 'tú', boceto: 'panel', hub: 'centro', launcher: 'lanzador', iris: 'IRIS' };
const stamp = (t) => { const d = new Date(t); return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const when = (day, at) => (day === 'later' ? 'más adelante' : `${dayLabel(day)}${typeof at === 'number' ? ` ${fmtMin(at)}` : ''}`);
const two = (n) => String(Math.floor(n)).padStart(2, '0');

function Countdown() {
  const now = useNow(1000);
  const s = Math.max(0, (nextMidnight(now) - now) / 1000);
  return <div className="mo-count">{two(s / 3600)}:{two((s / 60) % 60)}:{two(s % 60)}</div>;
}

// IRIS control: when the plan is next rearranged, every conversation that opens on its own (and what can be done with it),
// what moved last night, and the mailbox between the command center and each area.
export function IrisView({ plan, onChange }) {
  const now = useNow(30000);
  const today = isoOf(now);
  const byId = useMemo(() => Object.fromEntries(plan.areas.map((a) => [a.id, a])), [plan.areas]);
  const dot = (id) => AREA_COLORS[(byId[id] ? byId[id].c : 6) % AREA_COLORS.length];
  const name = (id) => (byId[id] ? byId[id].name : '—');
  const [filter, setFilter] = useState(null);
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(10);
  const [query, setQuery] = useState('');
  const [ask, setAsk] = useState(null); // actions that spend usage or rewrite the plan ask once more
  const [toast, setToast] = useState('');
  const [slot, setSlot] = useState('');
  const all = useMemo(() => runs(plan), [plan]);
  const list = all.filter((r) => (!filter || r.kind === filter) && `${(r.item.dev && r.item.dev.code) || ''} ${r.item.text}`.toLowerCase().includes(query.trim().toLowerCase()));
  const next = nextRun(plan);
  const bars = perDay(plan, today);
  const max = Math.max(1, ...bars.map((b) => b.ok + b.open));
  const night = lastNight(plan);
  const moves = (night && night.moves) || [];
  const left = stillLeft(plan, today);
  const mac = macOf(plan);
  const stale = !mac || now - Date.parse(mac.t) > 25 * 60000;
  const toHub = unreadFor(plan, { dir: 'to_hub' }).length;
  const notes = [...notesOf(plan)].reverse().slice(0, 30);
  const say = (text) => { setToast(text); setTimeout(() => setToast((t) => (t === text ? '' : t)), 3200); };
  const act = (fn, text) => { setAsk(null); onChange(fn); if (text) say(text); };
  const confirmed = (key, run) => { if (ask === key) { run(); return; } setAsk(key); setTimeout(() => setAsk((k) => (k === key ? null : k)), 4000); };
  const btn = (label, onClick, { k, cls = '' } = {}) => <button type="button" className={`mo-btn ${k && ask === k ? 'ask' : cls}`} onClick={k ? () => confirmed(k, onClick) : onClick}>{k && ask === k ? '¿Seguro?' : label}</button>;
  const actions = ({ item, kind }) => {
    const go = (label, cls) => !item.deploy && btn(label, () => act((p) => runNow(p, item.id), 'En cola para ahora. Se abre en tu Mac en un minuto si está encendido.'), { k: `run:${item.id}`, cls });
    if (kind === 'queued') return <>{go('Correr ya', 'go')}{btn('Pausar', () => act((p) => pause(p, item.id), 'En pausa: no se abre sola.'))}</>;
    if (kind === 'paused') return <>{btn('Reanudar', () => act((p) => resume(p, item.id), 'De vuelta en la cola.'), { cls: 'go' })}{go('Correr ya')}</>;
    if (kind === 'open') return <>{btn('Marcar hecha', () => act((p) => markDone(p, item.id), 'Marcada como hecha.'), { cls: 'go' })}{go('Repetir')}</>;
    if (kind === 'missed') return go('Correr ya', 'go');
    return item.dev && item.dev.deployed ? <span className="mo-mu mo-mono">ya en main</span> : go('Repetir');
  };

  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={false}>
      <div className="nx-root embed mo-root">
        <div className="mo-hud mo-iris">
          <header className="mo-top">
            <h1>IRIS</h1>
            <span className="mo-mono" style={{ color: stale ? 'var(--mo-or)' : 'var(--mo-gr)' }}>{mac ? `Mac visto ${ago(mac.t, now)}` : 'Mac: sin señal todavía'}</span>
            <span className="mo-clock">{hhmm(now)}</span>
          </header>

          <section className="mo-w mo-next">
            <div><div className="mo-mu">Próximo replanificado</div><Countdown /><div className="mo-mu mo-mono">hacia las 00:00</div></div>
            <div>
              <div className="mo-mu">Siguiente conversación que se abre sola</div>
              {next ? <><div>{(next.item.dev && next.item.dev.code) ? `${next.item.dev.code} · ` : ''}{next.item.text}</div><div className="mo-mu mo-mono">{when(next.item.day, next.item.at)}</div></> : <div>Ninguna en cola.</div>}
            </div>
            <div className="mo-side">
              <div className="mo-mu mo-mono">{night && stamp(night.t) ? `último ${stamp(night.t)}` : night ? '' : 'sin replanificados todavía'}</div>
              {btn('Replanificar ahora', () => act((p) => replanNow(p).plan, 'Replanificado. Abajo ves lo que movió.'), { k: 'replan', cls: 'go' })}
            </div>
          </section>

          <div className="mo-stats">
            {KINDS.filter((k) => k !== 'paused' || all.some((r) => r.kind === 'paused')).map((k) => (
              <button type="button" key={k} className="mo-stat" aria-pressed={filter === k} onClick={() => { setFilter(filter === k ? null : k); setLimit(10); }}>
                <strong>{all.filter((r) => r.kind === k).length}</strong><span><i className="mo-dot" style={{ '--c': STATE[k][2] }} />{STATE[k][0]}</span>
              </button>
            ))}
          </div>

          <section className="mo-w">
            <h2 className="mo-h">Conversaciones abiertas · 14 días (verde cerrada, naranja sin cerrar)</h2>
            <div className="mo-bars">
              {bars.map((b) => (
                <div className="mo-bar" key={b.day} title={`${dayLabel(b.day)}: ${b.ok} cerradas, ${b.open} sin cerrar`}>
                  <small>{b.ok + b.open || ''}</small>
                  <u style={{ height: (b.open / max) * 60, background: 'var(--mo-or)' }} /><u style={{ height: (b.ok / max) * 60, background: 'var(--mo-gr)' }} /><u style={{ height: 2, background: 'rgba(255,255,255,.14)' }} />
                  <small>{Number(b.day.slice(8))}</small>
                </div>
              ))}
            </div>
          </section>

          <section className="mo-w">
            <div className="mo-tools">
              <h2 className="mo-h" style={{ margin: 0 }}>{filter ? STATE[filter][0] : 'Ejecuciones'} · {list.length}</h2>
              <input className="mo-in" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(10); }} placeholder="Buscar código o título" aria-label="Buscar ejecución" />
            </div>
            <div className="mo-row th"><span>Código</span><span>Tarea</span><span>Cuándo</span><span>Estado</span><span>Duró</span><span /></div>
            {list.length === 0 && <div className="mo-mu">Nada con este filtro.</div>}
            {list.slice(0, limit).map((r) => {
              const { item, kind } = r;
              const events = open === item.id ? timeline(plan, item) : null;
              const mins = runMinutes(item);
              return (
                <div key={item.id}>
                  <div className="mo-row">
                    <span className="mo-mono mo-code">{(item.dev && item.dev.code) || '·'}</span>
                    <button type="button" className="mo-name" aria-expanded={open === item.id} onClick={() => { setOpen(open === item.id ? null : item.id); setSlot(''); }}>
                      {item.text}<small>{name(item.area)}{item.deploy ? ' · subida a main' : ''} · {open === item.id ? 'cerrar ▴' : 'ver cambios ▾'}</small>
                    </button>
                    <span className="mo-mono">{when(item.day, item.at)}</span>
                    <span className="mo-pill" style={{ '--c': STATE[kind][2] }}><i className="mo-dot" />{STATE[kind][1]}</span>
                    <span className="mo-mono mo-dur">{mins ? `${mins} min` : '—'}</span>
                    <span className="mo-acts">{actions(r)}</span>
                  </div>
                  {events && (
                    <div className="mo-drawer">
                      {!item.done && !item.deploy && (
                        <div className="mo-move">
                          <span className="mo-mu">Mover a</span>
                          <input className="mo-in" type="datetime-local" aria-label="Nuevo día y hora" value={slot || (/^\d{4}/.test(item.day) && typeof item.at === 'number' ? `${item.day}T${fmtMin(item.at).padStart(5, '0')}` : '')} onChange={(e) => setSlot(e.target.value)} />
                          {btn('Guardar hora', () => { if (!slot) return; const [d, t] = slot.split('T'); const [h, m] = t.split(':').map(Number); act((p) => reschedule(p, item.id, d, h * 60 + m), 'Hora guardada.'); setSlot(''); })}
                        </div>
                      )}
                      <div className="mo-scroll"><table className="mo-table">
                        <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué pasó</th></tr></thead>
                        <tbody>
                          {events.length === 0 && <tr><td colSpan={3} className="mo-mu">Sin cambios registrados.</td></tr>}
                          {events.map((e, i) => <tr key={`${e.t}${i}`}><td className="nw mo-mono">{stamp(e.t)}</td><td className="nw">{WHO[e.who] || e.who}</td><td>{e.text.length > 320 ? `${e.text.slice(0, 320)}…` : e.text}</td></tr>)}
                        </tbody>
                      </table></div>
                    </div>
                  )}
                </div>
              );
            })}
            {list.length > limit && <button type="button" className="mo-btn" style={{ marginTop: 8 }} onClick={() => setLimit(limit + 20)}>Ver más</button>}
          </section>

          <div className="mo-two">
            <section className="mo-w">
              <div className="mo-tools"><h2 className="mo-h" style={{ margin: 0 }}>Lo que movió el último replanificado</h2>{moves.length > 1 && btn('Deshacer todo', () => act(undoRollover, 'Todo volvió a como estaba.'), { k: 'undoall' })}</div>
              {moves.length === 0 ? <div className="mo-mu">No hay movimientos.</div> : (
                <div className="mo-scroll"><table className="mo-table">
                  <thead><tr><th>Tarea</th><th>Antes</th><th>Ahora</th><th /></tr></thead>
                  <tbody>{moves.map((m) => <tr key={m.id}><td>{m.title}<div className="mo-mu mo-mono">{name(m.area)}</div></td><td className="nw mo-mono mo-from">{when(m.from.day, m.from.at)}</td><td className="nw mo-mono mo-to">{when(m.to.day, m.to.at)}</td><td>{btn('Deshacer', () => act((p) => undoMove(p, m.id), 'Volvió a su hora anterior.'))}</td></tr>)}</tbody>
                </table></div>
              )}
            </section>
            <section className="mo-w">
              <h2 className="mo-h">Sin mover, decides tú</h2>
              {left.length === 0 && <div className="mo-mu">Nada pendiente de decidir.</div>}
              <ul className="mo-list mo-left">{left.map((l) => <li key={l.id}><span>{l.title}<div className="mo-mu mo-mono">{l.why}</div></span><span className="mo-acts">{btn('Mañana', () => act((p) => leftTomorrow(p, l.id), 'Movida a mañana.'))}{btn('Hecha', () => act((p) => leftDone(p, l.id), 'Marcada como hecha.'))}</span></li>)}</ul>
              <a className="mo-a" href="/?view=planner&tab=motor">Ver todo en Motor →</a>
            </section>
          </div>

          <section className="mo-w">
            <div className="mo-tools">
              <h2 className="mo-h" style={{ margin: 0 }}>Buzón · {toHub ? `${toHub} sin ver` : 'al día'}</h2>
              <button type="button" className="mo-btn" disabled={!toHub} onClick={() => onChange((p) => markRead(p, { dir: 'to_hub' }).plan)}><CheckCheck size={14} /> Marcar vistos</button>
            </div>
          <Widget id="iris.notes" def="plata" name="Buzón">
            {notes.length === 0 && <div className="ir-empty">Todavía no hay notas. Aparecen cuando IRIS mueve algo, encarga algo o reporta un avance.</div>}
            {notes.map((n) => (
              <div className="ir-row" key={n.id} style={n.read ? { opacity: 0.6 } : undefined}>
                <i className="ir-dot" style={{ background: dot(n.area) }} />
                <div>
                  <div className={`ir-tt${n.read ? '' : ' ir-unread'}`}>{n.text.length > 280 ? `${n.text.slice(0, 280)}…` : n.text}</div>
                  <div className="ir-meta">{name(n.area)} · {KIND_ES[n.kind] || n.kind} · {n.dir === 'to_hub' ? 'hacia ti' : 'hacia el área'} · {stamp(n.t)}</div>
                </div>
                <span className="ir-pill">{n.read ? 'leída' : 'nueva'}</span>
              </div>
            ))}
          </Widget>
          </section>
        </div>
        {toast && <div className="mo-toast" role="status">{toast}</div>}
      </div>
    </WidgetProvider>
  );
}
