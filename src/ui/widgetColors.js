// Widget colors: each one is a single hue with its own gradient (light to deep). The user picks one per widget; the choice is saved in plan.ui.widgets
// (so it syncs with the account). Pure helpers: no file or network access.
export const WIDGET_COLORS = [
  { key: 'azul', name: 'Azul', a1: '#6fb1ff', a2: '#2f6bf0' },
  { key: 'violeta', name: 'Violeta', a1: '#b79cff', a2: '#7c4df0' },
  { key: 'naranja', name: 'Naranja', a1: '#ffbf70', a2: '#f2762e' },
  { key: 'verde', name: 'Verde', a1: '#6ee7b0', a2: '#16a36a' },
  { key: 'rojo', name: 'Rojo', a1: '#ff8a80', a2: '#e23d3d' },
  { key: 'plata', name: 'Plata', a1: '#e9eef6', a2: '#8f9cb2' }
];
const BY_KEY = Object.fromEntries(WIDGET_COLORS.map((c) => [c.key, c]));
export const colorOf = (key, fallback = 'plata') => BY_KEY[key] || BY_KEY[fallback] || WIDGET_COLORS[0];
export const hexRgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// a lighter tint of the color, for dots and markers
export const softOf = (h) => '#' + hexRgb(h).map((v) => Math.round(v + (255 - v) * 0.7).toString(16).padStart(2, '0')).join('');

export const widgetPrefs = (plan) => (plan && plan.ui && plan.ui.widgets) || {};
export const widgetKey = (plan, id, def) => { const k = widgetPrefs(plan)[id]; return BY_KEY[k] ? k : def; };
export const widgetColor = (plan, id, def) => colorOf(widgetKey(plan, id, def));
// null (or the default) removes the saved choice, so a widget with no choice follows its default
export function setWidgetColor(plan, id, key) {
  const prefs = { ...widgetPrefs(plan) };
  if (key && BY_KEY[key]) prefs[id] = key; else delete prefs[id];
  return { ...plan, ui: { ...(plan.ui || {}), widgets: prefs } };
}
// inline style that gives a widget its color variables
// light mode takes a deeper pair (the dark pair is tuned for black and washes out on beige): the same hue, darkened
const shade = (h, k) => '#' + hexRgb(h).map((v) => Math.round(v * (1 - k)).toString(16).padStart(2, '0')).join('');
export const widgetStyle = (color) => ({
  '--a1': color.a1, '--a2': color.a2, '--g1': hexRgb(color.a1).join(','),
  '--a1-lt': shade(color.a1, 0.42), '--a2-lt': shade(color.a2, 0.14), '--g1-lt': hexRgb(shade(color.a1, 0.42)).join(',')
});
