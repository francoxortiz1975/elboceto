import React, { useState } from 'react';
import { isoOf, dayLabel } from '../lib/areaPlan';
import * as J from '../lib/journal';
import './Journal.css';

// Names on the page only; the conversations keep their own wording.
const NAMES = { yo: 'Tú', conversacion: 'Dev', iris: 'IRIS' };
const PARTS = [['done', 'Hecho'], ['now', 'Ahora'], ['blocked', 'Bloqueado']];
const clock = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const ago = (iso) => (iso ? `${dayLabel(isoOf(new Date(iso)))} ${clock(iso)}` : '');

// «En qué estamos»: a short note that is rewritten, one line per item.
function State({ plan, areaId, onChange }) {
  const s = J.stateOfArea(plan, areaId);
  const [draft, setDraft] = useState(null);
  const edit = () => setDraft({ done: s.done.join('\n'), now: s.now.join('\n'), blocked: s.blocked.join('\n') });
  const save = (e) => { e.preventDefault(); onChange((p) => J.setState(p, areaId, draft, 'yo')); setDraft(null); };
  return (
    <section className="tk-glass jn-state" aria-label="En qué estamos">
      <div className="jn-head">
        <h2>En qué estamos</h2>
        <small>{s.updated ? `${ago(s.updated)} · ${NAMES[s.by]}` : 'Sin escribir todavía'}</small>
        {!draft && <button type="button" className="tk-link" onClick={edit}>Editar</button>}
      </div>
      {draft ? (
        <form onSubmit={save} className="jn-form">
          {PARTS.map(([k, l]) => (
            <label key={k}><span>{l} <em>una por línea, máximo {J.LIMITS[k]}</em></span><textarea rows={k === 'done' ? 4 : 3} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>
          ))}
          <div className="jn-row"><button type="submit" className="tk-btn go">Guardar</button><button type="button" className="tk-link" onClick={() => setDraft(null)}>Cancelar</button></div>
        </form>
      ) : (
        <div className="jn-parts">
          {PARTS.map(([k, l]) => (s[k].length > 0 && (
            <div key={k} className={`jn-part ${k}`}><h3>{l}</h3><ul>{s[k].map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          )))}
        </div>
      )}
    </section>
  );
}

// SUPERCLAUDE.md: the project's standing rules, one per line, shared by every conversation.
function Rules({ plan, areaId, onChange }) {
  const r = J.rulesOf(plan, areaId);
  const [draft, setDraft] = useState(null);
  const save = (e) => { e.preventDefault(); onChange((p) => J.setRules(p, areaId, draft, 'yo')); setDraft(null); };
  const count = r.text ? r.text.split('\n').filter((l) => l.trim().startsWith('-')).length : 0;
  return (
    <details className="tk-glass jn-state">
      <summary><b>SUPERCLAUDE.md</b><small>{count} reglas{r.updated ? ` · ${ago(r.updated)} · ${NAMES[r.by]}` : ''}</small></summary>
      {draft === null ? (
        <>
          <pre className="jn-rules">{r.text || 'Sin reglas todavía.'}</pre>
          <button type="button" className="tk-link" onClick={() => setDraft(r.text)}>Editar</button>
        </>
      ) : (
        <form onSubmit={save} className="jn-form">
          <textarea rows={18} value={draft} maxLength={J.LIMITS.rules} onChange={(e) => setDraft(e.target.value)} aria-label="Reglas" />
          <div className="jn-row"><button type="submit" className="tk-btn go">Guardar</button><button type="button" className="tk-link" onClick={() => setDraft(null)}>Cancelar</button><small className="jn-count">{draft.length} / {J.LIMITS.rules}</small></div>
        </form>
      )}
    </details>
  );
}

export function Journal({ plan, areaId, onChange }) {
  const [text, setText] = useState('');
  const [type, setType] = useState('decision');
  const [who, setWho] = useState('all');
  const [editing, setEditing] = useState(null); // { id, text }
  const [asking, setAsking] = useState('');
  const list = J.entriesOf(plan, areaId).filter((e) => who === 'all' || e.by === who);
  const add = (e) => { e.preventDefault(); if (!text.trim()) return; onChange((p) => J.addEntry(p, areaId, { text, type, by: 'yo' })); setText(''); };
  const save = (e) => { e.preventDefault(); onChange((p) => J.editEntry(p, editing.id, editing.text)); setEditing(null); };
  let lastDay = '';
  return (
    <div className="jn">
      <div className="jn-readers">
        {['conversacion', 'iris'].map((k) => {
          const r = J.readerStatus(plan, areaId, k);
          return <span key={k} className={`jn-who ${k}`}><b>{NAMES[k]}</b> {!r.at ? 'todavía no lo ha leído' : r.pending ? `${r.pending} sin leer` : `al día (${ago(r.at)})`}</span>;
        })}
      </div>
      <Rules plan={plan} areaId={areaId} onChange={onChange} />
      <State plan={plan} areaId={areaId} onChange={onChange} />
      <form className="tk-glass jn-new" onSubmit={add}>
        <textarea rows={2} value={text} maxLength={J.LIMITS.text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add(e); }} placeholder="Escribe una decisión, una duda o un cambio de rumbo" aria-label="Nueva entrada" />
        <div className="jn-row">
          {Object.entries(J.TYPES).map(([k, l]) => <button type="button" key={k} className="jn-chip" aria-pressed={type === k} onClick={() => setType(k)}>{l}</button>)}
          <button type="submit" className="tk-btn dark jn-add" disabled={!text.trim()}>Añadir</button>
        </div>
      </form>
      <div className="jn-row" role="group" aria-label="Filtrar por autor">
        {[['all', 'Todo'], ...Object.entries(NAMES)].map(([k, l]) => <button type="button" key={k} className={`jn-chip jn-who ${k}`} aria-pressed={who === k} onClick={() => setWho(k)}>{l}</button>)}
      </div>
      <section className="tk-glass jn-feed" aria-label="Entradas">
        {!list.length && <p className="jn-empty">Nada anotado todavía.</p>}
        {list.map((e) => {
          const day = isoOf(new Date(e.t));
          const head = day !== lastDay;
          lastDay = day;
          return (
            <React.Fragment key={e.id}>
              {head && <h3 className="jn-day">{day === isoOf(new Date()) ? 'Hoy' : dayLabel(day)}</h3>}
              <article className={`jn-entry jn-who ${e.by}`}>
                <div className="jn-meta"><span>{clock(e.t)}</span><b>{NAMES[e.by]}</b><span className={`jn-tag ${e.type}`}>{J.TYPES[e.type]}</span>{e.code && <span className="jn-code">{e.code}</span>}{e.updated !== e.t && <span>editada</span>}
                  <span className="jn-acts">
                    {e.by === 'yo' && <button type="button" className="tk-link" onClick={() => setEditing({ id: e.id, text: e.text })}>Editar</button>}
                    {asking === e.id
                      ? <button type="button" className="tk-link jn-del" onClick={() => { onChange((p) => J.removeEntry(p, e.id)); setAsking(''); }}>Sí, borrar</button>
                      : <button type="button" className="tk-link" onClick={() => setAsking(e.id)}>Borrar</button>}
                  </span>
                </div>
                {editing && editing.id === e.id ? (
                  <form className="jn-form" onSubmit={save}><textarea rows={3} autoFocus value={editing.text} onChange={(ev) => setEditing({ ...editing, text: ev.target.value })} aria-label="Editar entrada" /><div className="jn-row"><button type="submit" className="tk-btn go">Guardar</button><button type="button" className="tk-link" onClick={() => setEditing(null)}>Cancelar</button></div></form>
                ) : <p>{e.text}</p>}
              </article>
            </React.Fragment>
          );
        })}
      </section>
    </div>
  );
}
