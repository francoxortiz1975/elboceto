// Ticket codes for dev stacks. Format: <area letter><4-digit order number>.<version>, e.g. M0012.1 = MediLyft, order 12, first version.
//  - The order number runs across the whole area (M0001, M0002…). It does not depend on the product.
//  - The version starts at 1 and goes up when the same order is corrected or modified (M0012.2, M0012.3…).
//  - The product (Psicología, Chat, Panel del médico…) is NOT in the code: it is a tag on the ticket (dev.mod) shown as a pill, and it can change.
// Tickets coded with the old scheme (MP006, MCB001.1…) are moved to the new one by migrateCodes; the old code is kept in dev.legacy and keeps working as a reference.
import { uid } from './areaPlan';
import { isDev, arrivedAt } from './devStacks';

// Areas that already have a code scheme (by area id). Other areas have no codes until they get one.
// `modules` are the tags (letters are only keys now; the code never contains them).
export const DEFAULT_CODES = {
  medilyft: {
    letter: 'M',
    modules: {
      P: 'Psicología', T: 'Teleconsulta', C: 'Chat WhatsApp', CB: 'Chat B2B', CC: 'Chat B2C', CE: 'Chat empresarial',
      D: 'Demos empresariales', A: 'Agenda y citas', E: 'Empresas / OIM', S: 'Seguridad y privacidad', M: 'Panel del médico', G: 'Gestión interna'
    }
  }
};
export const codeConfig = (plan, areaId) => (plan.devCodes && plan.devCodes[areaId]) || DEFAULT_CODES[areaId] || null;

const norm = (t = '') => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const codeOf = (it) => (it && it.dev && it.dev.code) || '';
const rootOf = (code) => String(code).split('.')[0];

const NEW = /^([A-Z])(\d{4})\.(\d+)$/;
const LEGACY = /^([A-Z]+)(\d{3})(?:\.(\d+))?$/;
export const parseCode = (c) => { const m = NEW.exec(String(c || '')); return m ? { letter: m[1], order: Number(m[2]), version: Number(m[3]) } : null; };
export const formatCode = (letter, order, version = 1) => `${letter}${String(order).padStart(4, '0')}.${version}`;
export const isLegacyCode = (c) => !NEW.test(String(c || '')) && LEGACY.test(String(c || ''));
// Every code a stack has ever had (so an old reference still finds it).
const codesOf = (i) => [codeOf(i), ...((i.dev && i.dev.codeHistory) || []), i.dev && i.dev.legacy].filter(Boolean);
export const tagLabel = (plan, areaId, tag) => { const cfg = codeConfig(plan, areaId); return (cfg && cfg.modules[tag]) || ''; };

// Finds a stack's Desarrollo block by id or by ticket code: M0012.1, m12.1, "M12" (the latest version of order 12), or an old code (MP006).
export function findByRef(plan, ref) {
  const r = String(ref || '').trim();
  if (!r) return null;
  const byId = plan.items.find((i) => i.id === r);
  if (byId) return byId;
  const builds = plan.items.filter((i) => isDev(i) && i.dev.r === 'build');
  const lc = r.toLowerCase();
  const exact = builds.find((i) => codesOf(i).some((c) => c.toLowerCase() === lc));
  if (exact) return exact;
  const m = /^([a-z])0*(\d+)(?:\.(\d+))?$/i.exec(r);
  if (!m) return null;
  const letter = m[1].toUpperCase(); const order = Number(m[2]); const ver = m[3] ? Number(m[3]) : null;
  const hits = builds.map((i) => ({ i, p: parseCode(codeOf(i)) })).filter(({ p }) => p && p.letter === letter && p.order === order && (ver === null || p.version === ver));
  return hits.length ? hits.sort((a, b) => b.p.version - a.p.version)[0].i : null;
}

// The next free order number of the area (across every code the stacks have had).
function nextOrder(plan, letter) {
  return plan.items.reduce((m, i) => codesOf(i).reduce((mm, c) => { const p = parseCode(c); return p && p.letter === letter ? Math.max(mm, p.order) : mm; }, m), 0) + 1;
}
export function nextFeatureCode(plan, areaId) {
  const cfg = codeConfig(plan, areaId);
  return cfg ? formatCode(cfg.letter, nextOrder(plan, cfg.letter), 1) : '';
}

