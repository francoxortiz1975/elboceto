import React, { useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { openReel } from '../lib/contentPlan';
import { deadlinesOn, DEADLINE_KIND_ES } from '../lib/school';
import { hidesDone, AREA_COLORS, AREA_DRAG_TYPE, addDays, fromIso, isoOf, fmtMin, hasAreaDrag, placeAreaItem, rollingMonth } from '../lib/areaPlan';
import './MonthCalendar.css';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MAX_CHIPS = 5; // events shown per day; with more, the last slot says how many are hidden

// Rolling month (today up to one month ahead) of the area plan, plus the
// planner's dated tasks in neutral. Days outside that window are dimmed.
// Clicking a day opens its week; area chips can be dragged to another day.
export function MonthCalendar({ areaPlan, plannerTasks, monthOffset, onOpenDay, onChangeAreaPlan }) {
  const [overIso, setOverIso] = useState(null);
  const [movingId, setMovingId] = useState(null);
  const gestureEnd = useRef(0);

  const todayIso = isoOf(new Date());
  const { anchor, end, gridStart, rows } = rollingMonth(monthOffset, todayIso);
  const cells = Array.from({ length: rows * 7 }, (_, i) => {
    const iso = addDays(gridStart, i);
    const d = fromIso(iso);
    const label = d.getDate() === 1 || i === 0
      ? `${d.getDate()} ${d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}`
      : String(d.getDate());
    return { iso, label, first: d.getDate() === 1, inWindow: iso >= anchor && iso <= end };
  });

  const areas = areaPlan?.areas || [];
  const hidden = areaPlan?.hidden || [];
  const areaById = Object.fromEntries(areas.map((a) => [a.id, a]));
  const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];

  const chipsFor = (iso) => {
    const fromAreas = (areaPlan?.items || [])
      .filter((it) => it.day === iso && areaById[it.area] && !hidden.includes(it.area) && !(hidesDone(areaPlan) && it.done))
      .map((it) => ({
        key: it.id, item: it, text: it.text, done: !!it.done, locked: !!it.lock,
        color: colorOf(areaById[it.area]), area: areaById[it.area].name, note: it.note,
        at: typeof it.at === 'number' ? it.at : null
      }));
    const fromPlanner = (plannerTasks || [])
      .filter((t) => t.dayIso === iso && t.timeSlot && t.timeSlot !== 'all_day' && !(hidesDone(areaPlan) && t.completed))
      .map((t) => ({
        key: t.id, item: null, text: t.text, done: !!t.completed, color: null, area: 'Planificador',
        at: Number(t.timeSlot.slice(0, 2)) * 60 + Number(t.timeSlot.slice(3, 5))
      }));
    // exams and deliveries of School: first in the day, red for an exam and orange for the rest; they are read-only here
    const fromSchool = deadlinesOn(areaPlan, iso).map(({ course, deadline }) => ({
      key: `dl:${deadline.id}`, item: null, exam: true, text: `${deadline.label || DEADLINE_KIND_ES[deadline.kind] || 'Fecha'} · ${course.name}`, done: false,
      color: deadline.kind === 'exam' ? '#ef4444' : '#f59e0b', area: DEADLINE_KIND_ES[deadline.kind] || 'Fecha', note: deadline.note,
      at: deadline.time && /^\d{1,2}:\d{2}$/.test(deadline.time) ? Number(deadline.time.split(':')[0]) * 60 + Number(deadline.time.split(':')[1]) : null
    }));
    return [...fromSchool, ...[...fromAreas, ...fromPlanner].sort((x, y) => (x.at ?? 1e6) - (y.at ?? 1e6))];
  };

  const startMove = (e, chip) => {
    if (e.button !== 0 || !chip.item || chip.locked) return;
    if (e.pointerType === 'touch') return; // a finger scrolls; it never drags a block to another day
    const sx = e.clientX;
    const sy = e.clientY;
    let active = false;
    let last = chip.item.day;
    const move = (ev) => {
      if (!active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        active = true;
        setMovingId(chip.key);
        document.body.classList.add('ap-moving');
      }
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const cell = hit && hit.closest('[data-iso]');
      if (!cell) return;
      setOverIso(cell.dataset.iso);
      if (cell.dataset.iso === last) return;
      last = cell.dataset.iso;
      onChangeAreaPlan((p) => ({
        ...p, items: p.items.map((i) => (i.id === chip.key ? { ...i, day: last } : i))
      }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('ap-moving');
      if (active) gestureEnd.current = Date.now();
      setMovingId(null);
      setOverIso(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  return (
    <div className="mc-wrap">
      <div className="mc-grid" style={{ gridTemplateRows: `auto repeat(${rows}, minmax(92px, 1fr))` }}>
        {WEEKDAYS.map((w) => <div key={w} className="mc-weekday font-mono">{w}</div>)}
        {cells.map((c) => {
          const chips = chipsFor(c.iso);
          const overflow = chips.length > MAX_CHIPS;
          const shown = overflow ? chips.slice(0, MAX_CHIPS - 1) : chips;
          const extra = chips.length - shown.length;
          return (
            <div
              key={c.iso}
              data-iso={c.iso}
              className={`mc-cell${c.inWindow ? '' : ' out'}${c.first ? ' first' : ''}${c.iso === todayIso ? ' today' : ''}${overIso === c.iso ? ' over' : ''}`}
              onClick={() => { if (Date.now() - gestureEnd.current > 400) onOpenDay(c.iso); }}
              onDragOver={(e) => { if (hasAreaDrag(e)) { e.preventDefault(); if (overIso !== c.iso) setOverIso(c.iso); } }}
              onDragLeave={() => setOverIso((cur) => (cur === c.iso ? null : cur))}
              onDrop={(e) => {
                if (!hasAreaDrag(e)) return;
                e.preventDefault();
                const id = e.dataTransfer.getData(AREA_DRAG_TYPE);
                onChangeAreaPlan((p) => placeAreaItem(p, id, { day: c.iso, at: 'any' }));
                setOverIso(null);
              }}
              title={fromIso(c.iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
            >
              <span className="mc-num font-mono">{c.label}</span>
              <div className={`mc-chips${shown.length + (overflow ? 1 : 0) >= 4 ? ' dense' : ''}`} style={{ '--n': shown.length + (overflow ? 1 : 0) }}>
                {shown.map((chip) => (
                  <div
                    key={chip.key}
                    className={`mc-chip${chip.locked ? ' locked' : ''}${chip.done ? ' done' : ''}${chip.item ? '' : ' plain'}${chip.exam ? ' exam' : ''}${movingId === chip.key ? ' moving' : ''}`}
                    style={chip.color ? { '--c': chip.color } : undefined}
                    title={`${chip.area}${chip.at !== null ? ` · ${fmtMin(chip.at)}` : ''}${chip.note ? ` · ${chip.note}` : ''}`}
                    onPointerDown={(e) => startMove(e, chip)}
                    onClick={(e) => {
                      if (!chip.item || !chip.item.reel) return;
                      e.stopPropagation(); // do not also open the day
                      if (Date.now() - gestureEnd.current > 400) openReel(chip.item);
                    }}
                  >
                    {chip.at !== null && <span className="mc-time font-mono">{fmtMin(chip.at)}</span>}
                    {chip.locked && <Lock className="mc-lock" size={10} aria-label="Con candado" />}
                    <span className="mc-text">{chip.text || '…'}</span>
                  </div>
                ))}
                {overflow && <div className="mc-more font-mono">+{extra}<span className="mc-more-label"> más</span></div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
