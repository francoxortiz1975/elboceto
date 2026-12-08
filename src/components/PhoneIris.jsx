import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './PhoneHome.css';
import { useNow, ago, Countdown } from './MandoWidgets';
import { AREA_COLORS, fmtMin, isoOf } from '../lib/areaPlan';
import { notesOf, markRead, unreadFor } from '../lib/iris';
import { macOf } from '../lib/macStatus';
import { runs, runMinutes, timeline, runNow, pause, resume, reschedule, markDone, lastNight, undoMove, replanNow, stillLeft, leftTomorrow, leftDone } from '../lib/irisControl';
import { undoRollover } from '../lib/scheduler/rollover';
import { STATE, WHO, KIND_ES, stamp, when } from '../lib/irisLabels';
import { NightControl } from './NightControl';

const TABS = [['queued', 'En cola', ['queued', 'paused']], ['open', 'Sin cerrar', ['open', 'missed']], ['done', 'Cerradas', ['ok', 'manual']]];

// IRIS on the phone: the next replan, three counts that are also the tabs, one card per conversation with big buttons,
// then what moved last night and the mailbox, folded away.
export function PhoneIris({ plan, onChange }) {
  const now = useNow(30000);
  const today = isoOf(now);
  const byId = useMemo(() => Object.fromEntries(plan.areas.map((a) => [a.id, a])), [plan.areas]);
  const area = (id) => (byId[id] ? byId[id].name : '—');
  const dot = (id) => AREA_COLORS[(byId[id] ? byId[id].c : 6) % AREA_COLORS.length];
  const [tab, setTab] = useState('queued');
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(6);
  const [ask, setAsk] = useState(null);
  const [toast, setToast] = useState('');
  const [slot, setSlot] = useState('');
  const [folds, setFolds] = useState({});
  const all = useMemo(() => runs(plan), [plan]);
  const of = (kinds) => all.filter((r) => kinds.includes(r.kind));
  const list = of(TABS.find((t) => t[0] === tab)[2]);
  const night = lastNight(plan);
  const moves = (night && night.moves) || [];
  const left = stillLeft(plan, today);
  const mac = macOf(plan);
  const stale = !mac || now - Date.parse(mac.t) > 25 * 60000;
  const toHub = unreadFor(plan, { dir: 'to_hub' }).length;
  const notes = [...notesOf(plan)].reverse().slice(0, 20);
  const say = (text) => { setToast(text); setTimeout(() => setToast((t) => (t === text ? '' : t)), 3200); };
  const act = (fn, text) => { setAsk(null); onChange(fn); if (text) say(text); };
  // what spends Claude usage or rewrites the plan asks once more
  const btn = (label, onClick, { k, cls = '' } = {}) => (
    <button type="button" className={`mo-btn ${k && ask === k ? 'ask' : cls}`} onClick={() => { if (!k || ask === k) { onClick(); return; } setAsk(k); setTimeout(() => setAsk((x) => (x === k ? null : x)), 4000); }}>{k && ask === k ? '¿Seguro? Toca otra vez' : label}</button>
  );
  const actions = ({ item, kind }) => {
    const go = (label, cls) => !item.deploy && btn(label, () => act((p) => runNow(p, item.id), 'En cola para ahora. Se abre en tu Mac en un minuto.'), { k: `run:${item.id}`, cls });
    if (kind === 'queued') return <>{go('Correr ya', 'go')}{btn('Pausar', () => act((p) => pause(p, item.id), 'En pausa.'))}</>;
    if (kind === 'paused') return <>{btn('Reanudar', () => act((p) => resume(p, item.id), 'De vuelta en la cola.'), { cls: 'go' })}{go('Correr ya')}</>;
    if (kind === 'open') return <>{btn('Marcar hecha', () => act((p) => markDone(p, item.id), 'Marcada como hecha.'), { cls: 'go' })}{go('Repetir')}</>;
    if (kind === 'missed') return go('Correr ya', 'go');
    return item.dev && item.dev.deployed ? <span className="mo-mu mo-mono">ya en main</span> : go('Repetir');
  };
  const fold = (key, title, count, children) => (
    <section className="mo-w">
      <button type="button" className="ph-fold" aria-expanded={!!folds[key]} onClick={() => setFolds({ ...folds, [key]: !folds[key] })}><span className="mo-h">{title}</span><span className="mo-mu">{count}</span><ChevronDown size={16} className={folds[key] ? 'up' : ''} /></button>
      {folds[key] && <div className="ph-folded">{children}</div>}
    </section>
  );

  return (
    <div className="nx-root mo-root embed">
      <div className="mo-hud ph">
        <header className="ph-head"><div><div className="mo-mono" style={{ color: stale ? 'var(--mo-or)' : 'var(--mo-gr)' }}>{mac ? `Mac visto ${ago(mac.t, now)}` : 'Mac: sin señal'}</div><h1>IRIS</h1></div></header>

        <section className="mo-w ph-next">
          <div><div className="mo-mu">Próximo replanificado</div><Countdown /></div>
          {btn('Replanificar ahora', () => act((p) => replanNow(p).plan, 'Replanificado.'), { k: 'replan' })}
        </section>

        <NightControl plan={plan} now={now} onChange={onChange} />

        <div className="ph-tabs" role="tablist">
          {TABS.map(([k, label, kinds]) => (
            <button type="button" role="tab" key={k} aria-selected={tab === k} onClick={() => { setTab(k); setLimit(6); setOpen(null); }}>
              <b style={{ color: k === 'open' ? 'var(--mo-or)' : k === 'done' ? 'var(--mo-gr)' : undefined }}>{of(kinds).length}</b>{label}
            </button>
          ))}
        </div>

        {list.length === 0 && <div className="mo-w mo-mu">Nada aquí.</div>}
        {list.slice(0, limit).map((r) => {
          const { item, kind } = r;
          const events = open === item.id ? timeline(plan, item) : null;
          const mins = runMinutes(item);
          return (
            <section className="mo-w ph-run" key={item.id}>
              <button type="button" className="ph-runtop" aria-expanded={!!events} onClick={() => { setOpen(events ? null : item.id); setSlot(''); }}>
                <span className="mo-mu mo-mono">{item.dev && item.dev.code ? `${item.dev.code} · ` : ''}{when(item.day, item.at)}{mins ? ` · ${mins} min` : ''}</span>
                <span>{item.text}</span>
                <span className="ph-meta"><span className="mo-pill" style={{ '--c': STATE[kind][2] }}><i className="mo-dot" />{STATE[kind][1]}</span><small className="mo-mu">{area(item.area)} · {events ? 'cerrar ▴' : 'ver cambios ▾'}</small></span>
              </button>
              <div className="ph-acts">{actions(r)}</div>
              {events && (
                <div className="ph-events">
                  {!item.done && !item.deploy && (
                    <div className="mo-move">
                      <input className="mo-in" type="datetime-local" aria-label="Nuevo día y hora" value={slot || (/^\d{4}/.test(item.day) && typeof item.at === 'number' ? `${item.day}T${fmtMin(item.at).padStart(5, '0')}` : '')} onChange={(e) => setSlot(e.target.value)} />
                      {btn('Mover', () => { if (!slot) return; const [d, t] = slot.split('T'); const [h, m] = t.split(':').map(Number); act((p) => reschedule(p, item.id, d, h * 60 + m), 'Hora guardada.'); setSlot(''); })}
                    </div>
                  )}
                  {events.length === 0 && <div className="mo-mu">Sin cambios registrados.</div>}
                  {events.map((e, i) => <div className="ph-ev" key={`${e.t}${i}`}><span className="mo-mu mo-mono">{stamp(e.t)} · {WHO[e.who] || e.who}</span><span>{e.text.length > 280 ? `${e.text.slice(0, 280)}…` : e.text}</span></div>)}
                </div>
              )}
            </section>
          );
        })}
        {list.length > limit && <button type="button" className="mo-btn" onClick={() => setLimit(limit + 10)}>Ver más ({list.length - limit})</button>}

        {left.length > 0 && fold('left', 'Sin mover, decides tú', left.length, left.map((l) => (
          <div className="ph-ev" key={l.id}><span>{l.title}</span><span className="mo-mu mo-mono">{l.why}</span><span className="ph-acts">{btn('Mañana', () => act((p) => leftTomorrow(p, l.id), 'Movida a mañana.'))}{btn('Hecha', () => act((p) => leftDone(p, l.id), 'Marcada como hecha.'))}</span></div>
        )))}
        {fold('moves', 'Lo que movió el replanificado', moves.length, (
          <>
            {moves.length === 0 && <div className="mo-mu">No hay movimientos.</div>}
            {moves.map((m) => <div className="ph-ev" key={m.id}><span>{m.title}</span><span className="mo-mono"><span className="mo-from">{when(m.from.day, m.from.at)}</span> → <span className="mo-to">{when(m.to.day, m.to.at)}</span></span><span className="ph-acts">{btn('Deshacer', () => act((p) => undoMove(p, m.id), 'Volvió a su hora anterior.'))}</span></div>)}
            {moves.length > 1 && btn('Deshacer todo', () => act(undoRollover, 'Todo volvió a como estaba.'), { k: 'undoall' })}
          </>
        ))}
        {fold('mail', 'Buzón', toHub ? `${toHub} sin ver` : 'al día', (
          <>
            {toHub > 0 && <button type="button" className="mo-btn" onClick={() => onChange((p) => markRead(p, { dir: 'to_hub' }).plan)}>Marcar vistos</button>}
            {notes.length === 0 && <div className="mo-mu">Todavía no hay notas.</div>}
            {notes.map((n) => <div className="ph-ev" key={n.id} style={n.read ? { opacity: 0.6 } : undefined}><span className="mo-mu mo-mono" style={{ color: dot(n.area) }}>{area(n.area)} · {KIND_ES[n.kind] || n.kind} · {stamp(n.t)}</span><span>{n.text.length > 240 ? `${n.text.slice(0, 240)}…` : n.text}</span></div>)}
          </>
        ))}
      </div>
      {toast && <div className="mo-toast" role="status">{toast}</div>}
    </div>
  );
}
