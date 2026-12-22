// A rough week-ahead guess of the EDF Tempo colour, from the weather. It is NOT the official colour: that is published the
// morning before. Built from 2019-2026 history (api-couleur-tempo.fr colours + Open-Meteo temperatures, eight big cities
// weighted by population): on seasons it had not seen, it picked the exact colour about 70 % of the time.
// Free public APIs, no key, no personal data.
const COLORS = 'https://www.api-couleur-tempo.fr/api';
const WEATHER = 'https://api.open-meteo.com/v1/forecast';
// Paris, Lyon, Marseille, Lille, Toulouse, Nantes, Strasbourg, Bordeaux: lat, lon, weight
const CITIES = [[48.85, 2.35, 12.3], [45.76, 4.84, 2.3], [43.30, 5.37, 1.9], [50.63, 3.06, 1.2], [43.60, 1.44, 1.5], [47.22, -1.55, 1.0], [48.57, 7.75, 0.8], [44.84, -0.58, 1.4]];

// Weekdays Nov-Mar, 2019-2026: share of days of each colour (azul, blanco, rojo, in %) by national mean temperature.
export const TEMP_BANDS = [
  [-99, 0, [0, 0, 100]], [0, 2, [2, 16, 81]], [2, 4, [2, 34, 62]], [4, 6, [11, 61, 26]],
  [6, 8, [34, 52, 13]], [8, 10, [66, 28, 4]], [10, 12, [89, 6, 4]], [12, 99, [100, 0, 0]]
];

const redSeason = (d) => d.getMonth() >= 10 || d.getMonth() <= 2;
// { azul, blanco, rojo } in %, or null when the table does not apply (outside the red season it was not measured).
export function probsFor(date, tempC) {
  if (date.getDay() === 0) return { azul: 100, blanco: 0, rojo: 0 };
  if (!redSeason(date) || typeof tempC !== 'number' || Number.isNaN(tempC)) return null;
  const band = TEMP_BANDS.find(([lo, hi]) => tempC >= lo && tempC < hi);
  let [azul, blanco, rojo] = band[2];
  if (date.getDay() === 6) { blanco += rojo; rojo = 0; azul = 100 - blanco; } // red never falls on a Saturday
  return { azul, blanco, rojo };
}

export const guessOf = (p) => (!p ? null : p.rojo >= 50 ? 'rojo' : p.rojo >= 25 ? 'posible rojo' : p.azul >= 50 ? 'azul' : 'blanco');

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const season = (d) => (d.getMonth() >= 8 ? `${d.getFullYear()}-${d.getFullYear() + 1}` : `${d.getFullYear() - 1}-${d.getFullYear()}`);

// { rows, official }: rows = today and the next 9 days ({ iso, date, temp, official, probs }); official = every colour already
// published this season, by date. null if the weather could not be read.
export async function fetchWeek(get = fetch, now = new Date()) {
  const q = `latitude=${CITIES.map((c) => c[0]).join(',')}&longitude=${CITIES.map((c) => c[1]).join(',')}&daily=temperature_2m_mean&forecast_days=10&timezone=Europe%2FParis`;
  const [w, c] = await Promise.all([
    get(`${WEATHER}?${q}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    get(`${COLORS}/joursTempo?periode=${season(now)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  ]);
  const places = Array.isArray(w) ? w : null;
  if (!places || places.length !== CITIES.length) return null;
  const official = {}; (Array.isArray(c) ? c : []).forEach((x) => { if (x.codeJour >= 1 && x.codeJour <= 3) official[x.dateJour] = ['azul', 'blanco', 'rojo'][x.codeJour - 1]; });
  const days = places[0].daily.time;
  const rows = days.map((iso, i) => {
    let sum = 0; let wt = 0;
    places.forEach((p, k) => { const v = p.daily.temperature_2m_mean[i]; if (typeof v === 'number') { sum += v * CITIES[k][2]; wt += CITIES[k][2]; } });
    const temp = wt ? sum / wt : null;
    const date = new Date(`${iso}T12:00:00`);
    return { iso, date, temp, official: official[iso] || null, probs: probsFor(date, temp) };
  });
  return { rows, official };
}

// The five months of the red season that holds `now`: [{ year, month }] from November to March.
export function seasonMonths(now = new Date()) {
  const y = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return [[y, 10], [y, 11], [y + 1, 0], [y + 1, 1], [y + 1, 2]].map(([year, month]) => ({ year, month }));
}

// What to say about the red days left. In February-March, leftover reds tend to be spent on mild days (2025-26: 14 of them in March).
export function quotaNote(left, now = new Date()) {
  if (!left || typeof left.rojo !== 'number') return null;
  const m = now.getMonth();
  if ((m === 1 || m === 2) && left.rojo >= 5) return `Quedan ${left.rojo} rojos y se acaba la temporada: si sobran, suelen gastarse en días suaves de marzo (el año pasado fueron 14), aunque no haga frío.`;
  if (m >= 10 || m === 0) return `Quedan ${left.rojo} rojos para lo que resta de temporada (hasta el 31 de marzo).`;
  return `Quedan ${left.rojo} rojos esta temporada.`;
}

// ---- Scoreboard: what the guess said for each coming day, kept to compare with the official colour once it is published.
// plan.tempoLog = { 'AAAA-MM-DD': { g: guessed colour (the likeliest), p: [azul, blanco, rojo] %, t: °C, o?: official colour } }
// A day's guess is rewritten while it is not published (the last one before publication counts); once published it is frozen
// with its result. Sundays are left out (always blue, it would flatter the score) and so is anything outside Nov-Mar.
const COLOR_NAMES = ['azul', 'blanco', 'rojo'];
const EMPTY = {};
export function recordGuesses(log, rows, official, today) {
  const cur = log || EMPTY;
  let out = cur;
  const put = (iso, v) => { if (JSON.stringify(out[iso]) !== JSON.stringify(v)) out = { ...out, [iso]: v }; };
  rows.forEach((d) => {
    if (d.iso < today || d.date.getDay() === 0) return;
    const known = official[d.iso] || d.official;
    const e = cur[d.iso];
    if (known) { if (e && !e.o) put(d.iso, { ...e, o: known }); return; }
    if (e && e.o) return;
    if (!d.probs) return;
    const p = [d.probs.azul, d.probs.blanco, d.probs.rojo];
    put(d.iso, { g: COLOR_NAMES[p.indexOf(Math.max(...p))], p, t: Math.round(d.temp * 10) / 10 });
  });
  return out;
}
export const withTempoLog = (plan, rows, official, today) => { const next = recordGuesses(plan.tempoLog, rows, official, today); return next === EMPTY || next === plan.tempoLog ? plan : { ...plan, tempoLog: next }; };

// { since, total, hits, reds: days it said "rojo" and how many were, missedReds: reds it did not say }
export function scoreboard(log, official = {}) {
  const days = Object.entries(log || {}).sort(([a], [b]) => (a < b ? -1 : 1));
  const done = days.map(([iso, e]) => [iso, e, e.o || official[iso]]).filter(([, , o]) => o);
  const said = done.filter(([, e]) => e.g === 'rojo');
  return {
    since: days.length ? days[0][0] : null,
    total: done.length,
    hits: done.filter(([, e, o]) => e.g === o).length,
    saidRed: said.length, saidRedHit: said.filter(([, , o]) => o === 'rojo').length,
    reds: done.filter(([, , o]) => o === 'rojo').length, redsCaught: done.filter(([, e, o]) => o === 'rojo' && e.g === 'rojo').length
  };
}
