// Future projects: dev ideas of your own, each one a page of free text. They are not tasks: nothing here is scheduled.
// plan.futureProjects = [{ id, title, body, order, updated }]
import { uid } from './areaPlan';

export const projectsOf = (plan) => [...(plan.futureProjects || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
const put = (plan, list) => ({ ...plan, futureProjects: list });

export function addProject(plan, { title = '', body = '' } = {}, id = uid(), now = new Date()) {
  const order = projectsOf(plan).reduce((m, p) => Math.max(m, p.order || 0), 0) + 1;
  return put(plan, [...(plan.futureProjects || []), { id, title, body, order, updated: now.toISOString() }]);
}

export const editProject = (plan, id, patch, now = new Date()) => put(plan, (plan.futureProjects || []).map((p) => (p.id === id ? { ...p, ...patch, updated: now.toISOString() } : p)));
export const removeProject = (plan, id) => put(plan, (plan.futureProjects || []).filter((p) => p.id !== id));

// One place up (-1) or down (1) in the stack: the two neighbours swap their position.
export function moveProject(plan, id, dir) {
  const list = projectsOf(plan);
  const i = list.findIndex((p) => p.id === id);
  const other = list[i + dir];
  if (i < 0 || !other) return plan;
  const order = { [id]: i + dir + 1, [other.id]: i + 1 };
  const pos = new Map(list.map((p, n) => [p.id, order[p.id] || n + 1]));
  return put(plan, plan.futureProjects.map((p) => ({ ...p, order: pos.get(p.id) })));
}
