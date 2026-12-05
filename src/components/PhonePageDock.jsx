import React from 'react';
import { Gauge, Sun, LayoutGrid, Sparkles, Plus } from 'lucide-react';
import './AreasView.css';
import './PhoneHome.css';
import './PhonePageDock.css';

// The same dock on the pages that are their own address (School, Finanzas, MediLyft, Sumay, Tickets), so the phone never gets lost.
export function PhonePageDock() {
  const link = (href, label, Icon) => <a className="btn-icon" href={href}><Icon size={18} strokeWidth={1.7} /><span className="font-mono">{label}</span></a>;
  return (
    <nav className="mobile-nav-bar nx-dark ph-pagedock" aria-label="Navegación">
      {link('/?view=home', 'Inicio', Gauge)}
      {link('/?view=planner&tab=day', 'Hoy', Sun)}
      <a className="btn-icon ph-add" href="/?view=inbox" aria-label="Inbox"><Plus size={24} /></a>
      {link('/?view=areas', 'Áreas', LayoutGrid)}
      {link('/?view=iris', 'IRIS', Sparkles)}
    </nav>
  );
}
