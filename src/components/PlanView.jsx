import React, { useEffect, useMemo, useState } from 'react';
import { AreaPlanner } from './AreaPlanner';
import { MonthGrid } from './MonthGrid';
import { WeeklyPlanner } from './WeeklyPlanner';
import { SocialManager } from './SocialManager';
import { SchedulerPage } from './SchedulerPage';
import { MobileDayView } from './MobileDayView';
import { PhoneBoard, PhoneCalendar } from './PhonePlan';
import { PlanBadgeContext } from './planBadges';
import { isoOf } from '../lib/areaPlan';
import { overdueItems } from '../lib/scheduler/overdue';

// One view for the whole plan: the full day, the area board, the week and the month all read
// and write the same plan, so switching tabs never changes the information.
export function PlanView(props) {
  // Overdue items show as a count on the Motor tab, in every plan view.
  const overdue = useMemo(() => overdueItems(props.areaPlan, isoOf(new Date())).length, [props.areaPlan.items]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <PlanBadgeContext.Provider value={useMemo(() => ({ motor: overdue }), [overdue])}>
      <PlanViewBody {...props} />
    </PlanBadgeContext.Provider>
  );
}

function PlanViewBody({ tab: rawTab, onTabChange, areaPlan, onChangeAreaPlan, onBack, compact, boardArea, ...weeklyProps }) {
  const tab = rawTab === 'board' && !compact ? 'day' : rawTab; // the old area board is gone on the computer
  const [focusDay, setFocusDay] = useState(null); // a day tapped on the phone board or calendar
  const [grid, setGrid] = useState(false); // phone: the full grid instead of the thumb-sized view
  useEffect(() => { setGrid(false); }, [tab]);
  const openDay = (day) => { setFocusDay(day); onTabChange('day'); };
  // On the phone the day is a checklist (area bar + big check boxes), not the 15-minute grid.
  if (tab === 'day' && compact) {
    return <MobileDayView plan={areaPlan} onChange={onChangeAreaPlan} tab={tab} onTabChange={onTabChange} initialDay={focusDay} onSeen={() => setFocusDay(null)} />;
  }
  const thumb = compact && !grid && (tab === 'board' || tab === 'week' || tab === 'month');
  if (thumb && tab === 'board') return <PhoneBoard initialArea={boardArea} plan={areaPlan} onChange={onChangeAreaPlan} tab={tab} onTabChange={onTabChange} onOpenDay={openDay} onGrid={() => setGrid(true)} />;
  if (thumb) return <PhoneCalendar key={tab} plan={areaPlan} onChange={onChangeAreaPlan} mode={tab} onTabChange={onTabChange} onOpenDay={openDay} onGrid={() => setGrid(true)} />;
  const full = (node) => (compact && grid ? <div className="pp-wrap"><button type="button" className="pp-back" onClick={() => setGrid(false)}>← Volver a la vista de teléfono</button><div className="pp-fill">{node}</div></div> : node);
  if (tab === 'board' || tab === 'day') {
    return full(
      <AreaPlanner
        plan={areaPlan}
        onChange={onChangeAreaPlan}
        onBack={onBack}
        compact={compact}
        lens={tab === 'day' ? 'day' : 'areas'}
        tab={tab}
        onTabChange={onTabChange}
      />
    );
  }
  if (tab === 'grid30') {
    return <MonthGrid plan={areaPlan} onChange={onChangeAreaPlan} compact={compact} tab={tab} onTabChange={onTabChange} />;
  }
  if (tab === 'social') {
    return <SocialManager plan={areaPlan} onChange={onChangeAreaPlan} onBack={onBack} compact={compact} tab={tab} onTabChange={onTabChange} />;
  }
  if (tab === 'motor') {
    return <SchedulerPage plan={areaPlan} onChange={onChangeAreaPlan} onBack={onBack} compact={compact} tab={tab} onTabChange={onTabChange} />;
  }
  return full(
    <WeeklyPlanner
      {...weeklyProps}
      onTransitionToBoard={onBack}
      areaPlan={areaPlan}
      onChangeAreaPlan={onChangeAreaPlan}
      mode={tab}
      onModeChange={onTabChange}
    />
  );
}
