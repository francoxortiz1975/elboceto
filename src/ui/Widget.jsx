import React, { createContext, useContext, useState } from 'react';
import { Sheet } from './Sheet';
import { WIDGET_COLORS, widgetColor, widgetKey, widgetStyle, setWidgetColor } from './widgetColors';

const Ctx = createContext({ plan: null, edit: false, pick: () => {} });

// Wrap a screen in this: widgets read their color from plan.ui.widgets, and in edit mode a tap on a widget opens the color picker.
export function WidgetProvider({ plan, onChange, edit, children }) {
  const [sel, setSel] = useState(null); // { id, def, name }
  const value = { plan, edit, pick: (w) => setSel(w) };
  return (
    <Ctx.Provider value={value}>
      {children}
      {sel && (
        <ColorSheet
          name={sel.name} current={widgetKey(plan, sel.id, sel.def)} def={sel.def}
          onPick={(key) => onChange((p) => setWidgetColor(p, sel.id, key === sel.def ? null : key))}
          onReset={() => onChange((p) => setWidgetColor(p, sel.id, null))}
          onClose={() => setSel(null)}
        />
      )}
    </Ctx.Provider>
  );
}

// A glass card with its own color. id: a stable name ("fin.hero"); def: the default color key.
export function Widget({ id, def = 'plata', name, tint = false, pad = true, className = '', style, children, ...rest }) {
  const { plan, edit, pick } = useContext(Ctx);
  const color = widgetColor(plan, id, def);
  const onClickCapture = edit ? (e) => { e.preventDefault(); e.stopPropagation(); pick({ id, def, name: name || id }); } : undefined;
  return (
    <div data-wid={id} className={`nx-w${tint ? ' tint' : ''}${pad ? ' pad' : ''} ${className}`} style={{ ...widgetStyle(color), ...style }} onClickCapture={onClickCapture} {...rest}>
      {children}
    </div>
  );
}

function ColorSheet({ name, current, def, onPick, onReset, onClose }) {
  return (
    <Sheet title={`Color · ${name}`} onClose={onClose}>
      <div className="nx-swatches" role="group" aria-label="Colores">
        {WIDGET_COLORS.map((c) => (
          <button key={c.key} type="button" aria-pressed={current === c.key} onClick={() => onPick(c.key)}>
            <i style={{ background: `linear-gradient(145deg, ${c.a1}, ${c.a2})` }} />{c.name}{c.key === def ? ' · por defecto' : ''}
          </button>
        ))}
      </div>
      <div className="nx-actions">
        <button type="button" className="nx-btn" onClick={onReset}>Volver al color por defecto</button>
        <button type="button" className="nx-btn solid" onClick={onClose}>Listo</button>
      </div>
    </Sheet>
  );
}
