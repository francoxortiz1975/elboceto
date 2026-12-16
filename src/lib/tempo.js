// EDF Tempo day colours, from the public community API api-couleur-tempo.fr (not an official EDF service). No key, no personal data.
const BASE = 'https://www.api-couleur-tempo.fr/api';
export const TEMPO_COLORS = { 1: 'azul', 2: 'blanco', 3: 'rojo' };
export const TEMPO_TOTAL = { rojo: 22, blanco: 43 }; // blue: the rest of the season

// Price per kWh in euros, all taxes, in force since 1 August 2026 (from comparison sites, not EDF's own page).
// Day = heures pleines (6h–22h), night = heures creuses. Blue is the base.
export const TEMPO_PRICE = { azul: { day: 0.1654, night: 0.1356 }, blanco: { day: 0.1921, night: 0.1536 }, rojo: { day: 0.7295, night: 0.1615 } };
const extra = (x, base) => (x / base >= 2 ? `${(x / base).toFixed(1).replace('.', ',')} veces el azul` : `+${Math.round((x / base - 1) * 100)} %`);
const cents = (x) => `${(x * 100).toFixed(1).replace('.', ',')} c€`;
export function tempoCost(color) {
  const p = TEMPO_PRICE[color]; const b = TEMPO_PRICE.azul;
  return color === 'azul' ? { day: cents(p.day), night: cents(p.night) } : { day: extra(p.day, b.day), night: extra(p.night, b.night) };
}

// Contract rules, used to say something useful while tomorrow is not published yet:
// Sunday is always blue; red never falls on a weekend and only exists from 1 November to 31 March.
export function possibleColors(date) {
  const dow = date.getDay(); const m = date.getMonth();
  if (dow === 0) return ['azul'];
  const redSeason = m >= 10 || m <= 2;
  return dow === 6 || !redSeason ? ['azul', 'blanco'] : ['azul', 'blanco', 'rojo'];
}

const colorOf = (day) => (day && TEMPO_COLORS[day.codeJour]) || null;

export function readTempo(today, tomorrow, stats) {
  const s = stats || {};
  return {
    today: colorOf(today), tomorrow: colorOf(tomorrow),
    left: typeof s.joursRougesRestants === 'number' ? { rojo: s.joursRougesRestants, blanco: s.joursBlancsRestants, azul: s.joursBleusRestants, azulTotal: s.joursBleusRestants + s.joursBleusConsommes } : null
  };
}

export async function fetchTempo(get = fetch) {
  const one = (p) => get(`${BASE}/${p}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [a, b, c] = await Promise.all([one('jourTempo/today'), one('jourTempo/tomorrow'), one('stats')]);
  return a || b || c ? readTempo(a, b, c) : null;
}

// The colours of today and tomorrow by date, to keep in the plan. Tomorrow is missing until it is published (late morning).
export async function fetchTempoDays(get = fetch, now = new Date()) {
  const iso = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const one = (p) => get(`${BASE}/${p}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [a, b] = await Promise.all([one('jourTempo/today'), one('jourTempo/tomorrow')]);
  const out = {};
  [[a, 0], [b, 1]].forEach(([day, n]) => { const c = colorOf(day); if (c) out[day.dateJour || iso(n)] = c; });
  return out;
}
