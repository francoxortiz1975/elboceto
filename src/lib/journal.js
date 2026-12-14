// The shared log of a project: what was discussed, decided and changed, written by the person, by their work conversation
// and by the IRIS one. Plus "En qué estamos": a short note that is rewritten, not piled up. Pure functions.
// plan.journal = { entries: [{ id, area, t, by, type, text, code?, updated }], states: { [area]: { done, now, blocked, by, updated } },
//                  rules: { [area]: { text, by, updated } }, reads: { 'area:who': iso } }
// The rules are one short document (SUPERCLAUDE.md): every conversation gets it whole at the start and again when it changes.
import { uid } from './areaPlan';

export const AUTHORS = { yo: 'Tú', conversacion: 'Conversación', iris: 'IRIS' };
export const TYPES = { decision: 'Decisión', cambio: 'Cambio de rumbo', discusion: 'Discusión', avance: 'Avance' };
export const LIMITS = { done: 6, now: 4, blocked: 3, line: 160, text: 700, rules: 4000 };
const FIRST = 15; // entries a conversation gets the first time
const MAX = 400;
const BUDGET = 9500; // Claude Code truncates hook output around 10,000 characters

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

export const rulesOf = (plan, area) => ((plan.journal && plan.journal.rules) || {})[area] || { text: '' };
export function setRules(plan, area, text, by = 'yo', at = new Date()) {
  const body = String(text || '').replace(/\r/g, '').trim().slice(0, LIMITS.rules);
  if (!area || body === rulesOf(plan, area).text) return plan;
  return put(plan, { rules: { ...((plan.journal || {}).rules || {}), [area]: { text: body, by: AUTHORS[by] ? by : 'yo', updated: at.toISOString() } } });
}
// One more rule at the end; returns the same plan when it is already there or does not fit (a rule is never cut in half).
export function addRule(plan, area, rule, by = 'yo', at = new Date()) {
  const line = String(rule || '').replace(/\s+/g, ' ').replace(/^\s*[-•*]\s*/, '').trim();
  const prev = rulesOf(plan, area).text;
  const next = `${prev}${prev ? '\n' : ''}- ${line}`;
  if (!line || prev.includes(line) || next.length > LIMITS.rules) return plan;
  return setRules(plan, area, next, by, at);
}
const rulesText = (plan, area) => (rulesOf(plan, area).text ? `SUPERCLAUDE.md (reglas del proyecto; si chocan con CLAUDE.md, pregunta)\n${rulesOf(plan, area).text}` : '');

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

export const cursorOf = (plan, area) => ({ seen: Object.fromEntries(entriesOf(plan, area).map((e) => [e.id, e.updated])), state: stateOfArea(plan, area).updated || '', rules: rulesOf(plan, area).updated || '' });

// cursor null: everything a new conversation needs. Otherwise only what changed since; '' when nothing did.
export function digest(plan, area, cursor) {
  const list = entriesOf(plan, area);
  if (!cursor) {
    const head = [rulesText(plan, area), stateText(plan, area)].filter(Boolean);
    let room = BUDGET - head.join('\n\n').length;
    const last = [];
    for (const e of list.slice(0, FIRST)) { room -= entryLine(e).length + 1; if (room < 0) break; last.unshift(e); }
    return [...head, last.length ? `ÚLTIMAS ENTRADAS (${last.length} de ${list.length}${list.length > last.length ? '; el resto con journal_read' : ''})\n${last.map(entryLine).join('\n')}` : 'Sin entradas todavía.'].join('\n\n');
  }
  const fresh = list.filter((e) => !(e.id in cursor.seen)).reverse();
  const edited = list.filter((e) => e.id in cursor.seen && cursor.seen[e.id] !== e.updated).reverse();
  const ids = new Set(list.map((e) => e.id));
  const gone = Object.keys(cursor.seen).filter((id) => !ids.has(id));
  return [
    (rulesOf(plan, area).updated || '') !== (cursor.rules || '') ? rulesText(plan, area) || 'SUPERCLAUDE.md ha quedado vacío.' : '',
    (stateOfArea(plan, area).updated || '') !== cursor.state ? stateText(plan, area) : '',
    fresh.length ? `NUEVO\n${fresh.map(entryLine).join('\n')}` : '',
    edited.length ? `EDITADO\n${edited.map(entryLine).join('\n')}` : '',
    gone.length ? `BORRADO: ${gone.join(', ')}` : ''
  ].filter(Boolean).join('\n\n');
}

// A conversation must not get its own writes back as news. The journal tools end their answer with a small mark, and the
// hook looks for those marks in that conversation's transcript. The note and the rules only count as seen when the
// conversation had already seen the version it wrote over: otherwise someone else's change would be hidden.
export const ack = {
  entry: (e) => `jr|e|${e.id}|${e.updated}`,
  state: (before, after, area) => `jr|s|${stateOfArea(before, area).updated || ''}|${stateOfArea(after, area).updated}`,
  rules: (before, after, area) => `jr|r|${rulesOf(before, area).updated || ''}|${rulesOf(after, area).updated}`
};
export function applyAcks(cursor, log, plan, area) {
  const next = { ...cursor, seen: { ...cursor.seen } };
  const exists = new Set(entriesOf(plan, area).map((e) => e.id));
  for (const [, kind, a, b] of String(log).matchAll(/jr\|([esr])\|([\w.:-]*)\|([\w.:-]+)/g)) {
    if (kind === 'e') { if (exists.has(a) && !(a in next.seen)) next.seen[a] = b; }
    else { const key = kind === 's' ? 'state' : 'rules'; if ((next[key] || '') === a) next[key] = b; }
  }
  return next;
}

export const markRead = (plan, area, who2, now = new Date()) => put(plan, { reads: { ...((plan.journal || {}).reads || {}), [`${area}:${who2}`]: now.toISOString() } });
// For the page: when each conversation last read, and how much was written by others since.
export function readerStatus(plan, area, who2) {
  const at = ((plan.journal || {}).reads || {})[`${area}:${who2}`] || '';
  const s = stateOfArea(plan, area);
  const pending = entriesOf(plan, area).filter((e) => e.by !== who2 && e.updated > at).length + (s.updated && s.by !== who2 && s.updated > at ? 1 : 0) + (rulesOf(plan, area).updated > at && rulesOf(plan, area).by !== who2 ? 1 : 0);
  return { at, pending };
}

// A read-only copy as Markdown, for the project folder.
export function toMarkdown(plan, area, name) {
  const list = entriesOf(plan, area);
  return `# Journal ${name}\n\n> Copia generada por FLDSMDFR. No editar aquí: se sobrescribe. Se escribe en /medilyft/journal o con las herramientas journal_*.\n\n${rulesText(plan, area)}\n\n${stateText(plan, area)}\n\n## Entradas (más recientes primero)\n\n${list.map(entryLine).join('\n') || 'Ninguna.'}\n`;
}
