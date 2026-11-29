import React from 'react';
import {
  FileText,
  Plus,
  Calendar,
  BookOpen,
  Pin,
  Inbox,
  Wallet
} from 'lucide-react';
import { DocumentBoardView } from '../components/DocumentBoardView';
import { MobileBoardView } from '../components/MobileBoardView';
import { PlanView } from '../components/PlanView';
import { InboxView } from '../components/InboxView';
import { inboxOf } from '../lib/inbox';
import { AuthButton } from '../components/AuthButton';
import { SaveButton } from '../components/SaveButton';
import { LoadButton } from '../components/LoadButton';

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

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {/* Inicio (Home Pin) Button for Notes and Lienzo */}
          {(activeView === 'notes' || activeView === 'board') && (
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <button
                className="btn-icon"
                style={{ borderRadius: '14px 0 0 14px', padding: '4px 8px', fontSize: '0.7rem' }}
                onClick={handleGoToHomePin}
                title="Ir a Posición de Inicio"
              >
                <Pin size={12} />
                <span className="font-mono">Fijar</span>
              </button>
              <button
                className="dock-pin-toggle font-mono"
                style={{ borderRadius: '0 14px 14px 0', padding: '4px 6px', fontSize: '0.62rem' }}
                onClick={(e) => { e.stopPropagation(); setShowPinConfirm(prev => !prev); }}
                title="Fijar posición de Inicio"
              >
                ▼
              </button>

              {showPinConfirm && (
                <div className="home-pin-popover" style={{ right: 0, left: 'auto', top: 'calc(100% + 6px)', zIndex: 1200 }}>
                  <div className="home-pin-title font-mono">📍 Posición de Inicio</div>
                  <div className="home-pin-desc">
                    ¿Fijar posición actual como inicio?
                  </div>
                  <div className="home-pin-actions">
                    <button className="btn-pin-cancel font-mono" onClick={() => setShowPinConfirm(false)}>
                      Cancelar
                    </button>
                    <button className="btn-pin-confirm font-mono" onClick={handleConfirmSetHomePin}>
                      Fijar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            className="btn-icon active"
            style={{ borderRadius: '14px', padding: '4px 8px', fontSize: '0.7rem' }}
            onClick={() => handleAddNote(180, 180, false)}
            title="Crear Nota"
          >
            <Plus size={12} />
            <span className="font-mono">Nota</span>
          </button>

          <AuthButton />
          <SaveButton onSave={onSaveToCloud} />
          <LoadButton onLoad={onLoadFromCloud} />
        </div>
      </header>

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
