import React, { useState, useEffect, useRef, useCallback } from 'react';
import { CanvasBoard } from './components/CanvasBoard';
import { SidebarList } from './components/SidebarList';
import { GoogleCalendarModal } from './components/GoogleCalendarModal';
import { UnassignedEvents } from './components/UnassignedEvents';
import { WeeklyPlanner } from './components/WeeklyPlanner';
import { LeftEdgePanel } from './components/LeftEdgePanel';
import { DocumentBoardView } from './components/DocumentBoardView';
import { MobileAppLayout } from './layouts/MobileAppLayout';
import { DesktopAppLayout } from './layouts/DesktopAppLayout';
import { useAuth } from './context/AuthContext';
import { hasCloudData, pullCloudToLocal, syncLocalToCloud } from './lib/cloudSync';
import { subscribeToCloudChanges } from './lib/realtimeSync';
import { loadAreaPlan, saveAreaPlan, importSchedule, isoOf } from './lib/areaPlan';
import { TicketsPage } from './components/TicketsPage';
import { FinanzasPage } from './components/FinanzasPage';
import { SchoolPage } from './components/SchoolPage';
import { DeskShell } from './components/DeskShell';
import { InboxView } from './components/InboxView';
import { createHistory, record, takeUndo, takeRedo, revert, reapply } from './lib/planHistory';
import { DeskHome } from './components/DeskHome';
import { AreasView } from './components/AreasView';
import { IrisView } from './components/IrisView';
import { SumayPage } from './components/AreaPanels';
import { GoalsIndex, GoalPage } from './components/GoalPages';
import { GroceryPage } from './components/GroceryPage';
import { TripsPage } from './components/TripsPage';
import { FutureProjects } from './components/FutureProjects';
import { runGenerators } from './lib/scheduler/generate';
import { rollover } from './lib/scheduler/rollover';
import { FoodPage } from './components/FoodPage';
import { WeekPage } from './components/WeekPage';
import { useAreaPlanSync } from './lib/useAreaPlanSync';
import { settleTimes, needsTime } from './lib/settle';
import { applyOffPeak, peakItems, withTempo } from './lib/offPeak';
import { fetchTempoDays } from './lib/tempo';
import { fetchWeek, withTempoLog } from './lib/tempoForecast';
import { useGcalSync } from './lib/useGcalSync';
import { useTheme, useTopExtra } from './lib/theme';
import { validateContentPlan, importContentPlan, pinMovedPieces } from './lib/contentPlan';
import { ReelDetailHost } from './components/ReelDetailHost';
import { collectLegacyEvents, legacyToItem, legacyRemovals } from './lib/legacyEvents';
import {
  Plus,
  BookOpen,
  Grid,
  Download,
  Upload,
  Layers,
  StickyNote,
  ArrowDown,
  Calendar,
  RotateCcw,
  Undo2,
  Redo2,
  CheckSquare,
  FileText,
  MapPin,
  MoreVertical,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const STORAGE_KEY_NOTES = 'el_boceto_notes_v2';
const STORAGE_KEY_PLANNER = 'el_boceto_planner_v1';
const STORAGE_KEY_VIEWPORT = 'el_boceto_viewport_v1';
const STORAGE_KEY_DOCUMENTS = 'el_boceto_documents_v2';
const STORAGE_KEY_GRID_MODE = 'el_boceto_grid_mode_v1';
const STORAGE_KEY_PLAN_TAB = 'el_boceto_plan_tab_v1';


const INITIAL_DOCUMENTS = [
  {
    id: 'doc_1',
    title: 'Notas de Desarrollo e Ideas',
    icon: '📝',
    notes: [
      {
        id: 'doc_note_1',
        x: 48,
        y: 56,
        isCard: false,
        blocks: [
          { id: 'db1', isHeading: true, text: 'Notas de Desarrollo e Ideas' },
          { id: 'db2', isCheck: true, text: 'Tablero individual de nota organizada', completed: true },
          { id: 'db3', isCheck: true, text: 'Crear nuevas notas desde la barra superior', completed: false }
        ]
      }
    ],
    viewport: { pan: { x: 0, y: 140 } }
  }
];


const INITIAL_DEMO_NOTES = [
  {
    id: 'demo_1',
    x: 100,
    y: 100,
    isCard: false,
    date: 'Hoy',
    calendarSynced: false,
    blocks: [
      { id: 'b1', type: 'heading', isHeading: true, text: 'Le Brouillon — Écriture Libre' },
      { id: 'b2', type: 'check', isCheck: true, text: 'Escribir directamente sobre el papel sin recuadros', completed: true },
      { id: 'b3', type: 'check', isCheck: true, text: 'Escribir "1. " para crear lista numerada', completed: true },
      { id: 'b4', type: 'check', isCheck: true, text: 'Escribir "[] " para crear checkmark', completed: true },
      { id: 'b5', type: 'toggle', isToggle: true, text: 'Doble clic para barra de herramientas y TAB para sangrar', isOpen: true, children: ['Combina Título + Toggle list + Checkmarks', 'Desliza hacia abajo a Vista 2: Planificador Semanal'] }
    ]
  },
  {
    id: 'demo_2',
    x: 540,
    y: 120,
    isCard: true,
    date: 'Lunes',
    calendarSynced: true,
    blocks: [
      { id: 'b6', type: 'heading', isHeading: true, text: 'Reunión Lunes 10am' },
      { id: 'b7', type: 'check', isCheck: true, text: 'Revisar prototipo en teléfono y escritorio', completed: true },
      { id: 'b8', type: 'check', isCheck: true, text: 'Definir sincronización con Supabase', completed: false }
    ]
  }
];

const INITIAL_PLANNER_TASKS = [
  { id: 'p1', text: 'Revisar avances de diseño con el equipo', completed: true, dayKey: 'mon', timeSlot: '09:00' },
  { id: 'p2', text: 'Publicar actualización de la aplicación', completed: false, dayKey: 'wed', timeSlot: '15:00' }
];

export default function App() {
  // On a phone the app opens on Hoy (the day); on a computer, on the canvas.
  const [activeView, setActiveView] = useState(() => {
    if (typeof window === 'undefined') return 'board';
    const asked = new URLSearchParams(window.location.search).get('view'); // a link from the computer side bar
    if (asked === 'planner' || asked === 'board' || asked === 'notes') return asked;
    if (['home', 'areas', 'iris', 'inbox'].includes(asked) && window.innerWidth <= 768) return asked;
    return window.innerWidth <= 768 ? 'home' : 'board';
  });

  // Notes state
  const [notes, setNotes] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTES);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading notes:', e);
    }
    return INITIAL_DEMO_NOTES;
  });

  // Planner tasks state
  const [plannerTasks, setPlannerTasks] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PLANNER);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading planner tasks:', e);
    }
    return INITIAL_PLANNER_TASKS;
  });

  // Area planner ("Plan por áreas"): local-first, persisted in localStorage.
  const [areaPlan, setAreaPlan] = useState(loadAreaPlan);
  // Undo / redo of the plan itself (tasks, school, finances…). Only edits the person makes are recorded: what sync or the app does on its own
  // (no click, key or drag just before) goes through setAreaPlan directly or is skipped.
  const planHist = useRef(createHistory());
  const lastInput = useRef(0);
  useEffect(() => {
    const mark = () => { lastInput.current = Date.now(); };
    const drag = (e) => { if (e.buttons) mark(); };
    const types = ['pointerdown', 'pointerup', 'keydown', 'input', 'drop'];
    types.forEach((t) => window.addEventListener(t, mark, true));
    window.addEventListener('pointermove', drag, true);
    return () => { types.forEach((t) => window.removeEventListener(t, mark, true)); window.removeEventListener('pointermove', drag, true); };
  }, []);
  const editPlan = useCallback((update) => setAreaPlan((prev) => {
    const next = typeof update === 'function' ? update(prev) : update;
    if (next !== prev && Date.now() - lastInput.current < 4000) record(planHist.current, prev, next);
    return next;
  }), []);
  useEffect(() => { saveAreaPlan(areaPlan); }, [areaPlan]);
  // The real time something was ticked (only for today's things, and only by hand): what /semana learns from.
  const doneBefore = useRef(null);
  useEffect(() => {
    const prev = doneBefore.current;
    doneBefore.current = new Map(areaPlan.items.map((i) => [i.id, !!i.done]));
    if (!prev || Date.now() - lastInput.current > 4000) return;
    const day = isoOf(new Date());
    const just = new Set(areaPlan.items.filter((i) => i.done && i.day === day && prev.get(i.id) === false).map((i) => i.id));
    if (!just.size) return;
    const now = new Date().toISOString();
    setAreaPlan((p) => ({ ...p, items: p.items.map((i) => (just.has(i.id) ? { ...i, doneAt: now } : i)) }));
  }, [areaPlan]);
  // Blocks the scheduler creates by itself (fixed events marked "en el calendario", weekly habits): run when the app opens,
  // when the day changes and when their rules change. Idempotent, so it only touches the plan when something is missing.
  // todayKey follows the clock, so a tab left open across midnight notices the new day.
  const [todayKey, setTodayKey] = useState(() => isoOf(new Date()));
  useEffect(() => {
    const t = setInterval(() => setTodayKey((k) => { const n = isoOf(new Date()); return n === k ? k : n; }), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    setAreaPlan((p) => { const r = runGenerators(p, todayKey); return r.changed ? r.plan : p; });
  }, [areaPlan.scheduler, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // The nightly reschedule normally runs on the server at 00:00. This is the safety net: the first time the app is open on a
  // new day (or after a sync brings in a plan that did not get it), it runs here. It does nothing if it already ran today.
  useEffect(() => {
    setAreaPlan((p) => { const r = rollover(p, todayKey); return r.ran ? r.plan : p; });
  }, [todayKey, areaPlan.scheduler?.lastRollover?.day]); // eslint-disable-line react-hooks/exhaustive-deps
  // A Reel / Story dragged to another day in the calendar keeps that day (it becomes a pinned date).
  useEffect(() => {
    const next = pinMovedPieces(areaPlan);
    if (next !== areaPlan) setAreaPlan(next);
  }, [areaPlan]);

  // Which look of the plan is open: the full day, the area board, the week or the month.
  const [theme, setTheme] = useTheme();
  const [topExtra, setTopExtra] = useTopExtra();
  const [planTab, setPlanTab] = useState(() => {
    try {
      const asked = new URLSearchParams(window.location.search).get('tab');
      const phone = window.innerWidth <= 768;
      const ok = (t) => (t === 'board' && !phone ? 'day' : t); // the old area board is gone on the computer
      if (['day', 'board', 'week', 'month', 'grid30', 'social', 'motor'].includes(asked)) return ok(asked);
      const saved = localStorage.getItem(STORAGE_KEY_PLAN_TAB);
      if (saved === 'day' || saved === 'board' || saved === 'week' || saved === 'month' || saved === 'grid30' || saved === 'social' || saved === 'motor') return ok(saved);
    } catch { /* storage unavailable */ }
    // First time: open on the day, the view that is useful on both.
    return 'day';
  });
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY_PLAN_TAB, planTab); } catch { /* storage unavailable */ }
  }, [planTab]);

  // Freeform Document Notes state
  const [documents, setDocuments] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DOCUMENTS);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading documents:', e);
    }
    return INITIAL_DOCUMENTS;
  });

  const [activeDocId, setActiveDocId] = useState(() => documents[0]?.id || 'doc_1');

  const handleCreateDoc = () => {
    const docId = `doc_${Date.now()}`;
    const titleNoteId = `note_title_${Date.now()}`;
    const titleBlockId = `b_title_${Date.now()}`;

    const newDoc = {
      id: docId,
      title: 'Insertar Título...',
      icon: '📝',
      notes: [
        {
          id: titleNoteId,
          x: 48,
          y: 56,
          isCard: false,
          blocks: [
            {
              id: titleBlockId,
              text: 'Insertar Título...',
              isHeading: true
            }
          ]
        }
      ],
      viewport: { pan: { x: 0, y: 140 } }
    };
    setDocuments(prev => [...prev, newDoc]);
    setActiveDocId(docId);
  };


  const handleUpdateDoc = (updatedDoc) => {
    setDocuments(prev => prev.map(d => (d.id === updatedDoc.id ? updatedDoc : d)));
  };

  const handleDeleteDoc = (docId) => {
    if (documents.length <= 1) return;
    setDocuments(prev => {
      const next = prev.filter(d => d.id !== docId);
      if (activeDocId === docId) {
        setActiveDocId(next[0]?.id || '');
      }
      return next;
    });
  };


  // Persistent pan state & customizable homePin
  const [viewport, setViewport] = useState(() => {
    const defaultHome = { x: 0, y: 140 };
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VIEWPORT);
      if (saved) {
        const v = JSON.parse(saved);
        return {
          pan: v.pan || defaultHome,
          homePin: v.homePin || defaultHome
        };
      }
    } catch (e) {}
    return { pan: defaultHome, homePin: defaultHome };
  });

  const [showPinConfirm, setShowPinConfirm] = useState(false);


  const [selectedNoteIds, setSelectedNoteIds] = useState([]);
  const selectedNoteId = selectedNoteIds[0] || null;

  const handleSelectNotes = useCallback((val) => {
    if (Array.isArray(val)) {
      setSelectedNoteIds(val);
    } else if (val) {
      setSelectedNoteIds([val]);
    } else {
      setSelectedNoteIds([]);
    }
  }, []);

  const [gridMode, setGridMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_GRID_MODE);
      if (saved) return saved;
    } catch (e) {}
    return 'dots';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GRID_MODE, gridMode);
    } catch (e) {}
  }, [gridMode]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [calendarModalNote, setCalendarModalNote] = useState(null);
  const [autoSortCompleted, setAutoSortCompleted] = useState(true);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);

  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // The phone home and inbox tabs do not exist in the computer layout: a widened window goes to the canvas.
  useEffect(() => {
    if (!isMobile && (activeView === 'home' || activeView === 'inbox' || activeView === 'areas' || activeView === 'iris')) setActiveView('board');
  }, [isMobile, activeView]);

  const currentWeekLabel = React.useMemo(() => {
    // Rolling 7-day window that starts today (shifted by whole weeks).
    const start = new Date();
    start.setDate(start.getDate() + weekOffset * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const formatDayMonth = (d) => `${d.getDate()} ${d.toLocaleString('es-ES', { month: 'short' })}`;
    return `Del ${formatDayMonth(start)} al ${formatDayMonth(end)}`;
  }, [weekOffset]);

  // Undo / Redo History Stacks
  const historyPast = useRef([]);
  const historyFuture = useRef([]);
  const lastHistoryTime = useRef(0);

  const pushSnapshot = useCallback(() => {
    const now = Date.now();
    if (now - lastHistoryTime.current < 300 && historyPast.current.length > 0) {
      return;
    }
    lastHistoryTime.current = now;
    historyPast.current.push({
      t: now,
      notes: JSON.parse(JSON.stringify(notes)),
      plannerTasks: JSON.parse(JSON.stringify(plannerTasks))
    });
    if (historyPast.current.length > 60) {
      historyPast.current.shift();
    }
    historyFuture.current = [];
  }, [notes, plannerTasks]);

  // One undo for everything: the most recent step, whether it was a change of the plan or of the canvas notes.
  const handleUndo = useCallback(() => {
    const planStep = planHist.current.past.at(-1);
    const noteStep = historyPast.current.at(-1);
    if (planStep && (!noteStep || planStep.t >= (noteStep.t || 0))) {
      const entry = takeUndo(planHist.current);
      setAreaPlan((cur) => revert(cur, entry));
      return;
    }
    if (historyPast.current.length === 0) return;
    const previous = historyPast.current.pop();
    historyFuture.current.push({
      at: Date.now(),
      notes: JSON.parse(JSON.stringify(notes)),
      plannerTasks: JSON.parse(JSON.stringify(plannerTasks))
    });
    setNotes(previous.notes);
    setPlannerTasks(previous.plannerTasks);
  }, [notes, plannerTasks]);

  const handleRedo = useCallback(() => {
    const planStep = planHist.current.future.at(-1);
    const noteStep = historyFuture.current.at(-1);
    if (planStep && (!noteStep || planStep.undoneAt >= (noteStep.at || 0))) {
      const entry = takeRedo(planHist.current);
      setAreaPlan((cur) => reapply(cur, entry));
      return;
    }
    if (historyFuture.current.length === 0) return;
    const next = historyFuture.current.pop();
    historyPast.current.push({
      t: Date.now(),
      notes: JSON.parse(JSON.stringify(notes)),
      plannerTasks: JSON.parse(JSON.stringify(plannerTasks))
    });
    setNotes(next.notes);
    setPlannerTasks(next.plannerTasks);
  }, [notes, plannerTasks]);

  const copiedNoteCards = useRef([]);

function parseTextToBlocks(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = rawText.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length === 0) return [];

  return lines.map((line, i) => {
    let text = line;
    let indent = 0;
    const leadingSpaces = line.match(/^(\s+)/);
    if (leadingSpaces) {
      indent = Math.min(4, Math.floor(leadingSpaces[1].length / 2));
      text = line.trim();
    } else {
      text = line.trim();
    }

    let isHeading = false;
    let isSubheading = false;
    let isCheck = false;
    let completed = false;
    let isBullet = false;
    let isNumber = false;

    if (text.startsWith('## ')) {
      isSubheading = true;
      text = text.substring(3);
    } else if (text.startsWith('# ')) {
      isHeading = true;
      text = text.substring(2);
    } else if (text.startsWith('[x] ') || text.startsWith('[X] ') || text.startsWith('- [x] ') || text.startsWith('- [X] ')) {
      isCheck = true;
      completed = true;
      text = text.replace(/^(\[x\]|\[X\]|-\s*\[x\]|-\s*\[X\])\s*/, '');
    } else if (text.startsWith('[ ] ') || text.startsWith('[] ') || text.startsWith('- [ ] ') || text.startsWith('- [] ')) {
      isCheck = true;
      completed = false;
      text = text.replace(/^(\[ \]|\[\]|-\s*\[ \]|-\s*\[\])\s*/, '');
    } else if (text.startsWith('- ') || text.startsWith('* ') || text.startsWith('• ')) {
      isBullet = true;
      text = text.replace(/^(-\s*|\*\s*|•\s*)/, '');
    } else if (/^\d+\.\s/.test(text)) {
      isNumber = true;
      text = text.replace(/^\d+\.\s*/, '');
    }

    return {
      id: 'b_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4) + '_' + i,
      text,
      isHeading,
      isSubheading,
      isCheck,
      completed,
      isBullet,
      isNumber,
      indent
    };
  });
}

  const lastMouseSurfacePos = useRef(null);
  const handleMouseMoveSurface = (pos) => {
    lastMouseSurfacePos.current = pos;
  };

  // Global Keyboard Listener for Undo (Cmd+Z), Redo (Cmd+Shift+Z / Cmd+Y), and Copy/Paste Note Cards (Cmd+C / Cmd+V)
  useEffect(() => {
    const pasteBlocksToActiveBoard = (pastedText) => {
      if (!pastedText || !pastedText.trim()) return;
      pushSnapshot();
      const parsedBlocks = parseTextToBlocks(pastedText);
      const newId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);

      const activePan = activeView === 'notes'
        ? ((documents.find(d => d.id === activeDocId) || documents[0])?.viewport?.pan || { x: 0, y: 140 })
        : (viewport.pan || { x: 0, y: 140 });

      let targetX, targetY;
      if (lastMouseSurfacePos.current && typeof lastMouseSurfacePos.current.x === 'number') {
        targetX = Math.max(48, Math.round(lastMouseSurfacePos.current.x / 24) * 24);
        targetY = Math.max(56, Math.round(lastMouseSurfacePos.current.y / 28) * 28);
      } else {
        targetX = Math.max(48, Math.round((-activePan.x + 200) / 24) * 24);
        targetY = Math.max(56, Math.round((-activePan.y + 180) / 28) * 28);
      }

      const newNote = {
        id: newId,
        x: targetX,
        y: targetY,
        isCard: false,
        date: 'Hoy',
        calendarSynced: false,
        blocks: parsedBlocks
      };

      if (activeView === 'notes') {
        const curDoc = documents.find(d => d.id === activeDocId) || documents[0];
        if (curDoc) {
          handleUpdateDoc({
            ...curDoc,
            notes: [...(curDoc.notes || []), newNote]
          });
        }
      } else {
        setNotes(prev => [...prev, newNote]);
        setSelectedNoteIds([newId]);
      }
    };

    const handleKeyDown = (e) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const activeEl = document.activeElement;
      const isEditingText = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);

      if (isCtrlOrCmd && key === 'z' && !e.shiftKey) {
        if (!isEditingText) {
          e.preventDefault();
          handleUndo();
        }
      } else if ((isCtrlOrCmd && key === 'z' && e.shiftKey) || (isCtrlOrCmd && key === 'y')) {
        if (!isEditingText) {
          e.preventDefault();
          handleRedo();
        }
      } else if (isCtrlOrCmd && key === 'c' && !isEditingText && selectedNoteIds.length > 0) {
        e.preventDefault();
        const selectedNotesList = notes.filter(n => selectedNoteIds.includes(n.id));
        copiedNoteCards.current = JSON.parse(JSON.stringify(selectedNotesList));

        const textContent = selectedNotesList.map(n => {
          return (n.blocks || []).map(b => {
            let line = b.text || '';
            if (b.isHeading) line = `# ${line}`;
            else if (b.isSubheading) line = `## ${line}`;
            else if (b.isCheck) line = `[${b.completed ? 'x' : ' '}] ${line}`;
            else if (b.isBullet) line = `- ${line}`;
            else if (b.isNumber) line = `1. ${line}`;
            if (b.isToggle && b.children?.length) {
              line += '\n' + b.children.map(c => `  - ${c}`).join('\n');
            }
            return line;
          }).join('\n');
        }).join('\n\n---\n\n');
        navigator.clipboard.writeText(textContent);
      } else if (isCtrlOrCmd && key === 'v' && !isEditingText) {
        e.preventDefault();
        const activePan = activeView === 'notes'
          ? ((documents.find(d => d.id === activeDocId) || documents[0])?.viewport?.pan || { x: 0, y: 140 })
          : (viewport.pan || { x: 0, y: 140 });

        let baseTargetX, baseTargetY;
        if (lastMouseSurfacePos.current && typeof lastMouseSurfacePos.current.x === 'number') {
          baseTargetX = Math.max(48, Math.round(lastMouseSurfacePos.current.x / 24) * 24);
          baseTargetY = Math.max(56, Math.round(lastMouseSurfacePos.current.y / 28) * 28);
        } else {
          baseTargetX = Math.max(48, Math.round((-activePan.x + 200) / 24) * 24);
          baseTargetY = Math.max(56, Math.round((-activePan.y + 180) / 28) * 28);
        }

        if (copiedNoteCards.current.length > 0) {
          pushSnapshot();
          const newPastedIds = [];
          const pastedNotes = copiedNoteCards.current.map((n, idx) => {
            const newId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4) + '_' + idx;
            newPastedIds.push(newId);
            return {
              ...JSON.parse(JSON.stringify(n)),
              id: newId,
              x: baseTargetX + (idx * 24),
              y: baseTargetY + (idx * 28)
            };
          });

          if (activeView === 'notes') {
            const curDoc = documents.find(d => d.id === activeDocId) || documents[0];
            if (curDoc) {
              handleUpdateDoc({
                ...curDoc,
                notes: [...(curDoc.notes || []), ...pastedNotes]
              });
            }
          } else {
            setNotes(prev => [...prev, ...pastedNotes]);
            setSelectedNoteIds(newPastedIds);
          }
        } else if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(text => {
            if (text) pasteBlocksToActiveBoard(text);
          }).catch(err => {
            console.warn('Clipboard access denied:', err);
          });
        }
      } else if ((key === 'backspace' || key === 'delete') && !isEditingText && selectedNoteIds.length > 0) {
        e.preventDefault();
        pushSnapshot();
        setNotes(prev => prev.filter(n => !selectedNoteIds.includes(n.id)));
        setSelectedNoteIds([]);
      }
    };

    const handlePasteEvent = (e) => {
      const activeEl = document.activeElement;
      const isEditingText = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
      if (isEditingText) return;

      const pastedText = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (pastedText && pastedText.trim()) {
        e.preventDefault();
        pasteBlocksToActiveBoard(pastedText);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePasteEvent);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handlePasteEvent);
    };
  }, [selectedNoteIds, notes, activeView, activeDocId, documents, viewport, handleUndo, handleRedo, pushSnapshot]);


  // Persistence Effects
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_NOTES, JSON.stringify(notes));
    } catch (e) {
      console.error('Error saving notes:', e);
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PLANNER, JSON.stringify(plannerTasks));
    } catch (e) {
      console.error('Error saving planner tasks:', e);
    }
  }, [plannerTasks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DOCUMENTS, JSON.stringify(documents));
    } catch (e) {
      console.error('Error saving documents:', e);
    }
  }, [documents]);


  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VIEWPORT, JSON.stringify(viewport));
    } catch (e) {
      console.error('Error saving viewport:', e);
    }
  }, [viewport]);

  // ── Cloud sync (Supabase) ──────────────────────────────────────────────
  // Local-first: everything above works identically with no session. Once a
  // user is signed in, reconcile once (cloud wins if it already has data,
  // otherwise push current local state as the initial cloud copy). After
  // that, edits sync to the cloud automatically on a short debounce, and
  // Guardar/Cargar remain available for explicit manual control.
  const { user } = useAuth();
  useAreaPlanSync(user, areaPlan, setAreaPlan);
  // No task stays without an hour: a few seconds after the last change, the engine places the ones that have none
  // (waiting while something is being typed, so a row never jumps away from under the cursor).
  useEffect(() => {
    if (!areaPlan.items.some(needsTime) && !peakItems(areaPlan).length) return undefined;
    let t;
    const run = () => {
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) { t = setTimeout(run, 3000); return; }
      setAreaPlan((p) => applyOffPeak(settleTimes(p)));
    };
    t = setTimeout(run, 5000);
    return () => clearTimeout(t);
  }, [areaPlan]);
  // The EDF Tempo colours of today and tomorrow, for the electricity rule (tomorrow is published late in the morning).
  useEffect(() => {
    let alive = true;
    const load = () => fetchTempoDays().then((days) => { if (alive) setAreaPlan((p) => withTempo(p, days)); });
    load();
    const t = setInterval(load, 30 * 60000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  // Scoreboard for the Tempo guess: remember what it said for the coming days, to compare with the official colour later.
  useEffect(() => {
    let alive = true;
    const load = () => fetchWeek().then((w) => { if (alive && w) { const n = new Date(); const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; setAreaPlan((p) => withTempoLog(p, w.rows, w.official, today)); } });
    load();
    const t = setInterval(load, 3 * 3600000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const gcal = useGcalSync(user, areaPlan, setAreaPlan);
  const reconcileStartedForRef = useRef(null);
  const [reconciledUserId, setReconciledUserId] = useState(null);

  const applyCloudState = (cloud) => {
    setNotes(cloud.notes);
    setDocuments(cloud.documents);
    setPlannerTasks(cloud.plannerTasks);
    setGridMode(cloud.gridMode);
    setViewport(cloud.viewport);
  };

  // Realtime echoes a device's own writes back to it (no origin filtering).
  // Track exactly what we last pushed per item, in the same shape the
  // Realtime payload arrives in, so the echo can be recognized and ignored
  // instead of overwriting local edits made after the push went out.
  const noteSignature = (n) => JSON.stringify({
    id: n.id, x: n.x, y: n.y, isCard: !!n.isCard, isEvent: !!n.isEvent,
    eventDate: n.eventDate || undefined, eventTime: n.eventTime || undefined,
    eventDurationMin: n.eventDurationMin || undefined, calendarSynced: !!n.calendarSynced,
    blocks: n.blocks || []
  });
  const documentSignature = (d) => {
    const pan = d.viewport?.pan || { x: 0, y: 140 };
    const homePin = d.viewport?.homePin || pan;
    return JSON.stringify({
      id: d.id, title: d.title, icon: d.icon,
      viewport: { pan: { x: pan.x, y: pan.y }, homePin: { x: homePin.x, y: homePin.y } }
    });
  };
  const taskSignature = (t) => JSON.stringify({
    id: t.id, noteId: t.noteId || undefined, text: t.text || '', completed: !!t.completed,
    dayKey: t.dayKey, dayIso: t.dayIso || undefined, timeSlot: t.timeSlot, durationMin: t.durationMin || 60
  });

  const pushedContentRef = useRef({});
  const markPushed = ({ notes: pushedNotes, documents: pushedDocs, plannerTasks: pushedTasks }) => {
    const map = pushedContentRef.current;
    (pushedNotes || []).forEach(n => { map[`note:${n.id}`] = noteSignature(n); });
    (pushedDocs || []).forEach(d => {
      map[`doc:${d.id}`] = documentSignature(d);
      (d.notes || []).forEach(n => { map[`note:${n.id}`] = noteSignature(n); });
    });
    (pushedTasks || []).forEach(t => { map[`task:${t.id}`] = taskSignature(t); });
  };

  useEffect(() => {
    if (!user) {
      reconcileStartedForRef.current = null;
      setReconciledUserId(null);
      return;
    }
    if (reconcileStartedForRef.current === user.id) return;
    reconcileStartedForRef.current = user.id;

    (async () => {
      try {
        const cloudHasData = await hasCloudData(user.id);
        if (cloudHasData) {
          applyCloudState(await pullCloudToLocal(user.id));
        } else {
          markPushed({ notes, documents, plannerTasks });
          await syncLocalToCloud(user.id, { notes, documents, plannerTasks, gridMode, viewport });
        }
        setReconciledUserId(user.id);
      } catch (e) {
        console.error('Error reconciling cloud data:', e);
      }
    })();
  }, [user]);

  // Explicit sync in both directions, for the Guardar/Cargar buttons.
  const handleSaveToCloud = useCallback(() => {
    if (!user) return Promise.reject(new Error('No hay sesión iniciada'));
    // Uploading before this device has taken the cloud copy would delete in the cloud whatever it does not have yet.
    if (reconciledUserId !== user.id) return Promise.reject(new Error('Espera: todavía se está descargando tu copia de la nube'));
    markPushed({ notes, documents, plannerTasks });
    return syncLocalToCloud(user.id, { notes, documents, plannerTasks, gridMode, viewport });
  }, [user, reconciledUserId, notes, documents, plannerTasks, gridMode, viewport]);

  // Automatic background sync, once the initial reconcile above has settled
  // (avoids racing a fresh pull with an auto-push of stale pre-reconcile
  // state). Safe now: reconcileTable never wipes cloud rows from a
  // suspiciously-empty local list, and ids are stored as text (matching the
  // app's own client-generated ids) instead of uuid.
  const autoSyncTimeoutRef = useRef(null);
  useEffect(() => {
    if (!user || reconciledUserId !== user.id) return;
    if (autoSyncTimeoutRef.current) clearTimeout(autoSyncTimeoutRef.current);
    autoSyncTimeoutRef.current = setTimeout(() => {
      markPushed({ notes, documents, plannerTasks });
      syncLocalToCloud(user.id, { notes, documents, plannerTasks, gridMode, viewport }).catch(e => {
        console.error('Error en sincronización automática:', e);
      });
    }, 1500);
    return () => clearTimeout(autoSyncTimeoutRef.current);
  }, [notes, documents, plannerTasks, gridMode, viewport, user, reconciledUserId]);

  // Live cross-device sync: merge one changed row at a time into local state
  // (never replace a whole array) so a bad/partial payload can only ever
  // affect the single item it describes, not wipe anything else out.
  const upsertById = (arr, item) => {
    const idx = arr.findIndex(x => x.id === item.id);
    if (idx === -1) return [...arr, item];
    const next = [...arr];
    next[idx] = item;
    return next;
  };
  const removeById = (arr, id) => arr.filter(x => x.id !== id);

  // Returns true (and clears the tracked entry) if `item` matches exactly
  // what we last pushed for it — i.e. this is our own write echoing back,
  // not a genuine external change, so the caller should skip applying it.
  const isOwnEcho = (key, item, signatureFn) => {
    const expected = pushedContentRef.current[key];
    if (expected === undefined) return false;
    const matches = expected === signatureFn(item);
    if (matches) delete pushedContentRef.current[key];
    return matches;
  };

  const handleNoteChange = useCallback(({ eventType, item, documentId, id }) => {
    if (eventType !== 'DELETE' && isOwnEcho(`note:${item.id}`, item, noteSignature)) return;
    if (documentId) {
      setDocuments(prev => prev.map(doc => {
        if (doc.id !== documentId) return doc;
        const notes = eventType === 'DELETE'
          ? removeById(doc.notes || [], id)
          : upsertById(doc.notes || [], item);
        return { ...doc, notes };
      }));
    } else {
      setNotes(prev => eventType === 'DELETE' ? removeById(prev, id) : upsertById(prev, item));
    }
  }, []);

  const handleDocumentChange = useCallback(({ eventType, item, id }) => {
    if (eventType !== 'DELETE' && isOwnEcho(`doc:${item.id}`, item, documentSignature)) return;
    setDocuments(prev => {
      if (eventType === 'DELETE') return prev.filter(d => d.id !== id);
      const idx = prev.findIndex(d => d.id === item.id);
      if (idx === -1) return [...prev, { ...item, notes: [] }];
      const next = [...prev];
      next[idx] = { ...next[idx], ...item };
      return next;
    });
  }, []);

  const handleTaskChange = useCallback(({ eventType, item, id }) => {
    if (eventType !== 'DELETE' && isOwnEcho(`task:${item.id}`, item, taskSignature)) return;
    setPlannerTasks(prev => eventType === 'DELETE' ? removeById(prev, id) : upsertById(prev, item));
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = subscribeToCloudChanges(user.id, {
      onNoteChange: handleNoteChange,
      onDocumentChange: handleDocumentChange,
      onTaskChange: handleTaskChange
    });
    return unsubscribe;
  }, [user, handleNoteChange, handleDocumentChange, handleTaskChange]);

  const handleLoadFromCloud = useCallback(async () => {
    if (!user) throw new Error('No hay sesión iniciada');
    applyCloudState(await pullCloudToLocal(user.id));
  }, [user]);

  // Disable Safari / macOS trackpad horizontal swipe history back/forward navigation
  useEffect(() => {
    const preventSafariHorizontalSwipe = (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
      }
    };
    window.addEventListener('wheel', preventSafariHorizontalSwipe, { passive: false });
    return () => window.removeEventListener('wheel', preventSafariHorizontalSwipe);
  }, []);




  const handleAddNote = (x = 140, y = 160, isCard = false) => {
    pushSnapshot();
    const newNote = {
      id: 'node_' + Date.now(),
      x,
      y,
      isCard,
      date: new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }),
      calendarSynced: false,
      blocks: [
        { id: 'b_' + Date.now(), type: 'text', text: '', completed: false }
      ]
    };
    setNotes(prev => [newNote, ...prev]);
    handleSelectNotes(newNote.id);
  };

  const handleUpdateNote = (updatedNote) => {
    setNotes(prev => prev.map(n => n.id === updatedNote.id ? updatedNote : n));
  };

  const handleDeleteNote = (id) => {
    pushSnapshot();
    setNotes(prev => prev.filter(n => n.id !== id));
    if (selectedNoteId === id) handleSelectNotes(null);
  };

  const handleUpdatePlannerTasks = (actionOrValue) => {
    setPlannerTasks(actionOrValue);
  };

  // Events from before every block had an area. They are never asked about on their own: the ⋮ menu of the computer opens the list.
  const [legacyOpen, setLegacyOpen] = useState(false);
  const legacyEvents = React.useMemo(
    () => collectLegacyEvents({ plannerTasks, notes }),
    [plannerTasks, notes]
  );
  const removeLegacy = (events) => {
    const { taskIds, noteIds } = legacyRemovals(events);
    if (taskIds.size) setPlannerTasks(prev => prev.filter(t => !taskIds.has(t.id)));
    if (noteIds.size) {
      setNotes(prev => prev.map(n => (noteIds.has(n.id) ? { ...n, eventDate: null, eventTime: null, eventDurationMin: null } : n)));
    }
  };
  const handleAssignLegacy = (assignments) => {
    const areaIds = new Set(assignments.map(a => a.areaId));
    setAreaPlan(p => ({
      ...p,
      hidden: p.hidden.filter(h => !areaIds.has(h)),
      items: [...p.items, ...assignments.map(a => legacyToItem(a.ev, a.areaId))]
    }));
    removeLegacy(assignments.map(a => a.ev));
  };

  const handleCalendarSyncSuccess = (noteId, syncData) => {
    setNotes(prev => prev.map(n => {
      if (n.id === noteId) {
        return { ...n, calendarSynced: true, calendarInfo: syncData };
      }
      return n;
    }));
  };

  const handleExportJSON = () => {
    const backupData = { notes, plannerTasks, viewport, areaPlan };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `le-brouillon-backup-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJSON = (e) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], "UTF-8");
      fileReader.onload = (event) => {
        try {
          const imported = JSON.parse(event.target.result);
          if (Array.isArray(imported)) {
            setNotes(imported);
          } else if (imported.notes) {
            setNotes(imported.notes);
            if (imported.plannerTasks) setPlannerTasks(imported.plannerTasks);
            if (imported.areaPlan && Array.isArray(imported.areaPlan.areas)) setAreaPlan(imported.areaPlan);
            if (imported.viewport) setViewport(imported.viewport);
          }
        } catch (err) {
          alert('Archivo JSON no válido.');
        }
      };
    }
  };

  // Adds a bundled timetable to the plan (idempotent); returns what happened for the menu to show.
  const handleImportSchedule = (schedule) => {
    const result = importSchedule(areaPlan, schedule);
    if (result.added > 0) setAreaPlan(result.plan);
    return { added: result.added, total: result.total };
  };

  // Adds a content plan (area, blocks and a stack of posts) to the plan; returns what happened for the menu.
  const handleImportContentPlan = (content) => {
    const error = validateContentPlan(content);
    if (error) return { error };
    const result = importContentPlan(areaPlan, content);
    if (result.added > 0 || result.moved > 0 || JSON.stringify(result.plan.stacks) !== JSON.stringify(areaPlan.stacks)) setAreaPlan(result.plan);
    return { added: result.added, moved: result.moved, total: result.total, area: content.area };
  };

  const [showDocDropdown, setShowDocDropdown] = useState(false);
  const currentDoc = documents.find(d => d.id === activeDocId) || documents[0];

  const handleGoToHomePin = () => {
    if (activeView === 'notes' && currentDoc) {
      const targetHome = currentDoc.viewport?.homePin || { x: 0, y: 140 };
      handleUpdateDoc({
        ...currentDoc,
        viewport: { ...currentDoc.viewport, pan: targetHome }
      });
    } else {
      const targetHome = viewport.homePin || { x: 0, y: 140 };
      setViewport(prev => ({ ...prev, pan: targetHome }));
    }
  };

  const handleConfirmSetHomePin = () => {
    if (activeView === 'notes' && currentDoc) {
      const curPan = currentDoc.viewport?.pan || { x: 0, y: 140 };
      handleUpdateDoc({
        ...currentDoc,
        viewport: { ...currentDoc.viewport, homePin: { ...curPan } }
      });
    } else {
      setViewport(prev => ({ ...prev, homePin: { ...prev.pan } }));
    }
    setShowPinConfirm(false);
  };


  // The dark screens share the computer side bar (DeskShell); on a phone it is not shown.
  const path = window.location.pathname;
  const shell = (node) => <DeskShell path={path} tools={{ onUndo: handleUndo, onRedo: handleRedo, onSave: handleSaveToCloud, onLoad: handleLoadFromCloud, plan: areaPlan, onChange: editPlan, theme, onTheme: setTheme }}>{node}</DeskShell>;
  // on the phone /inicio is the home tab of the app itself, with its dock
  if (path === '/inicio' && !isMobile) return shell(<DeskHome plan={areaPlan} onChange={editPlan} />);
  // on the phone /areas and /iris are tabs of the app itself
  if (path === '/areas' && !isMobile) return shell(<div className="dk-stage"><AreasView plan={areaPlan} onChange={editPlan} onOpenArea={() => { window.location.href = '/?view=planner&tab=day'; }} /></div>);
  if (path === '/iris' && !isMobile) return shell(<div className="dk-stage"><IrisView plan={areaPlan} onChange={editPlan} /></div>);
  // the inbox: on the phone it is a screen of the app itself
  if (path === '/inbox' && !isMobile) return shell(<div className="dk-stage dk-inbox"><InboxView plan={areaPlan} onChange={editPlan} /></div>);
  // objectives (all of them, and one page each) and the supermarket
  if (path === '/objetivos') return shell(<GoalsIndex plan={areaPlan} onChange={editPlan} />);
  if (path.startsWith('/objetivos/')) return shell(<GoalPage plan={areaPlan} id={path.split('/')[2]} onChange={editPlan} />);
  if (path === '/semana') return shell(<WeekPage plan={areaPlan} />);
  if (path === '/viajes') return shell(<TripsPage plan={areaPlan} onChange={editPlan} />);
  if (path === '/comida') return shell(<FoodPage plan={areaPlan} onChange={editPlan} />);
  if (path === '/super') return shell(<GroceryPage plan={areaPlan} onChange={editPlan} />);
  if (path === '/proyectos') return shell(<FutureProjects plan={areaPlan} onChange={editPlan} />);
  // /sumay: its social media pieces at a glance
  if (path === '/sumay') return shell(<SumayPage plan={areaPlan} onChange={editPlan} />);
  // /school: courses, grades and what each one still needs
  if (path === '/school' || path.startsWith('/school/')) return shell(<SchoolPage plan={areaPlan} onChange={editPlan} />);
  // /finanzas: personal finances (same plan, same account)
  if (path === '/finanzas' || path.startsWith('/finanzas/')) return shell(<FinanzasPage plan={areaPlan} onChange={editPlan} />);

  // MediLyft is its tickets console: one screen. /tickets is kept for old links.
  if (/^\/(medilyft|tickets)(\/|$)/.test(path)) return shell(<TicketsPage plan={areaPlan} onChange={editPlan} user={user} />);


  return (
    <div style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative' }}>
      {isMobile ? (
        <MobileAppLayout
          activeView={activeView}
          setActiveView={setActiveView}
          documents={documents}
          activeDocId={activeDocId}
          setActiveDocId={setActiveDocId}
          handleCreateDoc={handleCreateDoc}
          handleUpdateDoc={handleUpdateDoc}
          handleDeleteDoc={handleDeleteDoc}
          notes={notes}
          selectedNoteIds={selectedNoteIds}
          handleSelectNotes={handleSelectNotes}
          handleUpdateNote={handleUpdateNote}
          handleDeleteNote={handleDeleteNote}
          setCalendarModalNote={setCalendarModalNote}
          handleAddNote={handleAddNote}
          gridMode={gridMode}
          setGridMode={setGridMode}
          viewport={viewport}
          setViewport={setViewport}
          autoSortCompleted={autoSortCompleted}
          plannerTasks={plannerTasks}
          areaPlan={areaPlan}
          setAreaPlan={editPlan}
          planTab={planTab}
          setPlanTab={setPlanTab}
          handleUpdatePlannerTasks={handleUpdatePlannerTasks}
          weekOffset={weekOffset}
          setWeekOffset={setWeekOffset}
          setIsSidebarOpen={setIsSidebarOpen}
          onMouseMoveSurface={handleMouseMoveSurface}
          handleGoToHomePin={handleGoToHomePin}
          handleConfirmSetHomePin={handleConfirmSetHomePin}
          showPinConfirm={showPinConfirm}
          setShowPinConfirm={setShowPinConfirm}
          onSaveToCloud={handleSaveToCloud}
          onLoadFromCloud={handleLoadFromCloud}
          theme={theme}
          onThemeChange={setTheme}
          handleUndo={handleUndo}
          handleRedo={handleRedo}
        />
      ) : (
        <DesktopAppLayout
          activeView={activeView}
          setActiveView={setActiveView}
          documents={documents}
          activeDocId={activeDocId}
          setActiveDocId={setActiveDocId}
          handleCreateDoc={handleCreateDoc}
          handleUpdateDoc={handleUpdateDoc}
          handleDeleteDoc={handleDeleteDoc}
          notes={notes}
          selectedNoteIds={selectedNoteIds}
          handleSelectNotes={handleSelectNotes}
          handleUpdateNote={handleUpdateNote}
          handleDeleteNote={handleDeleteNote}
          setCalendarModalNote={setCalendarModalNote}
          handleAddNote={handleAddNote}
          gridMode={gridMode}
          setGridMode={setGridMode}
          viewport={viewport}
          setViewport={setViewport}
          autoSortCompleted={autoSortCompleted}
          setAutoSortCompleted={setAutoSortCompleted}
          plannerTasks={plannerTasks}
          areaPlan={areaPlan}
          setAreaPlan={editPlan}
          planTab={planTab}
          setPlanTab={setPlanTab}
          handleUpdatePlannerTasks={handleUpdatePlannerTasks}
          weekOffset={weekOffset}
          setWeekOffset={setWeekOffset}
          currentWeekLabel={currentWeekLabel}
          handleGoToHomePin={handleGoToHomePin}
          handleConfirmSetHomePin={handleConfirmSetHomePin}
          showPinConfirm={showPinConfirm}
          setShowPinConfirm={setShowPinConfirm}
          showDocDropdown={showDocDropdown}
          setShowDocDropdown={setShowDocDropdown}
          showMoreMenu={showMoreMenu}
          setShowMoreMenu={setShowMoreMenu}
          handleUndo={handleUndo}
          handleRedo={handleRedo}
          handleExportJSON={handleExportJSON}
          handleImportJSON={handleImportJSON}
          onImportSchedule={handleImportSchedule}
          onImportContentPlan={handleImportContentPlan}
          theme={theme}
          onThemeChange={setTheme}
          topExtra={topExtra}
          onTopExtraChange={setTopExtra}
          gcal={gcal}
          legacyCount={legacyEvents.length}
          onOpenLegacy={() => setLegacyOpen(true)}
          setIsSidebarOpen={setIsSidebarOpen}
          onMouseMoveSurface={handleMouseMoveSurface}
          onSaveToCloud={handleSaveToCloud}
          onLoadFromCloud={handleLoadFromCloud}
        />
      )}



      {/* Sidebar List Panel */}
      <SidebarList
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        notes={notes}
        onSelectNote={(id) => {
          handleSelectNotes(id);
          setActiveView('board');
        }}
        onAddNote={() => {
          handleAddNote(200, 200, false);
          setActiveView('board');
        }}
        onOpenCalendarModal={setCalendarModalNote}
      />

      {/* Left Edge Panel — hover left border to reveal */}
      <LeftEdgePanel
        activeView={activeView}
        plannerTasks={plannerTasks}
        boardNotes={notes}
        onUpdatePlannerTasks={handleUpdatePlannerTasks}
        onUpdateBoardNotes={handleUpdateNote}
        areaPlan={areaPlan}
        onChangeAreaPlan={editPlan}
      />

      <ReelDetailHost plan={areaPlan} onChange={editPlan} />

      {legacyOpen && (
        <UnassignedEvents
          events={legacyEvents}
          areas={areaPlan.areas}
          onAssign={handleAssignLegacy}
          onDiscard={removeLegacy}
          onClose={() => setLegacyOpen(false)}
        />
      )}

      {/* Google Calendar Sync Modal */}
      <GoogleCalendarModal
        note={calendarModalNote}
        isOpen={!!calendarModalNote}
        onClose={() => setCalendarModalNote(null)}
        onSyncSuccess={handleCalendarSyncSuccess}
      />
    </div>
  );
}
