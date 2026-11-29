import React, { useMemo } from 'react';
import { CheckCheck } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './AreasView.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { AREA_COLORS, dayLabel, fmtMin, isoOf } from '../lib/areaPlan';
import { notesOf, markRead, unreadFor } from '../lib/iris';
import { isAutoStart, stateOf, LAUNCH_STATE_ES } from '../lib/irisLaunch';

const KIND_ES = { note: 'nota', order: 'encargo', change: 'cambio', report: 'avance' };
const stamp = (t) => { const d = new Date(t); return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// IRIS on the phone: what IRIS has been asked to open on its own, and the mailbox between the command center and each area's conversation.
export function IrisView({ plan, onChange }) {
  const today = isoOf(new Date());
  const byId = useMemo(() => Object.fromEntries(plan.areas.map((a) => [a.id, a])), [plan.areas]);
  const dot = (id) => AREA_COLORS[(byId[id] ? byId[id].c : 6) % AREA_COLORS.length];
  const name = (id) => (byId[id] ? byId[id].name : '—');
  const toHub = unreadFor(plan, { dir: 'to_hub' }).length;
  const notes = [...notesOf(plan)].reverse().slice(0, 30);
  const auto = plan.items
    .filter((i) => isAutoStart(i) && (i.day >= today || stateOf(i) !== 'pending'))
    .sort((a, b) => (`${a.day}${String(a.at).padStart(5, '0')}` < `${b.day}${String(b.at).padStart(5, '0')}` ? -1 : 1))
    .slice(0, 14);
  const pillClass = (s) => (s === 'launched' ? 'ok' : s === 'missed' ? 'bad' : '');

  return (
    <WidgetProvider plan={plan} onChange={onChange} edit={false}>
      <div className="nx-root embed">
        <div className="nx-page av-page">
          <div className="nx-top">
            <div>
              <div className="nx-eyebrow">{toHub ? `${toHub} ${toHub === 1 ? 'avance sin ver' : 'avances sin ver'}` : 'Sin avances nuevos'}</div>
              <h1 className="nx-h1">IRIS</h1>
            </div>
            <button type="button" className="nx-iconbtn" disabled={!toHub} aria-label="Marcar avances como vistos" title="Marcar avances como vistos" onClick={() => onChange((p) => markRead(p, { dir: 'to_hub' }).plan)}>
              <CheckCheck />
            </button>
          </div>

          <div className="ir-sec">Se abren solas</div>
          <Widget id="iris.auto" def="azul" name="Se abren solas" tint>
            {auto.length === 0 && <div className="ir-empty">No hay bloques programados para abrirse solos.</div>}
            {auto.map((i) => (
              <div className="ir-row" key={i.id}>
                <i className="ir-dot" style={{ background: dot(i.area) }} />
                <div>
                  <div className="ir-tt">{i.text}</div>
                  <div className="ir-meta">{name(i.area)} · {i.day === 'later' ? 'más adelante' : dayLabel(i.day)}{typeof i.at === 'number' ? ` ${fmtMin(i.at)}` : ''}</div>
                </div>
                <span className={`ir-pill ${pillClass(stateOf(i))}`}>{LAUNCH_STATE_ES[stateOf(i)] || stateOf(i)}</span>
              </div>
            ))}
          </Widget>

          <div className="ir-sec">Buzón</div>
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
          <div className="av-pad" />
        </div>
      </div>
    </WidgetProvider>
  );
}
