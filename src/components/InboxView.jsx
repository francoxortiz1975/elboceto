import React, { useState, useRef } from 'react';
import { addInbox, editInbox, removeInbox, inboxSorted, ago } from '../lib/inbox';
import './InboxView.css';

// Phone inbox, step 1: write a line, press Enter, it is saved and the cursor stays to keep writing.
// No day, hour or area is asked here: deciding comes later.
export function InboxView({ plan, onChange }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(null); // { id, text }
  const input = useRef(null);
  const list = inboxSorted(plan);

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
            <li key={n.id} className="ib-row">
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
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
