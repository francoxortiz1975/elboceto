import React from 'react';
import { AREA_COLORS, fmtMin } from '../lib/areaPlan';
import { weekGrid } from '../lib/mando';

const DAY = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

// The week at a glance: areas by days, one coloured bar per block (faded when done, outlined for classes). The whole card opens the week.
export function WeekGlance({ plan, now, onOpen }) {
  const { days, today, rows } = weekGrid(plan, now);
  const label = (i) => `${typeof i.at === 'number' ? `${fmtMin(i.at)} ` : ''}${i.text}${i.done ? ' (hecho)' : ''}`;
  return (
    <a className="mo-w mo-week" href="/?view=planner&tab=week" aria-label="Abrir la semana en grande" onClick={onOpen ? (e) => { e.preventDefault(); onOpen(); } : undefined}>
      <span className="mo-weekhead"><span className="mo-h">Esta semana</span><span className="mo-a">Ver en grande →</span></span>
      <table>
        <thead><tr><th />{days.map((d, k) => <th key={d} className={d === today ? 'now' : ''}>{DAY[k]} {Number(d.slice(8))}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ area, cells }) => (
            <tr key={area.id} style={{ '--c': AREA_COLORS[area.c % AREA_COLORS.length] }}>
              <th scope="row">{area.name}</th>
              {cells.map((list, k) => (
                <td key={days[k]} className={days[k] === today ? 'now' : days[k] < today ? 'past' : ''}>
                  {list.map(({ item, cls }) => <i key={item.id} className={`${item.done ? 'done' : ''}${cls ? ' cls' : ''}`} title={label(item)} />)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <span className="mo-mu mo-mono">lleno: pendiente · apagado: hecho · contorno: clase</span>
    </a>
  );
}
