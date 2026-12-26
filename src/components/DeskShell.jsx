import React, { useEffect, useState } from 'react';
import { Undo2, Redo2, Plus, PanelLeftClose, PanelLeftOpen, ChevronDown } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './DeskShell.css';
import { AccountPanel } from './AccountPanel';
import { PhonePageDock } from './PhonePageDock';
import { Capture } from './PhoneHome';
import { DAILY, GROUPS } from '../lib/nav';
import { useNavGroups } from '../lib/useNavGroups';

// The computer version of FLDSMDFR: one side bar shared by the dark screens. The planner, the notes and the canvas stay as they are
// and are one click away. Under 900 px the bar is not shown (the phone has its own dock and menu, drawn from the same list).
// Hiding the side bar is a choice of this computer: a class on <html> that the styles read, remembered between visits.
const HIDDEN_KEY = 'fldsmdfr_sidebar_hidden';
const setSidebar = (hidden) => {
  document.documentElement.classList.toggle('dk-hidden', hidden);
  try { localStorage.setItem(HIDDEN_KEY, hidden ? '1' : ''); } catch { /* storage unavailable */ }
};
try { if (localStorage.getItem(HIDDEN_KEY) === '1') document.documentElement.classList.add('dk-hidden'); } catch { /* storage unavailable */ }

export function DeskNav({ path, className = '', tools }) {
  const [capture, setCapture] = useState(false);
  const { isOpen, toggle } = useNavGroups();
  const item = ({ href, label, icon: Icon }) => (
    <a key={href} href={href} className="dk-item" aria-current={path === href || path.startsWith(`${href}/`) || (href === '/medilyft' && path.startsWith('/tickets')) ? 'page' : undefined}>
      <Icon size={18} strokeWidth={1.7} /> {label}
    </a>
  );
  return (
    <>
    <button type="button" className={`dk-show ${className}`.trim()} onClick={() => setSidebar(false)} title="Mostrar la barra lateral" aria-label="Mostrar la barra lateral"><PanelLeftOpen size={18} /></button>
    <nav className={`dk-nav ${className}`.trim()} aria-label="FLDSMDFR">
      <div className="dk-top">
        <a className="dk-brand" href="/inicio">FLDSMDFR</a>
        <button type="button" className="dk-hide" onClick={() => setSidebar(true)} title="Ocultar la barra lateral" aria-label="Ocultar la barra lateral"><PanelLeftClose size={17} /></button>
      </div>
      {tools && tools.plan && <button type="button" className="dk-add" onClick={() => setCapture(true)} aria-haspopup="dialog"><Plus size={17} /> Añadir</button>}
      <div className="dk-group">{DAILY.map(item)}</div>
      {GROUPS.map((g) => {
        // a group folds from its title; the one that holds the page you are on stays open
        const here = g.items.some(({ href }) => path === href || path.startsWith(`${href}/`));
        const open = !g.title || here || isOpen(g.title);
        return (
          <div key={g.title || 'more'} className={`dk-group${g.title ? '' : ' more'}`}>
            {g.title && (
              <button type="button" className="dk-label dk-fold" aria-expanded={open} onClick={() => toggle(g.title)}>
                {g.title}<ChevronDown size={13} className={open ? '' : 'shut'} />
              </button>
            )}
            {open && g.items.map(item)}
          </div>
        );
      })}
      {tools && (
        <div className="dk-foot">
          <div className="dk-undo">
            <button type="button" onClick={tools.onUndo} title="Deshacer (Cmd+Z)"><Undo2 size={16} /> Deshacer</button>
            <button type="button" onClick={tools.onRedo} title="Rehacer (Cmd+Shift+Z)" aria-label="Rehacer"><Redo2 size={16} /></button>
          </div>
          <AccountPanel onSave={tools.onSave} onLoad={tools.onLoad} collapsible />
        </div>
      )}
    </nav>
    {capture && <Capture plan={tools.plan} onChange={tools.onChange} onClose={() => setCapture(false)} onOpenInbox={() => { window.location.href = '/inbox'; }} />}
    </>
  );
}

export function DeskShell({ path, tools, children }) {
  useEffect(() => {
    document.body.classList.add('has-desknav');
    return () => document.body.classList.remove('has-desknav');
  }, []);
  return (<><DeskNav path={path} tools={tools} />{children}<PhonePageDock tools={tools} /></>);
}