// Gives an uncoded stack the next order number, version 1. The product tag is optional. A coded stack keeps its code.
export function assignCode(plan, stackId, tag = '') {
  const it = plan.items.find((i) => i.id === stackId);
  if (!it || !isDev(it) || it.dev.r !== 'build') return { plan, error: 'No es un stack.' };
  if (codeOf(it)) return { plan, error: `Ya tiene el código ${codeOf(it)} (los códigos no cambian).` };
  const cfg = codeConfig(plan, it.area);
  if (!cfg) return { plan, error: 'Esta área no tiene códigos de proyecto.' };
  if (tag && !cfg.modules[tag]) return { plan, error: 'Esa etiqueta de producto no existe en esta área.' };
  const code = nextFeatureCode(plan, it.area);
  return { plan: { ...plan, items: plan.items.map((i) => (i.id === stackId ? { ...i, dev: { ...i.dev, code, ...(tag ? { mod: tag } : {}) } } : i)) }, code, error: '' };
}

// The product tag of a ticket (a pill): it can change any time, the code never depends on it. '' clears it.
export function setTag(plan, stackId, tag) {
  const it = plan.items.find((i) => i.id === stackId);
  if (!it || !isDev(it) || it.dev.r !== 'build') return { plan, error: 'No es un stack.' };
  const cfg = codeConfig(plan, it.area);
  if (tag && (!cfg || !cfg.modules[tag])) return { plan, error: 'Esa etiqueta de producto no existe en esta área.' };
  const { mod: _m, ...dev } = it.dev;
  return { plan: { ...plan, items: plan.items.map((i) => (i.id === stackId ? { ...i, dev: tag ? { ...dev, mod: tag } : dev } : i)) }, error: '' };
}

// A modification (a new version) of a feature: a new stack with the next version of the same order (M0012.2, M0012.3…).
export function addModification(plan, parentRef, name, { day = 'later' } = {}) {
  const parent = findByRef(plan, parentRef);
  const text = String(name || '').trim();
  if (!parent || !codeOf(parent)) return { plan, error: 'La feature necesita tener código para tener modificaciones.' };
  if (!text) return { plan, error: 'La modificación necesita un nombre.' };
  const p = parseCode(codeOf(parent));
  let code; let root;
  if (p) {
    const maxV = plan.items.reduce((m, i) => codesOf(i).reduce((mm, c) => { const q = parseCode(c); return q && q.letter === p.letter && q.order === p.order ? Math.max(mm, q.version) : mm; }, m), 0);
    code = formatCode(p.letter, p.order, maxV + 1); root = rootOf(code);
  } else { // an old-style code that was not migrated: keep the old numbering (MC001.1)
    root = rootOf(codeOf(parent));
    const n = plan.items.reduce((m, i) => { const x = new RegExp(`^${root}\\.(\\d+)$`).exec(codeOf(i)); return x ? Math.max(m, Number(x[1])) : m; }, 0) + 1;
    code = `${root}.${n}`;
  }
  const id = uid();
  const item = { id, area: parent.area, text, done: false, day, at: 'any', src: 'desarrollo', dev: { s: id, r: 'build', mod: parent.dev.mod, code, parent: root, created: new Date().toISOString() } };
  return { plan: { ...plan, items: [...plan.items, item] }, id, code, error: '' };
}

