import React from 'react';
import { fmtMin } from '../lib/areaPlan';
import { SLOTS, answer, photoOf } from '../lib/food';
import './MealRow.css';

// A meal inside a day: neutral, with its emoji, and one tap to say whether it was eaten. Once answered it goes away.
export function MealRow({ it, onChange }) {
  const [label, emoji] = SLOTS[it.meal];
  const say = (what) => (e) => { e.stopPropagation(); onChange((p) => answer(p, it.day, it.meal, what)); };
  return (
    <li className="meal-row">
      {photoOf(it.recipe) ? <img className="meal-photo" src={photoOf(it.recipe)} alt="" /> : <span className="meal-emoji" aria-hidden="true">{emoji}</span>}
      <a href="/comida" onClick={(e) => e.stopPropagation()}><small>{fmtMin(it.at)} · {label}</small>{it.text}</a>
      <button type="button" aria-label={`Comí: ${label}`} onClick={say('ate')}>Comí</button>
      <button type="button" className="no" aria-label={`No comí: ${label}`} onClick={say('skipped')}>No comí</button>
    </li>
  );
}
