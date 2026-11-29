import React, { useState, useRef, useEffect } from 'react';
import { addInbox, editInbox, removeInbox, inboxSorted, ago, WHENS, dayFor, classifyInbox, unclassifyInbox } from '../lib/inbox';
import { AREA_COLORS, isoOf, daysBetween } from '../lib/areaPlan';
import './MobileDayView.css'; // sheet, area chips and toast share the day view look
import './InboxView.css';

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dayText = (iso, today) => {
  const n = daysBetween(today, iso);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  return `el ${DOW[new Date(`${iso}T00:00:00`).getDay()]}`;
};

// Phone inbox. Capture: write a line, Enter, cursor stays. Classify: Urgente / Hoy / Mañana / Esta semana, then pick the area.
// Nothing is decided until you tap; an undo notice follows every classification.
export function InboxView({ plan, onChange }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(null); // { id, text }
  const [pick, setPick] = useState(null); // { note, when }: choosing the area
  const [toast, setToast] = useState(null); // { text, note, itemId }
  const input = useRef(null);
  const timer = useRef(null);
  const list = inboxSorted(plan);
  const areas = plan.areas || [];
  const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];

  useEffect(() => () => clearTimeout(timer.current), []);

  const add = () => {
    if (!text.trim()) return;
    onChange((p) => addInbox(p, text));
    setText('');
    if (input.current) input.current.focus(); // keep the keyboard up: write the next one
  };
  const saveEdit = () => {
    if (editing) onChange((p) => editInbox(p, editing.id, editing.text));
    setEditing(null);
  };

  const classify = (areaId) => {
    const { note, when } = pick;
    const today = isoOf(new Date());
    let result = { itemId: null };
    onChange((p) => { result = classifyInbox(p, note.id, when, areaId, today); return result.plan; });
    setPick(null);
    const area = areas.find((a) => a.id === areaId);
    const w = WHENS.find((x) => x.key === when);
    clearTimeout(timer.current);
    // the day shown in the notice is the one the block really got (this week = the least loaded day)
    setToast({ note, itemId: result.itemId, text: `“${note.text}” → ${area ? area.name : ''}, ${when === 'urgent' ? 'urgente hoy' : dayText(dayFor(plan, when, today), today)}` });
    timer.current = setTimeout(() => setToast(null), 8000);
    return w;
  };
  const undo = () => {
    if (!toast || !toast.itemId) return;
    onChange((p) => unclassifyInbox(p, toast.note, toast.itemId));
    setToast(null);
  };

  return (
    <div className="ib-root">
      <form className="ib-capture" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input
          ref={input} className="ib-input" value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Anota lo que sea…" aria-label="Anotar en el Inbox"
          enterKeyHint="done" autoComplete="off" autoCorrect="on" maxLength={300}
        />
        <button type="submit" className="ib-add" disabled={!text.trim()} aria-label="Guardar en el Inbox">Guardar</button>
      </form>

      <div className="ib-head">
        <span>Sin clasificar</span>
        <b>{list.length}</b>
      </div>

      {list.length === 0 ? (
        <div className="ib-empty">
          <strong>Nada pendiente de ordenar.</strong>
          <span>Cuando se te ocurra algo, anótalo aquí sin pensar cuándo ni dónde.</span>
        </div>
      ) : (
        <ul className="ib-list">
          {list.map((n) => (
            <li key={n.id} className="ib-card">
              <div className="ib-row">
                {editing && editing.id === n.id ? (
                  <input
                    className="ib-edit" autoFocus value={editing.text} maxLength={300}
                    onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                    onBlur={saveEdit}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditing(null); }}
                    aria-label="Editar nota"
                  />
                ) : (
                  <button className="ib-text" onClick={() => setEditing({ id: n.id, text: n.text })}>
                    <span>{n.text}</span>
                    <small>{ago(n.at)}</small>
                  </button>
                )}
                <button className="ib-del" aria-label={`Borrar: ${n.text}`} onClick={() => onChange((p) => removeInbox(p, n.id))}>×</button>
              </div>
              <div className="ib-whens" role="group" aria-label="Cuándo">
                {WHENS.map((w) => (
                  <button key={w.key} type="button" className={`ib-when ${w.key}`} onClick={() => setPick({ note: n, when: w.key })}>{w.label}</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {pick && (
        <div className="md-back" onClick={() => setPick(null)}>
          <div className="md-sheet" role="dialog" aria-modal="true" aria-label="¿En qué área?" onClick={(e) => e.stopPropagation()}>
            <div className="md-sheet-head">
              <h2>¿En qué área?</h2>
              <button type="button" className="md-x" aria-label="Cerrar" onClick={() => setPick(null)}>×</button>
            </div>
            <p className="md-when"><b>{pick.note.text}</b><br />{WHENS.find((w) => w.key === pick.when).long}</p>
            <div className="md-pick" role="group" aria-label="Área">
              {areas.map((a) => (
                <button key={a.id} type="button" className="md-chip" style={{ '--c': colorOf(a) }} onClick={() => classify(a.id)}>
                  <i />{a.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="md-toast ib-toast" role="status">
          <span>{toast.text}</span>
          <button type="button" onClick={undo}>Deshacer</button>
        </div>
      )}
    </div>
  );
}
