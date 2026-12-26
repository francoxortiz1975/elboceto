import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './Mando.css';
import './FutureProjects.css';
import * as F from '../lib/futureProjects';
import { uid } from '../lib/areaPlan';

// The open page is the address after "#", so reloading and the phone's back gesture keep their place.
const hashId = () => window.location.hash.slice(1);

// A text that grows with what is written in it.
function Page({ value, onChange }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return <textarea ref={ref} className="fp-body" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Escribe aquí: la idea, para qué la quieres, por dónde empezar…" aria-label="Texto del proyecto" />;
}

// A stack of projects on one side and the open one, as a page to write on, on the other. On a phone: one at a time.
export function FutureProjects({ plan, onChange }) {
  const [open, setOpen] = useState(hashId);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const sync = () => { setOpen(hashId()); setAsk(false); };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const list = F.projectsOf(plan);
  const at = list.findIndex((p) => p.id === open);
  const current = list[at];
  const go = (id) => { window.location.hash = id; };
  const add = () => { const id = uid(); onChange((p) => F.addProject(p, {}, id)); go(id); };

  return (
    <div className="nx-root mo-root nx-themed"><div className={`mo-hud fp${current ? ' reading' : ''}`}>
      <header className="mo-top"><a className="fp-back fp-home" href="/inicio"><ArrowLeft size={15} /> Inicio</a><h1>Future projects</h1><span className="mo-mu">{list.length} en la pila</span></header>

      <aside className="mo-w fp-stack">
        <button type="button" className="mo-btn go" onClick={add}><Plus size={14} /> Proyecto nuevo</button>
        {list.length === 0 && <p className="mo-mu">Todavía no hay ninguno.</p>}
        <ol>{list.map((p, i) => (
          <li key={p.id} className={p.id === open ? 'on' : ''}>
            <button type="button" className="fp-card" aria-current={p.id === open ? 'page' : undefined} onClick={() => go(p.id)}>
              <em>{i + 1}</em>
              <span><b>{p.title || 'Sin título'}</b><small>{p.body.split('\n').find((l) => l.trim()) || 'Página vacía'}</small></span>
            </button>
          </li>
        ))}</ol>
      </aside>

      <main className="mo-w fp-page">
        {!current ? <p className="mo-mu">Elige un proyecto de la pila para abrir su página.</p> : (
          <>
            <div className="fp-tools">
              <a className="fp-back fp-list" href="#"><ArrowLeft size={15} /> Pila</a>
              <span />
              <button type="button" className="fp-ic" aria-label="Subir en la pila" title="Subir en la pila" disabled={at === 0} onClick={() => onChange((p) => F.moveProject(p, current.id, -1))}><ArrowUp size={15} /></button>
              <button type="button" className="fp-ic" aria-label="Bajar en la pila" title="Bajar en la pila" disabled={at === list.length - 1} onClick={() => onChange((p) => F.moveProject(p, current.id, 1))}><ArrowDown size={15} /></button>
              {ask
                ? <button type="button" className="mo-btn fp-del" onClick={() => { onChange((p) => F.removeProject(p, current.id)); go(''); }}>Sí, borrar</button>
                : <button type="button" className="fp-ic" aria-label="Borrar proyecto" title="Borrar proyecto" onClick={() => setAsk(true)}><Trash2 size={15} /></button>}
            </div>
            <input className="fp-title" value={current.title} onChange={(e) => onChange((p) => F.editProject(p, current.id, { title: e.target.value }))} placeholder="Sin título" aria-label="Título del proyecto" />
            <Page key={current.id} value={current.body} onChange={(body) => onChange((p) => F.editProject(p, current.id, { body }))} />
          </>
        )}
      </main>
    </div></div>
  );
}
