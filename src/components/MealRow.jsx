import React from 'react';
import { SLOTS, answer, photoOf, setMealTime } from '../lib/food';
import './MealRow.css';

// A meal inside a day: neutral, with its emoji, and one tap to say whether it was eaten. Once answered it goes away.
export function MealRow({ it, onChange }) {
  const [label, emoji] = SLOTS[it.meal];
  const say = (what) => (e) => { e.stopPropagation(); onChange((p) => answer(p, it.day, it.meal, what)); };
  return (
    <li className="meal-row">
      {photoOf(it.recipe) ? <img className="meal-photo" src={photoOf(it.recipe)} alt="" /> : <span className="meal-emoji" aria-hidden="true">{emoji}</span>}
      <a href="/comida" onClick={(e) => e.stopPropagation()}><small>{label}</small>{it.text}</a>
      <input type="time" step="900" className="meal-time" aria-label={`Hora: ${label}`} value={`${String(Math.floor(it.at / 60)).padStart(2, '0')}:${String(it.at % 60).padStart(2, '0')}`} onClick={(e) => e.stopPropagation()}
        onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); onChange((p) => setMealTime(p, it.day, it.meal, Number.isNaN(m) ? null : h * 60 + m)); }} />
      <button type="button" aria-label={`Comí: ${label}`} onClick={say('ate')}>Comí</button>
      <button type="button" className="no" aria-label={`No comí: ${label}`} onClick={say('skipped')}>No comí</button>
    </li>
  );
}
