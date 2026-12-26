import { useState } from 'react';

// Which titled groups of the menu are folded. A choice of this device, remembered between visits.
const KEY = 'fldsmdfr_nav_closed_v1';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export function useNavGroups() {
  const [closed, setClosed] = useState(read);
  const toggle = (title) => setClosed((cur) => {
    const next = cur.includes(title) ? cur.filter((t) => t !== title) : [...cur, title];
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });
  return { isOpen: (title) => !closed.includes(title), toggle };
}
