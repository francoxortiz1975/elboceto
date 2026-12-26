import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AreaGoals } from './AreaGoals';
import { SHOW_GOALS } from '../lib/nav';
import './AreaDrawer.css';

// The side panel of one area: its objectives and what is coming, without moving anything on the page behind.
export function AreaDrawer({ plan, node, color, when, onChange, onClose }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div className="nx-root mo-root nx-themed ad-back" onClick={onClose}>
      <aside className="ad" role="dialog" aria-label={node.name} onClick={(e) => e.stopPropagation()}>
        <div className="ad-head"><h2 style={{ color }}>{node.name}</h2><button type="button" aria-label="Cerrar" onClick={onClose}><X size={17} /></button></div>
        <span className="mo-mu">{node.open} abiertas · hoy {node.today}</span>
        {SHOW_GOALS && <><h3>Objetivos</h3>
        <AreaGoals key={node.id} plan={plan} areaId={node.id} areaName={node.name} onChange={onChange} /></>}
        <h3>Lo que viene</h3>
        {node.upcoming.length === 0 && <div className="mo-mu">Nada con fecha por delante.</div>}
        <ul className="mo-list" style={{ '--k': '104px' }}>{node.upcoming.map((i) => <li key={i.id}><span className="mo-mu mo-mono">{when(i)}</span><span>{i.text}</span></li>)}</ul>
        <a className="ad-open" href={node.href}>Abrir {node.name} →</a>
      </aside>
    </div>,
    document.body
  );
}
