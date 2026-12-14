// The shared log of a project: what was discussed, decided and changed, written by the person, by their work conversation
// and by the IRIS one. Plus "En qué estamos": a short note that is rewritten, not piled up. Pure functions.
// plan.journal = { entries: [{ id, area, t, by, type, text, code?, updated }], states: { [area]: { done, now, blocked, by, updated } }, reads: { 'area:who': iso } }
import { uid } from './areaPlan';

export const AUTHORS = { yo: 'Tú', conversacion: 'Conversación', iris: 'IRIS' };
export const TYPES = { decision: 'Decisión', cambio: 'Cambio de rumbo', discusion: 'Discusión', avance: 'Avance' };
export const LIMITS = { done: 6, now: 4, blocked: 3, line: 160, text: 700 };
const FIRST = 15; // entries a conversation gets the first time
const MAX = 400;

const all = (plan) => (plan.journal && plan.journal.entries) || [];
const put = (plan, patch) => ({ ...plan, journal: { ...(plan.journal || {}), ...patch } });
export const entriesOf = (plan, area) => all(plan).filter((e) => e.area === area).sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0));
export const stateOfArea = (plan, area) => ((plan.journal && plan.journal.states) || {})[area] || { done: [], now: [], blocked: [] };

const clean = (s) => String(s || '').replace(/\r/g, '').trim().slice(0, LIMITS.text);
const lines = (v, n) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((s) => String(s).replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim().slice(0, LIMITS.line)).filter(Boolean).slice(0, n);

export function addEntry(plan, area, { text, by = 'yo', type = 'discusion', code = '' }, id = uid(), now = new Date()) {
  const body = clean(text);
  if (!area || !body) return plan;
  const t = now.toISOString();
  const e = { id, area, t, updated: t, by: AUTHORS[by] ? by : 'yo', type: TYPES[type] ? type : 'discusion', text: body, ...(code ? { code: String(code).trim().slice(0, 20) } : {}) };
  return put(plan, { entries: [...all(plan), e].slice(-MAX) });
}
export function editEntry(plan, id, text, now = new Date()) {
  const body = clean(text);
  if (!body || !all(plan).some((e) => e.id === id && e.text !== body)) return plan;
  return put(plan, { entries: all(plan).map((e) => (e.id === id ? { ...e, text: body, updated: now.toISOString() } : e)) });
}
export const removeEntry = (plan, id) => put(plan, { entries: all(plan).filter((e) => e.id !== id) });

export function setState(plan, area, { done, now: doing, blocked }, by = 'yo', at = new Date()) {
  const prev = stateOfArea(plan, area);
  const next = {
    done: done === undefined ? prev.done : lines(done, LIMITS.done),
    now: doing === undefined ? prev.now : lines(doing, LIMITS.now),
    blocked: blocked === undefined ? prev.blocked : lines(blocked, LIMITS.blocked),
    by: AUTHORS[by] ? by : 'yo', updated: at.toISOString()
  };
  return put(plan, { states: { ...((plan.journal || {}).states || {}), [area]: next } });
}

// ---- what a conversation gets ----
const hhmm = (iso) => { const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const who = (by) => (by === 'yo' ? 'Usuario' : AUTHORS[by]);
export const entryLine = (e) => `- ${hhmm(e.t)} · ${who(e.by)} · ${TYPES[e.type].toLowerCase()}${e.code ? ` · ${e.code}` : ''}: ${e.text.replace(/\n+/g, ' / ')} [${e.id}]`;
export function stateText(plan, area) {
  const s = stateOfArea(plan, area);
  if (!s.updated) return 'EN QUÉ ESTAMOS: todavía sin escribir.';
  const part = (title, list) => (list.length ? `${title}:\n${list.map((x) => `  - ${x}`).join('\n')}` : '');
  return [`EN QUÉ ESTAMOS (${hhmm(s.updated)}, ${who(s.by)})`, part('Hecho', s.done), part('Ahora', s.now), part('Bloqueado', s.blocked)].filter(Boolean).join('\n');
}

export const cursorOf = (plan, area) => ({ seen: Object.fromEntries(entriesOf(plan, area).map((e) => [e.id, e.updated])), state: stateOfArea(plan, area).updated || '' });

// cursor null: everything a new conversation needs. Otherwise only what changed since; '' when nothing did.
export function digest(plan, area, cursor) {
  const list = entriesOf(plan, area);
  if (!cursor) {
    const last = list.slice(0, FIRST).reverse();
    return [stateText(plan, area), last.length ? `ÚLTIMAS ENTRADAS (${last.length} de ${list.length}${list.length > last.length ? '; el resto con journal_read' : ''})\n${last.map(entryLine).join('\n')}` : 'Sin entradas todavía.'].join('\n\n');
  }
  const fresh = list.filter((e) => !(e.id in cursor.seen)).reverse();
  const edited = list.filter((e) => e.id in cursor.seen && cursor.seen[e.id] !== e.updated).reverse();
  const ids = new Set(list.map((e) => e.id));
  const gone = Object.keys(cursor.seen).filter((id) => !ids.has(id));
  return [
    (stateOfArea(plan, area).updated || '') !== cursor.state ? stateText(plan, area) : '',
    fresh.length ? `NUEVO\n${fresh.map(entryLine).join('\n')}` : '',
    edited.length ? `EDITADO\n${edited.map(entryLine).join('\n')}` : '',
    gone.length ? `BORRADO: ${gone.join(', ')}` : ''
  ].filter(Boolean).join('\n\n');
}

export const markRead = (plan, area, who2, now = new Date()) => put(plan, { reads: { ...((plan.journal || {}).reads || {}), [`${area}:${who2}`]: now.toISOString() } });
// For the page: when each conversation last read, and how much was written by others since.
export function readerStatus(plan, area, who2) {
  const at = ((plan.journal || {}).reads || {})[`${area}:${who2}`] || '';
  const s = stateOfArea(plan, area);
  const pending = entriesOf(plan, area).filter((e) => e.by !== who2 && e.updated > at).length + (s.updated && s.by !== who2 && s.updated > at ? 1 : 0);
  return { at, pending };
}

// A read-only copy as Markdown, for the project folder.
export function toMarkdown(plan, area, name) {
  const list = entriesOf(plan, area);
  return `# Journal ${name}\n\n> Copia generada por FLDSMDFR. No editar aquí: se sobrescribe. Se escribe en /medilyft/journal o con las herramientas journal_*.\n\n${stateText(plan, area)}\n\n## Entradas (más recientes primero)\n\n${list.map(entryLine).join('\n') || 'Ninguna.'}\n`;
}
