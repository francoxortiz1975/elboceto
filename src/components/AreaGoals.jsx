import React, { useState } from 'react';
import { Check, Plus, Trash2, Pencil } from 'lucide-react';
import { goalsOf, addGoal, editGoal, deleteGoal } from '../lib/goals';
import { dayLabel } from '../lib/areaPlan';

// The objectives of one area: write them, give them a date if they have one, tick them off. Click the text to change it.
export function AreaGoals({ plan, areaId, areaName, onChange }) {
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ text: '', date: '' });
  const goals = goalsOf(plan, areaId);
  const add = (e) => { e.preventDefault(); if (!text.trim()) return; onChange((p) => addGoal(p, areaId, text, date)); setText(''); setDate(''); };
  const save = (e) => { e.preventDefault(); onChange((p) => editGoal(p, editing, draft)); setEditing(null); };
  return (
    <div className="mo-goals">
      {goals.length === 0 && <div className="mo-mu">Sin objetivos todavía.</div>}
      <ul className="mo-list">
        {goals.map((g) => (
          <li key={g.id} className={g.done ? 'done' : ''}>
            <button type="button" role="checkbox" aria-checked={!!g.done} aria-label={`${g.done ? 'Reabrir' : 'Cumplido'}: ${g.text}`} className="mo-check" onClick={() => onChange((p) => editGoal(p, g.id, { done: !g.done }))}><Check size={12} /></button>
            {editing === g.id ? (
              <form className="mo-goalform" onSubmit={save} onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }}>
                <input className="mo-in" autoFocus value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} aria-label="Objetivo" maxLength={200} />
                <input className="mo-in" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} aria-label="Fecha del objetivo" />
                <button type="submit" className="mo-btn go">Guardar</button>
                <button type="button" className="mo-btn" aria-label={`Borrar: ${g.text}`} onClick={() => { onChange((p) => deleteGoal(p, g.id)); setEditing(null); }}><Trash2 size={14} /></button>
              </form>
            ) : (
              <span className="mo-goalrow">
                <a className="mo-goaltext" href={`/objetivos/${g.id}`} title="Abrir el objetivo">
                  <span className="mo-t">{g.text}</span>{g.date && <small className="mo-mu mo-mono">para {dayLabel(g.date)}</small>}
                </a>
                <button type="button" className="mo-goaledit" aria-label={`Editar: ${g.text}`} onClick={() => { setEditing(g.id); setDraft({ text: g.text, date: g.date || '' }); }}><Pencil size={13} /></button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <form className="mo-goalform" onSubmit={add}>
        <input className="mo-in" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Nuevo objetivo para ${areaName}…`} aria-label={`Nuevo objetivo para ${areaName}`} maxLength={200} />
        <input className="mo-in" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Fecha (opcional)" title="Fecha (opcional)" />
        <button type="submit" className="mo-btn go" disabled={!text.trim()}><Plus size={14} /> Añadir</button>
      </form>
    </div>
  );
}
