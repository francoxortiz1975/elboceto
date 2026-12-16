import React from 'react';
import { Check } from 'lucide-react';
import { fmtMin } from '../lib/areaPlan';
import { SLOTS, toggleAte } from '../lib/food';
import './MealRow.css';

// A meal inside a day: neutral, with its emoji, and one tap to say it was eaten.
export function MealRow({ it, onChange }) {
  const [label, emoji] = SLOTS[it.meal];
  return (
    <li className={`meal-row${it.done ? ' done' : ''}`}>
      <span className="meal-emoji" aria-hidden="true">{emoji}</span>
      <a href="/comida" onClick={(e) => e.stopPropagation()}><small>{fmtMin(it.at)} · {label}</small>{it.text}</a>
      <button type="button" aria-pressed={it.done} aria-label={`Comí: ${label}`} onClick={(e) => { e.stopPropagation(); onChange((p) => toggleAte(p, it.day, it.meal)); }}>{it.done ? <Check size={15} /> : 'Comí'}</button>
    </li>
  );
}
