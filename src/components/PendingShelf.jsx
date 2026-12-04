import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { shelfGroups, shelfTotals } from '../lib/shelf';
import { AREA_COLORS, AREA_DRAG_TYPE, isoOf, uid, dayLabel } from '../lib/areaPlan';
import './PendingShelf.css';

const KEY = 'el_boceto_shelf_v1';
const TAG = { late: 'atrasado', today: 'hoy' };

function Row({ entry, onToggle }) {
  const { item, kind } = entry;
  return (
    <li className="sh-row" draggable={!item.lock} data-testid="shelf-row"
      onDragStart={(e) => { e.dataTransfer.setData(AREA_DRAG_TYPE, item.id); e.dataTransfer.effectAllowed = 'move'; }}>
      <button type="button" className="sh-chk" aria-label={`Marcar hecho: ${item.text || 'sin título'}`} onClick={() => onToggle(item.id)} />
      <span className="sh-txt" title={item.text}>{item.text || 'sin título'}</span>
      {TAG[kind] && <span className={`sh-tag ${kind}`}>{kind === 'late' ? dayLabel(item.day).replace(/^\S+ /, '') : TAG[kind]}</span>}
    </li>
  );
}

// A fixed row of stacks, one per area, above every planner view. Drag a row onto the calendar to give it a time; tap a stack to open it.
export function PendingShelf({ plan, onChange }) {
  const today = isoOf(new Date());
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } });
  const [open, setOpen] = useState(null); // area id of the open stack
  const [text, setText] = useState('');
  useEffect(() => { try { localStorage.setItem(KEY, hidden ? 'off' : 'on'); } catch { /* storage unavailable */ } }, [hidden]);
  const groups = shelfGroups(plan, today);
  const t = shelfTotals(groups);
  const current = groups.find((g) => g.area.id === open) || null;
  const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
  const toggle = (id) => onChange((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, done: true } : i)) }));
  const add = (day) => {
    const v = text.trim();
    if (!v || !current) return;
    onChange((p) => ({ ...p, items: [...p.items, { id: uid(), area: current.area.id, text: v, done: false, day, at: 'any' }] }));
    setText('');
  };
  const summary = [t.late ? `${t.late} atrasados` : '', `hoy sin hora ${t.today}`, `sin fecha ${t.later}`].filter(Boolean).join(' · ');

  return (
    <section className="sh" aria-label="Pendientes sin hora">
      <div className="sh-head">
        <span><b>Pendientes</b> <small>{groups.length ? summary : 'nada sin hora'}</small></span>
        <button type="button" className="sh-link" aria-expanded={!hidden} onClick={() => { setHidden((v) => !v); setOpen(null); }}>
          {hidden ? <>Mostrar <ChevronDown size={14} /></> : <>Ocultar <ChevronUp size={14} /></>}
        </button>
      </div>
      {!hidden && groups.length > 0 && (
        <div className="sh-row-of-stacks">
          {groups.map((g) => (
            <div key={g.area.id} className={`sh-stack${open === g.area.id ? ' open' : ''}`} style={{ '--c': colorOf(g.area) }}>
              <button type="button" className="sh-name" aria-expanded={open === g.area.id} onClick={() => { setOpen(open === g.area.id ? null : g.area.id); setText(''); }}>
                <i />{g.area.name}<span>{g.items.length}</span>
              </button>
              <ul>{g.items.slice(0, 2).map((x) => <Row key={x.item.id} entry={x} onToggle={toggle} />)}</ul>
              {g.items.length > 2 && <button type="button" className="sh-more" onClick={() => setOpen(g.area.id)}>+{g.items.length - 2} más</button>}
            </div>
          ))}
        </div>
      )}
      {!hidden && current && (
        <div className="sh-panel" style={{ '--c': colorOf(current.area) }}>
          <form className="sh-add" onSubmit={(e) => { e.preventDefault(); add('later'); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Nueva tarea en ${current.area.name}…`} aria-label="Nueva tarea" autoFocus />
            <button type="submit">Sin fecha</button>
            <button type="button" onClick={() => add(today)}>Hoy</button>
            <button type="button" className="sh-link" onClick={() => setOpen(null)}>Cerrar</button>
          </form>
          <ul className="sh-all">{current.items.map((x) => <Row key={x.item.id} entry={x} onToggle={toggle} />)}</ul>
        </div>
      )}
    </section>
  );
}
