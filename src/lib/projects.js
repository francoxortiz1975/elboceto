// Projects: the development of an area as an ordered list. The position in the list IS the priority and the order of development.
// plan.projects = [{ id, area, name, summary, status, est, blocked, auto }]
//   status: the one the user sets ('blocked' and 'done' are always respected; the others are worked out from the stacks when there are any)
//   est: minutes of the Desarrollo piece (default 30); auto: its Desarrollo piece is armed to open IRIS by itself (at night)
// A stack (Plan -> Desarrollo -> Verificación, see devStacks.js) belongs to a project through `proj` on its Desarrollo block.
// The old ticket code (M0048.1...) stays on the stack as internal data.
import { devStacks, stackSettled } from './devStacks';
import { uid } from './areaPlan';

export const PROJECT_STATES = [['todo', 'Por hacer'], ['doing', 'En curso'], ['review', 'Esperando revisión'], ['done', 'Hecho'], ['blocked', 'Bloqueado']];
export const stateLabel = (s) => (PROJECT_STATES.find(([k]) => k === s) || [s, s])[1];
export const DEFAULT_EST = 30;

export const projectsOf = (plan, areaId) => (plan.projects || []).filter((p) => !areaId || p.area === areaId);
export const stacksOf = (plan, p) => devStacks(plan, p.area).filter((s) => s.main.proj === p.id);
export const piecesOf = (st) => [st.plan, st.main, st.check].filter(Boolean);

// What the project really is now. 'blocked' and 'done' are the user's word; otherwise it follows its stacks.
export function liveState(plan, p) {
  if (p.status === 'blocked' || p.status === 'done') return p.status;
  const stacks = stacksOf(plan, p);
  if (!stacks.length) return ['doing', 'review'].includes(p.status) ? p.status : 'todo';
  if (stacks.every((st) => stackSettled(st))) return 'done';           // validated and in main
  if (p.status === 'review') return 'review';                           // the user (or the conversation) put it on hold for validation: it holds the ones behind until it is validated
  if (stacks.every((st) => st.main.done)) return 'review';             // built, waiting for the user to validate / deploy
  if (stacks.some((st) => piecesOf(st).some((i) => i.done || (i.iris && i.iris.state === 'launched')))) return 'doing';
  return 'todo';
}

// The earlier project that still holds this block back, or null. The next project does not start until the one before is validated
// (done is not enough); a blocked project is skipped and does not hold anyone.
export function heldBy(plan, item) {
  const main = item && item.dev ? plan.items.find((i) => i.id === item.dev.s) : item;
  const proj = main && main.proj && (plan.projects || []).find((p) => p.id === main.proj);
  if (!proj) return null;
  const list = projectsOf(plan, proj.area);
  const at = list.findIndex((p) => p.id === proj.id);
  for (let k = 0; k < at; k += 1) { const s = liveState(plan, list[k]); if (s !== 'blocked' && s !== 'done') return list[k]; }
  return null;
}

export function addProject(plan, { area, name, summary = '', est = DEFAULT_EST, status = 'todo', blocked = '', auto = false }) {
  const text = String(name || '').trim();
  if (!text) return { plan, id: null };
  const id = `pj_${uid()}`;
  return { plan: { ...plan, projects: [...(plan.projects || []), { id, area, name: text, summary, status, est, ...(blocked ? { blocked } : {}), ...(auto ? { auto: true } : {}) }] }, id };
}
export const editProject = (plan, id, patch) => ({ ...plan, projects: (plan.projects || []).map((p) => (p.id === id ? { ...p, ...patch } : p)) });
export function setProjectStatus(plan, id, status, reason = '') {
  if (!PROJECT_STATES.some(([k]) => k === status)) return plan;
  return { ...plan, projects: (plan.projects || []).map((p) => { if (p.id !== id) return p; const { blocked, ...rest } = p; return { ...rest, status, ...(status === 'blocked' && reason ? { blocked: reason } : {}) }; }) };
}
// Moves a project to a place (1 = first) among those of its area. The others keep their relative order.
export function moveProject(plan, id, position) {
  const all = plan.projects || [];
  const p = all.find((x) => x.id === id);
  if (!p) return plan;
  const mine = all.filter((x) => x.area === p.area && x.id !== id);
  const to = Math.max(0, Math.min(mine.length, Math.round(position) - 1));
  mine.splice(to, 0, p);
  let k = 0;
  return { ...plan, projects: all.map((x) => (x.area === p.area ? mine[k++] : x)) };
}
export const attachStack = (plan, projectId, stackId) => ({ ...plan, items: plan.items.map((i) => (i.id === stackId ? { ...i, proj: projectId } : i)) });
