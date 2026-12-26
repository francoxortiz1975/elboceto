import React, { useMemo, useState } from 'react';
import { Palette } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './AreasView.css';
import { Widget, WidgetProvider } from '../ui/Widget';
import { AREA_COLORS, isoOf } from '../lib/areaPlan';
import { GROUPS } from '../lib/nav';
import { medilyftArea, sumayArea } from '../lib/panels';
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

// Areas: the same two blocks as the side bar and the phone menu, as a plain grid. "Áreas" are the places you work (with what is left
// today); "Vida" are your own tools. Tap a tile to open its page.
const VIDA_COLOR = { Finanzas: 'verde', Comida: 'naranja', 'Súper': 'azul', Viajes: 'violeta', 'Future projects': 'naranja', IRIS: 'violeta', Motor: 'plata' };
// IRIS opens inside the phone app, not on its own address
const OPEN_AT = { IRIS: '/?view=iris' };
export function AreasView({ plan, onChange }) {
  const [edit, setEdit] = useState(false);
  const today = isoOf(new Date());
  const now = new Date();
  // what is left today in the plan area behind each tile
  const left = useMemo(() => {
    const idOf = { School: 'school', MediLyft: (medilyftArea(plan) || {}).id, Sumay: (sumayArea(plan) || {}).id };
    const out = {};
    Object.entries(idOf).forEach(([label, id]) => {
      if (!id) return;
      out[label] = plan.items.filter((i) => i.area === id && !i.done && (i.day === today || (i.day < today && /^\d{4}-/.test(i.day || '')))).length;
    });
    return out;
  }, [plan, today]);
  const colorOf = (label) => { const a = plan.areas.find((x) => x.id === (label === 'School' ? 'school' : (label === 'MediLyft' ? (medilyftArea(plan) || {}).id : (sumayArea(plan) || {}).id))); return AREA_COLORS[(a ? a.c : 0) % AREA_COLORS.length]; };
  const blocks = GROUPS.filter((g) => ['Áreas', 'Vida', ''].includes(g.title)); // the same blocks as the side bar; the last has no title
  const go = (href) => { if (!edit) window.location.href = href; };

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
          {blocks.map((g) => (
            <section key={g.title || 'more'} aria-label={g.title || 'Más'}>
              {g.title && <div className="ir-sec">{g.title}</div>}
              <div className="av-grid">
                {g.items.map(({ label, icon: Icon, href }) => {
                  const isArea = g.title === 'Áreas';
                  const n = left[label];
                  return (
                    <Widget key={label} id={`area.${label}`} def={isArea ? keyForHex(colorOf(label)) : (VIDA_COLOR[label] || 'plata')} name={label} tint className="av-tile">
                      <button type="button" className="av-main" onClick={() => go(OPEN_AT[label] || href)} aria-label={`Abrir ${label}`}>
                        <Icon size={22} strokeWidth={1.7} />
                        <div className="nx-title">{label}</div>
                        {isArea && <div className="nx-sub">{n ? `${n} por hacer` : 'Al día'}</div>}
                      </button>
                    </Widget>
                  );
                })}
              </div>
            </section>
          ))}
          <div className="av-pad" />
        </div>
      </div>
    </WidgetProvider>
  );
}
