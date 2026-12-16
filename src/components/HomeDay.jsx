// Today on the home screens, drawn exactly like the Day view: the same rows, the same "⋯" sheet, and the automatic
// and development-queue blocks folded under "Auto".
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AREA_COLORS } from '../lib/areaPlan';
import { DayRow, ItemSheet, isBackstage } from './MobileDayView';
import { DayRows, StyleToggle, useDayStyle } from './DayRows';
import './HomeDay.css';

export function HomeDay({ plan, onChange, list, current, today, hide }) {
  const [showAuto, setShowAuto] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [dayStyle, toggleStyle] = useDayStyle();
  const clock = new Date(); // the home screens redraw every half minute
  const busy = plan.items.filter((i) => i.day === today && !isBackstage(i)); // classes included: they are not free time
  const colorOf = (a) => AREA_COLORS[a.c % AREA_COLORS.length];
  const seen = list.filter((i) => !(hide && i.done));
  const mine = seen.filter((i) => !isBackstage(i));
  const auto = seen.filter(isBackstage);
  const open = openId ? plan.items.find((i) => i.id === openId) : null;
  const patch = (id, p) => onChange((prev) => ({ ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
  const row = (it, late) => (
    <DayRow key={it.id} late={late} it={it} area={plan.areas.find((a) => a.id === it.area) || plan.areas[0]} color={colorOf(plan.areas.find((a) => a.id === it.area) || plan.areas[0])} now={it.id === current}
      onToggle={() => patch(it.id, { done: !it.done })} onOpen={() => setOpenId(it.id)} />
  );
  return (
    <div className="hd">
      <DayRows style={dayStyle} items={mine} busy={busy} now={clock.getHours() * 60 + clock.getMinutes()} row={row} />
      {auto.length > 0 && (
        <>
          <button type="button" className="md-autotoggle" aria-expanded={showAuto} onClick={() => setShowAuto((v) => !v)}>Auto <b>{auto.length}</b> <span aria-hidden="true">{showAuto ? '⌄' : '›'}</span></button>
          {showAuto && <ul>{auto.map((it) => row(it, ''))}</ul>}
        </>
      )}
      {mine.length > 0 && <StyleToggle style={dayStyle} onToggle={toggleStyle} />}
      {open && createPortal(
        // clicks in the sheet must not reach the card underneath (React bubbles them through portals)
        <div className="hd hd-sheet" onClick={(e) => e.stopPropagation()}>
          <ItemSheet key={open.id} plan={plan} it={open} areas={plan.areas} colorOf={colorOf} today={today}
            onPatch={(p) => patch(open.id, p)}
            onReschedule={(p) => { patch(open.id, p); setOpenId(null); }}
            onDelete={() => { onChange((prev) => ({ ...prev, items: prev.items.filter((i) => i.id !== open.id) })); setOpenId(null); }}
            onClose={() => setOpenId(null)} />
        </div>, document.body)}
    </div>
  );
}
