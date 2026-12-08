import React from 'react';
import { Check } from 'lucide-react';
import { Card } from './Card';
import { todayActions, toggleLog, sysOf } from '../lib/goalSystems';
import { groceryOf, summary } from '../lib/grocery';
import { daysBetween, AREA_COLORS } from '../lib/areaPlan';

// The weekly actions of the objectives, to tick for today: what feeds the centre of the map.
export function TodayActions({ plan, today, onChange }) {
  const list = todayActions(plan, today);
  return (
    <Card href="/objetivos" title="Mis objetivos hoy">
      {list.length === 0 && <div className="mo-mu">Entra a un objetivo y ponle sus acciones de la semana.</div>}
      <ul className="mo-list mo-today ta-list">
        {list.slice(0, 7).map(({ area, goal, action, done, week }) => {
          const logged = (((sysOf(goal) || {}).log || {})[action.id] || []).includes(today);
          return (
            <li key={`${goal.id}:${action.id}`} className={done ? 'done' : ''} style={{ gridTemplateColumns: '20px minmax(0,1fr) auto' }}>
              <button type="button" role="checkbox" aria-checked={done} className="mo-check" aria-label={`Hecho hoy: ${action.text}`} disabled={done && !logged} title={done && !logged ? 'Ya cuenta por tu calendario' : undefined} onClick={() => onChange((p) => toggleLog(p, goal.id, action.id, today))}><Check size={12} /></button>
              <span className="mo-t" style={{ borderLeft: `2px solid ${AREA_COLORS[area.c % AREA_COLORS.length]}`, paddingLeft: 7 }}>{action.text}</span>
              <span className="mo-mono mo-mu">{week}/{action.perWeek}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function GroceryCard({ plan, today }) {
  const need = groceryOf(plan).items.filter((i) => i.need);
  const s = summary(plan, today);
  return (
    <Card href="/super" title="Súper">
      <div>{need.length ? `${need.length} en la lista` : 'Lista vacía'}</div>
      <div className="mo-mu">{need.slice(0, 4).map((i) => i.name).join(', ')}{need.length > 4 ? '…' : ''}</div>
      {s.lastTrip && <div className="mo-mu mo-mono">última compra hace {daysBetween(s.lastTrip, today)} días · {s.trips} este mes</div>}
    </Card>
  );
}
