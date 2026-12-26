import React, { useMemo, useState } from 'react';
import { Palette } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './AreasView.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { Ring } from '../ui/charts';
import { AREA_COLORS, isoOf } from '../lib/areaPlan';
import { hexRgb } from '../ui/widgetColors';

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

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Areas: a plain grid, one tile per area with today's progress. Tap a tile to open that area.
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

          <div className="av-grid">
            {stats.map(({ a, done, total, open }) => {
              const hex = AREA_COLORS[a.c % AREA_COLORS.length];
              return (
                <Widget key={a.id} id={`area.${a.id}`} def={keyForHex(hex)} name={a.name} tint className="av-tile">
                  <button type="button" className="av-main" onClick={() => onOpenArea(a.id)} aria-label={`Abrir ${a.name}`}>
                    <Ring frac={total ? done / total : 0} size={44}>
                      <b className="av-ringn">{total ? `${done}/${total}` : '–'}</b>
                    </Ring>
                    <div className="nx-title">{a.name}</div>
                    <div className="nx-sub">{total === 0 ? 'Nada hoy' : open.length === 0 ? 'Al día' : `${open.length} por hacer`}</div>
                  </button>
                </Widget>
              );
            })}
          </div>
          <div className="av-pad" />
        </div>
      </div>
    </WidgetProvider>
  );
}
