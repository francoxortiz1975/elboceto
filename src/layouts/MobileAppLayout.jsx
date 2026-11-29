import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Calendar,
  BookOpen,
  Pin,
  Inbox,
  Wallet,
  Menu
} from 'lucide-react';
import { DocumentBoardView } from '../components/DocumentBoardView';
import { MobileBoardView } from '../components/MobileBoardView';
import { PlanView } from '../components/PlanView';
import { InboxView } from '../components/InboxView';
import { inboxOf } from '../lib/inbox';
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
  onLoadFromCloud
}) {
  const currentDoc = documents.find(d => d.id === activeDocId) || documents[0];
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative', background: 'var(--bg-book)' }}>
      {/* Mobile Top Header */}
      <header className="mobile-header" style={{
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
          <span className="brand-title" style={{ fontSize: '1.05rem' }}>el boceto</span>
          <span className="font-mono" style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {activeView === 'notes' ? 'Notas' : activeView === 'planner' ? 'Plan' : activeView === 'inbox' ? 'Inbox' : 'Lienzo'}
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

      {/* Mobile Bottom Tab Bar */}
      <div className="mobile-nav-bar">
        <button
          className={`btn-icon ${activeView === 'notes' ? 'active' : ''}`}
          onClick={() => setActiveView('notes')}
        >
          <FileText size={16} />
          <span className="font-mono">Notas</span>
        </button>

        <button
          className={`btn-icon ${activeView === 'board' ? 'active' : ''}`}
          onClick={() => setActiveView('board')}
        >
          <Plus size={16} />
          <span className="font-mono">Lienzo</span>
        </button>

        <button
          className={`btn-icon ${activeView === 'inbox' ? 'active' : ''}`}
          onClick={() => setActiveView('inbox')}
        >
          <Inbox size={16} />
          <span className="font-mono">Inbox{inboxOf(areaPlan).length ? ` ${inboxOf(areaPlan).length}` : ''}</span>
        </button>

        <button
          className={`btn-icon ${activeView === 'planner' ? 'active' : ''}`}
          onClick={() => setActiveView('planner')}
        >
          <Calendar size={16} />
          <span className="font-mono">Plan</span>
        </button>

        <button
          className="btn-icon"
          onClick={() => { window.location.href = '/finanzas'; }}
          title="Abre tus finanzas"
        >
          <Wallet size={16} />
          <span className="font-mono">Finanzas</span>
        </button>
      </div>
    </div>
  );
}
