import React, { useEffect } from 'react';
import { Undo2, Redo2, LayoutDashboard, Sun, LayoutGrid, Sparkles, GraduationCap, Wallet, Clapperboard, Stethoscope, CalendarRange, PenLine, FileText, PanelLeftClose, PanelLeftOpen, Target, ShoppingBasket, Lightbulb } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './DeskShell.css';
import { AccountPanel } from './AccountPanel';
import { PhonePageDock } from './PhonePageDock';

// The computer version of FLDSMDFR: one side bar shared by the dark screens. The planner, the notes and the canvas stay as they are
// and are one click away. Under 900 px the bar is not shown (the phone has its own dock).
const GROUPS = [
  [['/inicio', 'Inicio', LayoutDashboard], ['/objetivos', 'Objetivos', Target], ['/proyectos', 'Future projects', Lightbulb], ['/areas', 'Áreas', LayoutGrid], ['/iris', 'IRIS', Sparkles]],
  [['/school', 'School', GraduationCap], ['/finanzas', 'Finanzas', Wallet], ['/super', 'Súper', ShoppingBasket], ['/medilyft', 'MediLyft', Stethoscope], ['/sumay', 'Sumay', Clapperboard]],
  [['/?view=planner&tab=day', 'Hoy', Sun], ['/?view=planner&tab=board', 'Planificador', CalendarRange], ['/?view=board', 'Lienzo', PenLine], ['/?view=notes', 'Notas', FileText]]
];

// Hiding the side bar is a choice of this computer: a class on <html> that the styles read, remembered between visits.
const HIDDEN_KEY = 'fldsmdfr_sidebar_hidden';
const setSidebar = (hidden) => {
  document.documentElement.classList.toggle('dk-hidden', hidden);
  try { localStorage.setItem(HIDDEN_KEY, hidden ? '1' : ''); } catch { /* storage unavailable */ }
};
try { if (localStorage.getItem(HIDDEN_KEY) === '1') document.documentElement.classList.add('dk-hidden'); } catch { /* storage unavailable */ }

export function DeskNav({ path, className = '', tools }) {
  return (
    <>
    <button type="button" className={`dk-show ${className}`.trim()} onClick={() => setSidebar(false)} title="Mostrar la barra lateral" aria-label="Mostrar la barra lateral"><PanelLeftOpen size={18} /></button>
    <nav className={`dk-nav ${className}`.trim()} aria-label="FLDSMDFR">
      <div className="dk-top">
        <a className="dk-brand" href="/inicio">FLDSMDFR</a>
        <button type="button" className="dk-hide" onClick={() => setSidebar(true)} title="Ocultar la barra lateral" aria-label="Ocultar la barra lateral"><PanelLeftClose size={17} /></button>
      </div>
      {GROUPS.map((g, i) => (
        <div key={g[0][0]} className="dk-group">
          {i === 2 && <span className="dk-label">Planificador</span>}
          {g.map(([href, label, Icon]) => (
            <a key={href} href={href} className="dk-item" aria-current={path === href || path.startsWith(`${href}/`) || (href === '/medilyft' && path.startsWith('/tickets')) ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.7} /> {label}
            </a>
          ))}
        </div>
      ))}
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
    </>
  );
}

export function DeskShell({ path, tools, children }) {
  useEffect(() => {
    document.body.classList.add('has-desknav');
    return () => document.body.classList.remove('has-desknav');
  }, []);
  return (<><DeskNav path={path} tools={tools} />{children}<PhonePageDock /></>);
}
