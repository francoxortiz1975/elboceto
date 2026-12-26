import React, { useState } from 'react';
import { Gauge, Sun, LayoutGrid, CalendarDays, Plus, Menu } from 'lucide-react';
import { MobileMenu } from './MobileMenu';
import { Capture } from './PhoneHome';
import { hidesDone, toggleHideDone } from '../lib/areaPlan';
import './AreasView.css';
import './PhoneHome.css';
import './PhonePageDock.css';

// The pages that are their own address (School, Finanzas, MediLyft, Sumay, Tickets…) get the same dock, + and menu as the
// rest of the phone app.
export function PhonePageDock({ tools }) {
  const [menu, setMenu] = useState(false);
  const [capture, setCapture] = useState(false);
  const link = (href, label, Icon) => <a className="btn-icon" href={href}><Icon size={18} strokeWidth={1.7} /><span className="font-mono">{label}</span></a>;
  return (
    <>
      <button type="button" className="ml-menu nx-dark ph-pagemenu" onClick={() => setMenu(true)} aria-label="Menú" title="Menú" aria-haspopup="dialog"><Menu size={19} /></button>
      <nav className="mobile-nav-bar nx-dark ph-pagedock" aria-label="Navegación">
        {link('/?view=home', 'Inicio', Gauge)}
        {link('/?view=planner&tab=day', 'Hoy', Sun)}
        <button type="button" className="btn-icon ph-add" onClick={() => setCapture(true)} aria-label="Añadir una tarea" aria-haspopup="dialog"><Plus size={24} /></button>
        {link('/?view=areas', 'Áreas', LayoutGrid)}
        {link('/?view=planner&tab=week', 'Semana', CalendarDays)}
      </nav>
      {menu && (
        <MobileMenu
          onClose={() => setMenu(false)}
          hideDone={hidesDone(tools.plan)}
          onToggleHideDone={() => tools.onChange(toggleHideDone)}
          theme={tools.theme}
          onTheme={tools.onTheme}
          onUndo={tools.onUndo}
          onRedo={tools.onRedo}
          onSave={tools.onSave}
          onLoad={tools.onLoad}
        />
      )}
      {capture && <Capture plan={tools.plan} onChange={tools.onChange} onClose={() => setCapture(false)} onOpenInbox={() => { window.location.href = '/?view=inbox'; }} />}
    </>
  );
}
