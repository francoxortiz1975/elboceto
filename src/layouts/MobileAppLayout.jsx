import React, { useState } from 'react';
import {
  Plus,
  Sun,
  Inbox,
  LayoutGrid,
  Sparkles,
  Menu
} from 'lucide-react';
import { DocumentBoardView } from '../components/DocumentBoardView';
import { MobileBoardView } from '../components/MobileBoardView';
import { PlanView } from '../components/PlanView';
import { InboxView } from '../components/InboxView';
import { AreasView } from '../components/AreasView';
import { IrisView } from '../components/IrisView';
import { inboxOf } from '../lib/inbox';
import { hidesDone, toggleHideDone } from '../lib/areaPlan';
import { MobileMenu } from '../components/MobileMenu';
import '../components/MobileMenu.css';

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
  const dark = activeView === 'areas' || activeView === 'iris';
  const titles = { notes: 'Notas', planner: 'Hoy', inbox: 'Inbox', areas: 'Áreas', iris: 'IRIS', board: 'Lienzo' };

  return (
    <div style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative', background: 'var(--bg-book)' }}>
      {/* Mobile Top Header */}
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
          <button type="button" className="mm-ib on" onClick={() => handleAddNote(180, 180, false)} aria-label="Nueva nota" title="Nueva nota">
            <Plus size={20} />
          </button>
          <button type="button" className="mm-ib" onClick={() => setMenuOpen(true)} aria-label="Menú" title="Menú" aria-haspopup="dialog">
            <Menu size={20} />
          </button>
        </div>
      </header>

      {menuOpen && (
        <MobileMenu
          onClose={() => setMenuOpen(false)}
          onGo={(v) => { setActiveView(v); setMenuOpen(false); }}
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
      <div style={{ position: 'absolute', top: '48px', bottom: '80px', left: 0, right: 0, overflow: 'hidden' }}>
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

        {activeView === 'inbox' && <InboxView plan={areaPlan} onChange={setAreaPlan} />}

        {activeView === 'areas' && (
          <AreasView plan={areaPlan} onChange={setAreaPlan} onOpenArea={() => { setPlanTab('board'); setActiveView('planner'); }} />
        )}

        {activeView === 'iris' && <IrisView plan={areaPlan} onChange={setAreaPlan} />}

        {activeView === 'planner' && (
          <PlanView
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

      {/* Mobile dock: the four places you live in. Notas and Lienzo are in the menu. */}
      <nav className={`mobile-nav-bar${dark ? ' nx-dark' : ''}`} aria-label="Navegación">
        <button className={`btn-icon ${activeView === 'planner' ? 'active' : ''}`} onClick={() => { setPlanTab('day'); setActiveView('planner'); }} aria-current={activeView === 'planner' ? 'page' : undefined}>
          <Sun size={18} strokeWidth={1.7} />
          <span className="font-mono">Hoy</span>
        </button>
        <button className={`btn-icon ${activeView === 'inbox' ? 'active' : ''}`} onClick={() => setActiveView('inbox')} aria-current={activeView === 'inbox' ? 'page' : undefined}>
          <Inbox size={18} strokeWidth={1.7} />
          <span className="font-mono">Inbox{inboxOf(areaPlan).length ? ` ${inboxOf(areaPlan).length}` : ''}</span>
        </button>
        <button className={`btn-icon ${activeView === 'areas' ? 'active' : ''}`} onClick={() => setActiveView('areas')} aria-current={activeView === 'areas' ? 'page' : undefined}>
          <LayoutGrid size={18} strokeWidth={1.7} />
          <span className="font-mono">Áreas</span>
        </button>
        <button className={`btn-icon ${activeView === 'iris' ? 'active' : ''}`} onClick={() => setActiveView('iris')} aria-current={activeView === 'iris' ? 'page' : undefined}>
          <Sparkles size={18} strokeWidth={1.7} />
          <span className="font-mono">IRIS</span>
        </button>
      </nav>
    </div>
  );
}
