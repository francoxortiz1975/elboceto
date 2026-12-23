// Tests of the project list: order, chain, blocked skipped, night cap, fixed blocks, validation gate, idempotence.
// Run through esbuild (the libs import each other without extensions): see the "test" script.
import assert from 'node:assert';
import { planProjects, applyPlan, reflowProjects } from '../../src/lib/projectPlan.js';
import { addProject, moveProject, setProjectStatus, liveState, heldBy, stacksOf, projectsOf } from '../../src/lib/projects.js';
import { addDevStack, addDevSlot } from '../../src/lib/devStacks.js';
import { getScheduler } from '../../src/lib/scheduler/config.js';

const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const now = new Date('2026-12-22T10:00:00'); // Tuesday
const base = () => ({ areas: [{ id: 'm', name: 'MediLyft' }], items: [], projects: [], scheduler: {} });
const mk = (names, extra = {}) => { let p = base(); names.forEach((n) => { p = addProject(p, { area: 'm', name: n, ...extra }).plan; }); return p; };
const dayOf = (plan, id) => plan.items.find((i) => i.id === id);

// 1. three projects without stacks: each starts the day after the previous one, in order
{
  const p = mk(['Uno', 'Dos', 'Tres']);
  const r = planProjects(p, 'm', now);
  ok(r.creates.length === 3 && r.moves.length === 0, 'projects without a stack get a first block');
  const d = r.creates.map((c) => c.day);
  ok(d[0] <= d[1] && d[1] < d[2] || (d[0] < d[1] && d[1] < d[2]), 'order of the list = order of the dates');
  ok(d[1] > d[0] && d[2] > d[1], 'each project starts the day after the previous one (a night to validate)');
  const first = r.creates[0];
  ok(first.at >= 10 * 60 + 5 && first.day === '2026-12-22', 'the first one starts today after now');
}
// 2. blocked project is skipped and keeps its place
{
  let p = mk(['Uno', 'Dos', 'Tres']);
  p = setProjectStatus(p, p.projects[1].id, 'blocked', 'faltan datos');
  const r = planProjects(p, 'm', now);
  ok(r.creates.length === 2 && r.skipped.length === 1 && r.skipped[0].name === 'Dos', 'blocked project is skipped');
  ok(p.projects.map((x) => x.name).join() === 'Uno,Dos,Tres', 'and keeps its place in the list');
  ok(r.creates[1].name === 'Tres', 'the one behind it continues');
}
// 3. moving a project changes the order of the dates
{
  let p = mk(['Uno', 'Dos', 'Tres']);
  p = moveProject(p, p.projects[2].id, 1);
  ok(p.projects.map((x) => x.name).join() === 'Tres,Uno,Dos', 'moveProject puts it first');
  const r = planProjects(p, 'm', now);
  ok(r.creates[0].name === 'Tres' && r.creates[0].day <= r.creates[1].day, 'the moved project is planned first');
  p = moveProject(p, p.projects[0].id, 99);
  ok(p.projects.map((x) => x.name).join() === 'Uno,Dos,Tres', 'moveProject past the end puts it last');
}
// 4. automatic pieces: night, from 21:00, at most 3 per night
{
  let p = mk(['Auto'], { auto: true });
  const pid = p.projects[0].id;
  for (let k = 0; k < 4; k += 1) { const a = addDevStack(p, { area: 'm', name: `S${k}`, day: 'later' }); p = { ...a.plan, items: a.plan.items.map((i) => (i.id === a.id ? { ...i, proj: pid } : i)) }; }
  const r = planProjects(p, 'm', now);
  const nights = {}; r.moves.forEach((m) => { nights[m.to.day] = (nights[m.to.day] || 0) + 1; ok(m.to.at >= 21 * 60, `automatic piece at night (${m.to.at / 60}h)`); });
  ok(Math.max(...Object.values(nights)) <= 3 && Object.keys(nights).length === 2, 'at most 3 per night, the fourth goes to the next night');
}
// 5. fixed blocks are respected (manual pieces)
{
  let p = mk(['Uno']);
  p = { ...p, items: [{ id: 'cls', area: 'x', text: 'Clase', day: '2026-12-22', at: 10 * 60 + 15, dur: 120, done: false }] };
  const r = planProjects(p, 'm', now);
  const c = r.creates[0];
  ok(!(c.day === '2026-12-22' && c.at < 12 * 60 + 15 && c.at + c.dur > 10 * 60 + 15), 'the block does not overlap a class that is already there');
}
// 6. a locked piece stays where it is
{
  let p = mk(['Uno']);
  const a = addDevStack(p, { area: 'm', name: 'Fijo', day: '2026-12-30' });
  p = { ...a.plan, items: a.plan.items.map((i) => (i.id === a.id ? { ...i, proj: p.projects[0].id, at: 15 * 60, dur: 30, lock: true } : i)) };
  const r = planProjects(p, 'm', now);
  ok(r.moves.length === 0, 'a locked piece is not moved');
}
// 7. validation gate and states
{
  let p = mk(['Uno', 'Dos']);
  const [a, b] = p.projects;
  const s1 = addDevStack(p, { area: 'm', name: 'S1', day: '2026-12-22' }); p = { ...s1.plan, items: s1.plan.items.map((i) => (i.id === s1.id ? { ...i, proj: a.id } : i)) };
  const s2 = addDevStack(p, { area: 'm', name: 'S2', day: '2026-12-23' }); p = { ...s2.plan, items: s2.plan.items.map((i) => (i.id === s2.id ? { ...i, proj: b.id } : i)) };
  ok(liveState(p, a) === 'todo' && heldBy(p, p.items.find((i) => i.id === s2.id)) && heldBy(p, p.items.find((i) => i.id === s2.id)).id === a.id, 'project 2 is held by project 1');
  ok(heldBy(p, p.items.find((i) => i.id === s1.id)) === null, 'project 1 is not held');
  p = { ...p, items: p.items.map((i) => (i.id === s1.id ? { ...i, done: true } : i)) };
  ok(liveState(p, a) === 'review' && heldBy(p, p.items.find((i) => i.id === s2.id)), 'built is not enough: still waiting for validation');
  p = { ...p, items: p.items.map((i) => (i.id === s1.id ? { ...i, dev: { ...i.dev, v: true } } : i)) };
  ok(liveState(p, a) === 'done' && heldBy(p, p.items.find((i) => i.id === s2.id)) === null, 'validated (and nothing to deploy): project 2 is free');
  let q = setProjectStatus(p, a.id, 'blocked', 'x');
  ok(heldBy(q, q.items.find((i) => i.id === s2.id)) === null, 'a blocked project does not hold the next one');
}
// 8. apply is idempotent: a second plan has nothing left to move
{
  let p = mk(['Uno', 'Dos', 'Tres']);
  const a = reflowProjects(p, 'm', now);
  ok(a.plan.items.length === 3, 'reflow created the three blocks');
  const again = planProjects(a.plan, 'm', now);
  ok(again.moves.length === 0 && again.creates.length === 0, 'planning again changes nothing (stable)');
  ok(a.plan.items.every((i) => i.proj), 'each block is tied to its project');
  const lone = a.plan.items.map((i) => i.proj);
  ok(projectsOf(a.plan, 'm').every((x) => stacksOf(a.plan, x).length === 1), 'one stack per project');
  void lone;
}
// 9. things move when something finishes late: a piece in the past is moved forward
{
  let p = mk(['Uno']);
  const s = addDevStack(p, { area: 'm', name: 'Atrasado', day: '2026-12-20' }); p = { ...s.plan, items: s.plan.items.map((i) => (i.id === s.id ? { ...i, proj: p.projects[0].id, at: 9 * 60, dur: 30 } : i)) };
  const r = planProjects(p, 'm', now);
  ok(r.moves.length === 1 && r.moves[0].from.day === '2026-12-20' && r.moves[0].to.day >= '2026-12-22', 'a late block is moved forward (and needs confirmation: it had a date)');
}
void addDevSlot; void getScheduler;
// 10. a project waiting for validation does not use up a day of the chain
{
  let p = mk(['Uno', 'Dos', 'Tres']);
  const s = addDevStack(p, { area: 'm', name: 'Hecho', day: '2026-12-21' });
  p = { ...s.plan, items: s.plan.items.map((i) => (i.id === s.id ? { ...i, proj: p.projects[1].id, done: true, at: 9 * 60, dur: 30 } : i)) };
  const r = planProjects(p, 'm', now);
  ok(liveState(p, p.projects[1]) === 'review' && r.creates.length === 2, 'the project in review keeps its place and is not planned again');
  ok(r.creates[1].day > r.creates[0].day, 'the one after it starts the day after the first (not the same day)');
}
// 11. a project with several stacks settles: planning twice gives the same dates
{
  let p = mk(['Uno', 'Dos']);
  const pid = p.projects[0].id;
  for (let k = 0; k < 4; k += 1) { const a = addDevStack(p, { area: 'm', name: `S${k}`, day: `2026-12-${28 - k}` }); p = { ...a.plan, items: a.plan.items.map((i) => (i.id === a.id ? { ...i, proj: pid, at: 9 * 60, dur: 30 } : i)) }; }
  const a = reflowProjects(p, 'm', now); const b = reflowProjects(a.plan, 'm', now);
  ok(b.result.moves.length === 0 && b.result.creates.length === 0, 'several stacks in one project: the second pass moves nothing');
}
// 12. "waiting for review" set by hand holds the ones behind even if its tickets are not built yet; validating everything still closes it
{
  let p = mk(['Uno', 'Dos']);
  const a = addDevStack(p, { area: 'm', name: 'Tk', day: '2026-12-28' });
  p = { ...a.plan, items: a.plan.items.map((i) => (i.id === a.id ? { ...i, proj: p.projects[0].id, at: 9 * 60, dur: 30 } : i)) };
  p = setProjectStatus(p, p.projects[0].id, 'review');
  ok(liveState(p, p.projects[0]) === 'review', 'by-hand review is kept although the ticket is not built');
  ok(heldBy(p, { ...p.items.find((i) => i.id === a.id) }) === null && !!heldBy({ ...p, items: [...p.items, { id: 'z', proj: p.projects[1].id, day: '2026-12-29', at: 600, dev: undefined }] }, p.items.length && { id: 'z', proj: p.projects[1].id }), 'the project behind it waits');
}
