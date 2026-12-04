import React, { useEffect } from 'react';
import { LayoutDashboard, Sun, LayoutGrid, Sparkles, GraduationCap, Wallet, Ticket, Clapperboard, Stethoscope, CalendarRange, PenLine, FileText } from 'lucide-react';
import '@fontsource-variable/geist';
import '../ui/noche.css';
import './DeskShell.css';

// The computer version of FLDSMDFR: one side bar shared by the dark screens. The planner, the notes and the canvas stay as they are
// and are one click away. Under 900 px the bar is not shown (the phone has its own dock).
const GROUPS = [
  [['/inicio', 'Inicio', LayoutDashboard], ['/areas', 'Áreas', LayoutGrid], ['/iris', 'IRIS', Sparkles]],
  [['/school', 'School', GraduationCap], ['/finanzas', 'Finanzas', Wallet], ['/medilyft', 'MediLyft', Stethoscope], ['/sumay', 'Sumay', Clapperboard], ['/tickets', 'Tickets', Ticket]],
  [['/?view=planner&tab=day', 'Hoy', Sun], ['/?view=planner&tab=board', 'Planificador', CalendarRange], ['/?view=board', 'Lienzo', PenLine], ['/?view=notes', 'Notas', FileText]]
];

export function DeskNav({ path, className = '' }) {
  return (
    <nav className={`dk-nav ${className}`.trim()} aria-label="FLDSMDFR">
      <a className="dk-brand" href="/inicio">FLDSMDFR</a>
      {GROUPS.map((g, i) => (
        <div key={g[0][0]} className="dk-group">
          {i === 2 && <span className="dk-label">Planificador</span>}
          {g.map(([href, label, Icon]) => (
            <a key={href} href={href} className="dk-item" aria-current={path === href || path.startsWith(`${href}/`) ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.7} /> {label}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function DeskShell({ path, children }) {
  useEffect(() => {
    document.body.classList.add('has-desknav');
    return () => document.body.classList.remove('has-desknav');
  }, []);
  return (<><DeskNav path={path} />{children}</>);
}
