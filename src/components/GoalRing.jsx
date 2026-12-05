import React from 'react';
import { AREA_COLORS } from '../lib/areaPlan';

// The ring of the home map: one segment per area in its colour, filled with the share of its objectives already achieved.
export function GoalRing({ progress }) {
  const n = progress.parts.length || 1;
  const len = 2 * Math.PI * 74; const seg = len / n; const arc = Math.max(1, seg - 5);
  return (
    <svg viewBox="0 0 164 164" aria-hidden="true">
      {progress.parts.map(({ area, share }, i) => (
        <g key={area.id} transform={`rotate(${-90 - 180 / n + (i * 360) / n} 82 82)`} fill="none" strokeWidth="9" stroke={AREA_COLORS[area.c % AREA_COLORS.length]}>
          <circle cx="82" cy="82" r="74" opacity=".34" strokeDasharray={`${arc} ${len}`} />
          {share > 0 && <circle cx="82" cy="82" r="74" strokeDasharray={`${arc * share} ${len}`} />}
        </g>
      ))}
    </svg>
  );
}
