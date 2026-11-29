import React, { useState, useRef, useEffect } from 'react';
import { addInbox, editInbox, removeInbox, freshNotes, ago, WHENS, dayFor, classifyInbox, unclassifyInbox, proposeStale, acceptProposals, touchInbox, STALE_DAYS } from '../lib/inbox';
import { AREA_COLORS, isoOf, daysBetween } from '../lib/areaPlan';
import './MobileDayView.css'; // sheet, area chips and toast share the day view look
import './InboxView.css';

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DOW_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const dayText = (iso, today) => {
  const n = daysBetween(today, iso);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  return `el ${DOW[new Date(`${iso}T00:00:00`).getDay()]}`;
};
const dayShort = (iso) => { const d = new Date(`${iso}T00:00:00`); return `${DOW_SHORT[d.getDay()]} ${d.getDate()}`; };

// Phone inbox. Capture: write a line, Enter, cursor stays. Classify: Urgente / Hoy / Mañana / Esta semana, then pick the area.
// Notes left a week without classifying are probably not urgent: they come up in a "to place" panel with a proposed area and day
// (simple rules, no AI); you accept all, change an area, or leave one. Every move has an undo notice.
export function InboxView({ plan, onChange }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(null); // { id, text }
  const [pick, setPick] = useState(null); // { note, when } (a button) or { note, proposal } (change a proposed area)
  const [override, setOverride] = useState({}); // noteId -> area chosen for a proposal
  const [toast, setToast] = useState(null); // { text, undo }
  const input = useRef(null);
  const timer = useRef(null);
  const now = Date.now();
  const today = isoOf(new Date());
  const list = freshNotes(plan, now);
  const proposals = proposeStale(plan, now, today);
  const areas = plan.areas || [];
  const areaOf = (id) => areas.find((a) => a.id === id);
  const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];

  useEffect(() => () => clearTimeout(timer.current), []);

  const notify = (msg, undo) => {
    clearTimeout(timer.current);
    setToast({ text: msg, undo });
    timer.current = setTimeout(() => setToast(null), 8000);
  };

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
    let result = { itemId: null };
    onChange((p) => { result = classifyInbox(p, note.id, when, areaId, today); return result.plan; });
    setPick(null);
    const area = areaOf(areaId);
    notify(`“${note.text}” → ${area ? area.name : ''}, ${when === 'urgent' ? 'urgente hoy' : dayText(dayFor(plan, when, today), today)}`,
      () => result.itemId && onChange((p) => unclassifyInbox(p, note, result.itemId)));
  };

  const accept = (list2) => {
    if (!list2.length) return;
    let result = { placed: [] };
    onChange((p) => { result = acceptProposals(p, list2, override); return result.plan; });
    const n = list2.length;
    notify(n === 1 ? `“${list2[0].note.text}” ubicada` : `${n} notas ubicadas`, () => onChange((p) => result.placed.reduce((acc, x) => unclassifyInbox(acc, x.note, x.itemId), p)));
  };

  const chooseArea = (areaId) => {
    if (pick.proposal) { setOverride((o) => ({ ...o, [pick.note.id]: areaId })); setPick(null); } else classify(areaId);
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

      <div className="ib-scroll">
        {proposals.length > 0 && (
          <section className="ib-old" aria-label="Notas viejas por ubicar">
            <div className="ib-oldhead">
              <div>
                <strong>Para ubicar</strong>
                <small>Llevan más de {STALE_DAYS} días sin clasificar: seguro no son urgentes. Propongo un área y un día de la próxima semana.</small>
              </div>
              <button type="button" className="ib-all" onClick={() => accept(proposals)}>Aceptar todo ({proposals.length})</button>
            </div>
            <ul className="ib-olist">
              {proposals.map((pr) => {
                const area = areaOf(override[pr.note.id] || pr.areaId);
                const unsure = !override[pr.note.id] && !pr.sure;
                return (
                  <li key={pr.note.id} className="ib-orow">
                    <div className="ib-otext"><span>{pr.note.text}</span><small>{ago(pr.note.at)}</small></div>
                    <div className="ib-oplace">
                      <button type="button" className="md-chip" style={{ '--c': area ? colorOf(area) : undefined }} onClick={() => setPick({ note: pr.note, proposal: true })} aria-label="Cambiar el área">
                        <i />{area ? area.name : 'Elegir área'}
                      </button>
                      <span className="ib-oday">{dayShort(pr.day)}</span>
                    </div>
                    {unsure && <p className="ib-unsure">No tenía pista del área: revísala.</p>}
                    <div className="ib-oact">
                      <button type="button" className="ib-small" onClick={() => onChange((p) => touchInbox(p, pr.note.id))}>Dejar en el Inbox</button>
                      <button type="button" className="ib-small ok" onClick={() => accept([pr])}>Aceptar</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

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
      </div>

      {pick && (
        <div className="md-back" onClick={() => setPick(null)}>
          <div className="md-sheet" role="dialog" aria-modal="true" aria-label="¿En qué área?" onClick={(e) => e.stopPropagation()}>
            <div className="md-sheet-head">
              <h2>¿En qué área?</h2>
              <button type="button" className="md-x" aria-label="Cerrar" onClick={() => setPick(null)}>×</button>
            </div>
            <p className="md-when"><b>{pick.note.text}</b><br />{pick.proposal ? 'Cambia el área propuesta' : WHENS.find((w) => w.key === pick.when).long}</p>
            <div className="md-pick" role="group" aria-label="Área">
              {areas.map((a) => (
                <button key={a.id} type="button" className="md-chip" style={{ '--c': colorOf(a) }} onClick={() => chooseArea(a.id)}>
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
          <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Deshacer</button>
        </div>
      )}
    </div>
  );
}
