import React, { useEffect, useState } from 'react';
import {
  Plus,
  Sun,
  Gauge,
  LayoutGrid,
  CalendarDays,
  Menu
} from 'lucide-react';
import { DocumentBoardView } from '../components/DocumentBoardView';
import { MobileBoardView } from '../components/MobileBoardView';
import { PlanView } from '../components/PlanView';
import { InboxView } from '../components/InboxView';
import { PhoneHome, Capture } from '../components/PhoneHome';
import { AreasView } from '../components/AreasView';
import { PhoneIris } from '../components/PhoneIris';
import { hidesDone, toggleHideDone } from '../lib/areaPlan';
import { MobileMenu } from '../components/MobileMenu';
import '../components/MobileMenu.css';
import './MobileAppLayout.css';

export function MobileAppLayout({
  activeView,
  setActiveView,
  documents,
  activeDocId,
  setActiveDocId,
  handleCreateDoc,
  handleUpdateDoc,
  handleDeleteDoc,
  notes,
  selectedNoteIds,
  handleSelectNotes,
  handleUpdateNote,
  handleDeleteNote,
  setCalendarModalNote,
  handleAddNote,
  gridMode,
  setGridMode,
  viewport,
  setViewport,
  autoSortCompleted,
  plannerTasks,
  areaPlan,
  setAreaPlan,
  planTab,
  setPlanTab,
  handleUpdatePlannerTasks,
  weekOffset,
  setWeekOffset,
  setIsSidebarOpen,
  onMouseMoveSurface,
  handleGoToHomePin,
  handleConfirmSetHomePin,
  showPinConfirm,
  setShowPinConfirm,
  onSaveToCloud,
  onLoadFromCloud,
  theme,
  onThemeChange,
  handleUndo,
  handleRedo
}) {
  const currentDoc = documents.find(d => d.id === activeDocId) || documents[0];
  const [menuOpen, setMenuOpen] = useState(false);
  const [capture, setCapture] = useState(false);
  const [boardArea, setBoardArea] = useState(null); // the area card that was tapped: the area page opens on it
  const dark = activeView === 'home' || activeView === 'areas' || activeView === 'iris';
  // Only the screens that were not made for the phone keep a top bar; the others start at the very top with a small menu button.
  const bar = activeView === 'notes' || activeView === 'board' || (activeView === 'planner' && !['day', 'board', 'week', 'month'].includes(planTab));
  // the strip around the status bar takes the colour of the screen below it
  useEffect(() => {
    document.documentElement.style.backgroundColor = dark ? 'var(--bg-book)' : '';
    return () => { document.documentElement.style.backgroundColor = ''; };
  }, [dark]);
  const goFromHome = (to) => { if (to === 'day' || to === 'week' || to === 'board') { setPlanTab(to); setActiveView('planner'); } else setActiveView(to); };
  const titles = { home: '', notes: 'Notas', planner: 'Hoy', inbox: 'Inbox', areas: 'Áreas', iris: 'IRIS', board: 'Lienzo' };

  return (
    <div style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative', background: 'var(--bg-book)' }}>
      {/* Mobile Top Header: only where the screen has no title line of its own */}
      {bar ? (
      <header className={`mobile-header${dark ? ' nx-dark' : ''}`} style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '48px',
        padding: '0 12px',
        background: 'rgba(var(--book-rgb), 0.95)',
        backdropFilter: 'blur(12px)',
        borderBottom: 'var(--border-hairline)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 1100
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="fld-brand">FLDSMDFR</span>
          <span className="font-mono" style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {titles[activeView] || ''}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {(activeView === 'notes' || activeView === 'board') && (
            <button type="button" className="mm-ib on" onClick={() => handleAddNote(180, 180, false)} aria-label="Nueva nota" title="Nueva nota">
              <Plus size={20} />
            </button>
          )}
          <button type="button" className="mm-ib" onClick={() => setMenuOpen(true)} aria-label="Menú" title="Menú" aria-haspopup="dialog">
            <Menu size={20} />
          </button>
        </div>
      </header>
      ) : (
        <button type="button" className={`ml-menu${dark ? ' nx-dark' : ''}`} onClick={() => setMenuOpen(true)} aria-label="Menú" title="Menú" aria-haspopup="dialog">
          <Menu size={19} />
        </button>
      )}

      {menuOpen && (
        <MobileMenu
          onClose={() => setMenuOpen(false)}
          onGo={(v) => { if (v === 'plan') { setPlanTab('board'); setActiveView('planner'); } else setActiveView(v); setMenuOpen(false); }}
          hideDone={hidesDone(areaPlan)}
          onToggleHideDone={() => setAreaPlan(toggleHideDone)}
          theme={theme}
          onTheme={onThemeChange}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canPin={activeView === 'notes' || activeView === 'board'}
          onGoHome={handleGoToHomePin}
          onSetHome={handleConfirmSetHomePin}
          onSave={onSaveToCloud}
          onLoad={onLoadFromCloud}
        />
      )}

      {/* Main Viewport Container */}
      <div className={bar ? '' : 'ml-bare'} style={{ position: 'absolute', top: bar ? '48px' : 0, bottom: '80px', left: 0, right: 0, overflow: 'hidden' }}>
        {activeView === 'notes' && (
          <DocumentBoardView
            documents={documents}
            activeDocId={activeDocId}
            onSelectDoc={setActiveDocId}
            onCreateDoc={handleCreateDoc}
            onUpdateDoc={handleUpdateDoc}
            onDeleteDoc={handleDeleteDoc}
            gridMode={gridMode}
            onGridModeChange={setGridMode}
            onTransitionToBoard={() => setActiveView('board')}
            onMouseMoveSurface={onMouseMoveSurface}
          />
        )}

        {activeView === 'board' && (
          <MobileBoardView
            notes={notes}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            onOpenCalendarModal={setCalendarModalNote}
            autoSortCompleted={autoSortCompleted}
          />
        )}

        {activeView === 'home' && <PhoneHome plan={areaPlan} onChange={setAreaPlan} onGo={goFromHome} />}

        {activeView === 'inbox' && <InboxView plan={areaPlan} onChange={setAreaPlan} />}

        {activeView === 'areas' && (
          <AreasView plan={areaPlan} onChange={setAreaPlan} onOpenArea={(id) => { setBoardArea(id); setPlanTab('board'); setActiveView('planner'); }} />
        )}

        {activeView === 'iris' && <PhoneIris plan={areaPlan} onChange={setAreaPlan} />}

        {activeView === 'planner' && (
          <PlanView
            boardArea={boardArea}
            tab={planTab}
            onTabChange={setPlanTab}
            areaPlan={areaPlan}
            onChangeAreaPlan={setAreaPlan}
            onBack={() => setActiveView('board')}
            compact
            boardNotes={notes}
            plannerTasks={plannerTasks}
            onUpdatePlannerTasks={handleUpdatePlannerTasks}
            onUpdateBoardNotes={handleUpdateNote}
            onOpenCalendarModal={setCalendarModalNote}
            weekOffset={weekOffset}
            onWeekOffsetChange={setWeekOffset}
          />
        )}
      </div>

      {/* Mobile dock: the places you live in (Inicio, Hoy, Áreas, Semana), and writing something down in the middle. Inbox, Notas and Lienzo are in the menu. */}
      <nav className={`mobile-nav-bar${dark ? ' nx-dark' : ''}`} aria-label="Navegación">
        {[
          ['home', 'Inicio', Gauge, activeView === 'home', () => setActiveView('home')],
          ['day', 'Hoy', Sun, activeView === 'planner' && planTab !== 'week', () => { setPlanTab('day'); setActiveView('planner'); }],
          null,
          ['areas', 'Áreas', LayoutGrid, activeView === 'areas', () => setActiveView('areas')],
          ['week', 'Semana', CalendarDays, activeView === 'planner' && planTab === 'week', () => { setPlanTab('week'); setActiveView('planner'); }]
        ].map((t) => (t ? (
          <button key={t[0]} type="button" className={`btn-icon ${t[3] ? 'active' : ''}`} onClick={t[4]} aria-current={t[3] ? 'page' : undefined}>
            {React.createElement(t[2], { size: 18, strokeWidth: 1.7 })}
            <span className="font-mono">{t[1]}</span>
          </button>
        ) : (
          <button key="add" type="button" className="btn-icon ph-add" onClick={() => setCapture(true)} aria-label="Añadir una tarea" aria-haspopup="dialog"><Plus size={24} /></button>
        )))}
      </nav>

      {capture && <Capture plan={areaPlan} onChange={setAreaPlan} onClose={() => setCapture(false)} onOpenInbox={() => { setCapture(false); setActiveView('inbox'); }} />}
    </div>
  );
}