// ---- moving the old codes (MP006, MCB001.1…) to the new scheme ----
// Features that share an old root (MP010, MP010.1) become one order with versions (M0014.1, M0014.2). Orders are numbered in the order the tickets arrived.
// The old code stays in dev.legacy (and keeps working in findByRef); the product letters of the old code become the tag.
export const legacyCount = (plan, areaId) => plan.items.filter((i) => i.area === areaId && isDev(i) && i.dev.r === 'build' && isLegacyCode(codeOf(i))).length;
export function migrateCodes(plan, areaId) {
  const cfg = codeConfig(plan, areaId);
  if (!cfg) return { plan, n: 0, map: [] };
  const old = plan.items.map((i, idx) => ({ i, idx })).filter(({ i }) => i.area === areaId && isDev(i) && i.dev.r === 'build' && isLegacyCode(codeOf(i)));
  if (!old.length) return { plan, n: 0, map: [] };
  const groups = new Map();
  old.forEach((x) => { const root = rootOf(codeOf(x.i)); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(x); });
  // numbered by when the order arrived (its creation time, else its first note, else its day), then by position
  const when = (i) => arrivedAt(plan, { id: i.id, main: i }) || (/^\d{4}-\d{2}-\d{2}$/.test(i.day || '') ? `${i.day}T00:00:00` : '9999');
  const ordered = [...groups.entries()].map(([root, list]) => ({ root, list, first: list.map((x) => when(x.i)).sort()[0], idx: Math.min(...list.map((x) => x.idx)) }))
    .sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : a.idx - b.idx));
  let order = nextOrder(plan, cfg.letter);
  const upd = new Map(); const map = [];
  ordered.forEach(({ root, list }) => {
    const sorted = list.slice().sort((a, b) => (Number((LEGACY.exec(codeOf(a.i)) || [])[3] ?? -1)) - (Number((LEGACY.exec(codeOf(b.i)) || [])[3] ?? -1)) || a.idx - b.idx);
    const letters = (/^([A-Z]+)\d{3}$/.exec(root) || [])[1] || '';
    const tag = letters.slice(cfg.letter.length);
    let prev = 0;
    sorted.forEach(({ i }) => {
      const suffix = (LEGACY.exec(codeOf(i)) || [])[3];
      const version = Math.max(prev + 1, suffix !== undefined ? Number(suffix) + 1 : 1, i.dev.rev || 1);
      prev = version;
      const code = formatCode(cfg.letter, order, version);
      upd.set(i.id, { ...i, dev: { ...i.dev, code, legacy: codeOf(i), ...(!i.dev.mod && cfg.modules[tag] ? { mod: tag } : {}), ...(i.dev.parent ? { parent: rootOf(code) } : {}) } });
      map.push([codeOf(i), code]);
    });
    order += 1;
  });
  return { plan: { ...plan, items: plan.items.map((i) => upd.get(i.id) || i) }, n: upd.size, map };
}

// First guess of the product from the title (the user confirms before tags are set).
const RULES = [
  ['D', /demo/], ['P', /psicolog|fundacion amor/], ['M', /medico|despertar|kpi|satisfaccion/], ['T', /video|teleconsulta|everhealth/],
  ['A', /agendamiento|agendar|cita\b|citas\b|antelacion/], ['S', /privacidad|consentimiento|seguridad|eliminar|\bpdf|documento-url/],
  ['E', /\boim\b|empresa|prestasalud|reporting|portal/], ['G', /factura|reunion|backlog|prueba iris|grokbot/],
  ['C', /bot\b|chat|whatsapp|plantilla|flujo|triaje|mensaje|router|datos|respuestas|contactos|telegram/]
];
export function suggestModule(text, areaId, plan) {
  const cfg = plan ? codeConfig(plan, areaId) : DEFAULT_CODES[areaId];
  if (!cfg) return '';
  const t = norm(text);
  const hit = RULES.find(([, re]) => re.test(t));
  return hit && cfg.modules[hit[0]] ? hit[0] : '';
}

// Codes for every uncoded stack of the area, in day order (then creation order); the tag is the guessed one when there is one.
export function bulkAssign(plan, areaId) {
  const todo = plan.items.map((i, idx) => ({ i, idx })).filter(({ i }) => i.area === areaId && isDev(i) && i.dev.r === 'build' && !codeOf(i))
    .sort((a, b) => (/^\d{4}/.test(a.i.day) ? a.i.day : '9999').localeCompare(/^\d{4}/.test(b.i.day) ? b.i.day : '9999') || a.idx - b.idx);
  let next = plan; let n = 0;
  todo.forEach(({ i }) => { const out = assignCode(next, i.id, suggestModule(i.text, areaId, plan)); if (!out.error) { next = out.plan; n += 1; } });
  return { plan: next, n, left: todo.length - n };
}
