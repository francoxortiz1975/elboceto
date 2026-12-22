// The agenda of the projects. Pure: planProjects says what would move; applyPlan does it.
// Rules: the order of the list is the order of development (a project starts the day after the one before ends, which leaves a night for the
// user to validate it); a blocked or done project is skipped but keeps its place; a piece the user locked, or that IRIS is running, stays where it is;
// automatic pieces (IRIS) go at night from 21:00, up to 3 per night; manual pieces go in the user's working window, around fixed events and blocks.
import { getScheduler, areaWindow } from './scheduler/config';
import { activeOn, dowOf, toMin, fmtMin } from './scheduler/engine';
import { addDays, isoOf } from './areaPlan';
import { addDevStack, setDevLaunch, isDev } from './devStacks';
import { projectsOf, stacksOf, liveState, piecesOf, DEFAULT_EST } from './projects';

const STEP = 15;
const NIGHT_FROM = 21 * 60;
const ceil = (m) => Math.ceil(m / STEP) * STEP;
const isoRe = /^\d{4}-\d{2}-\d{2}$/;
const hasDate = (i) => isoRe.test(i.day || '') && typeof i.at === 'number';
const isLaunched = (i) => !!(i.iris && i.iris.state === 'launched');
const armed = (i) => !!(i.iris && i.iris.launch === true);

export function planProjects(plan, areaId, now = new Date(), { reviewLag = 1, maxNight = 3 } = {}) {
  const cfg = getScheduler(plan); const P = cfg.profile;
  const today = isoOf(now); const nowMin = now.getHours() * 60 + now.getMinutes();
  const projs = projectsOf(plan, areaId);
  const state = new Map(projs.map((p) => [p.id, liveState(plan, p)]));
  const skipped = projs.filter((p) => state.get(p.id) === 'blocked').map((p) => ({ id: p.id, name: p.name, why: p.blocked || 'Bloqueado' }));
  const active = projs.filter((p) => !['done', 'blocked'].includes(state.get(p.id)));

  // what we are going to place, in order
  const queue = []; // { p, item?, role, virtual? }
  const set = new Set();
  active.forEach((p) => {
    // stable order inside a project (creation order), never by today's dates: otherwise every pass would shuffle its stacks
    const at = (st) => plan.items.findIndex((i) => i.id === st.id);
    const stacks = stacksOf(plan, p).slice().sort((x, y) => at(x) - at(y));
    if (!stacks.length) { if (state.get(p.id) !== 'review') queue.push({ p, role: 'build', virtual: true }); return; }
    stacks.forEach((st) => piecesOf(st).forEach((it) => {
      set.add(it.id);
      if (it.done) return;
      queue.push({ p, item: it, role: it.dev.r });
    }));
  });

  // busy: every dated block that is not ours to move
  const busy = {}; const add = (day, from, to) => { (busy[day] = busy[day] || []).push([from, to]); };
  plan.items.forEach((i) => { if (!i.done && !set.has(i.id) && hasDate(i) && i.day >= today) add(i.day, i.at, i.at + (i.dur || 60)); });
  const nights = {}; // auto blocks already on a night (the area's, not ours)
  plan.items.forEach((i) => { if (i.area === areaId && !i.done && !set.has(i.id) && armed(i) && hasDate(i) && i.at >= NIGHT_FROM && (!i.iris.state || i.iris.state === 'pending')) nights[i.day] = (nights[i.day] || 0) + 1; });
  queue.forEach((q) => { const i = q.item; if (i && hasDate(i) && (i.lock || isLaunched(i))) add(i.day, i.at, i.at + (i.dur || 60)); }); // fixed ones also block

  const fixedOn = (iso) => (cfg.fixed || []).filter((f) => activeOn(f, iso)).map((f) => [toMin(f.from), toMin(f.to)]);
  const meals = (P.meals || []).filter((m) => m.on).map((m) => [toMin(m.start), toMin(m.start) + m.dur]);
  const clash = (iso, a, b, extra = []) => [...(busy[iso] || []), ...extra].some(([x, y]) => a < y && b > x);
  const win = (() => { const w = areaWindow(cfg, areaId, 'task'); const a = toMin(P.window.from); const b = toMin(P.window.to); return w ? [Math.max(a, w[0]), Math.min(b, w[1])] : [a, b]; })();

  const manualSlot = (cur, dur) => {
    for (let n = 0; n < 400; n += 1) {
      const iso = addDays(cur.day, n);
      if (!P.open[dowOf(iso)]) continue;
      let from = n === 0 ? Math.max(win[0], ceil(cur.at)) : win[0];
      if (iso === today) from = Math.max(from, ceil(nowMin + 5));
      const extra = [...fixedOn(iso), ...meals];
      for (let t = from; t + dur <= win[1]; t += STEP) if (!clash(iso, t, t + dur, extra)) return { day: iso, at: t };
    }
    return null;
  };
  const nightSlot = (cur, dur) => {
    for (let n = 0; n < 400; n += 1) {
      const iso = addDays(cur.day, n);
      if ((nights[iso] || 0) >= maxNight) continue;
      let from = n === 0 ? Math.max(NIGHT_FROM, ceil(cur.at)) : NIGHT_FROM;
      if (iso === today) from = Math.max(from, ceil(nowMin + 5));
      for (let t = from; t + dur <= 24 * 60; t += STEP) if (!clash(iso, t, t + dur)) return { day: iso, at: t };
    }
    return null;
  };

  const moves = []; const creates = []; const warnings = [];
  const later = (x, y) => (x.day > y.day || (x.day === y.day && x.at > y.at) ? x : y);
  const byProject = new Map();
  queue.forEach((q) => { if (!byProject.has(q.p.id)) byProject.set(q.p.id, []); byProject.get(q.p.id).push(q); });
  let cur = { day: today, at: nowMin };
  let started = false; let lastEndDay = today; let projectStart = cur;
  active.forEach((p) => {
    const list = byProject.get(p.id) || [];
    if (list.length) {
      // the next project starts the day after the one before ends: a night to validate it
      if (started) cur = later(cur, { day: addDays(lastEndDay, reviewLag), at: 0 });
      started = true; projectStart = cur; lastEndDay = cur.day;
    }
    list.forEach((q) => {
      const it = q.item;
      const dur = q.role === 'build' ? (p.est || DEFAULT_EST) : ((it && it.dur) || 30);
      const auto = q.role === 'build' && ((it && armed(it)) || p.auto === true);
      if (it && hasDate(it) && (it.lock || isLaunched(it))) { // stays where it is
        const end = it.at + (it.dur || 60);
        if (it.day < projectStart.day || (it.day === projectStart.day && it.at < projectStart.at)) warnings.push(`${it.text}: está fijado antes de lo que le toca por el orden de la lista.`);
        cur = later(cur, { day: it.day, at: end }); lastEndDay = cur.day;
        return;
      }
      const slot = auto ? nightSlot(cur, dur) : manualSlot(cur, dur);
      if (!slot) { warnings.push(`${p.name}: no encontré hueco.`); return; }
      add(slot.day, slot.at, slot.at + dur);
      if (auto) nights[slot.day] = (nights[slot.day] || 0) + 1;
      cur = { day: slot.day, at: slot.at + dur }; lastEndDay = slot.day;
      if (q.virtual) { creates.push({ project: p.id, name: p.name, summary: p.summary || '', day: slot.day, at: slot.at, dur, auto }); return; }
      if (it.day !== slot.day || it.at !== slot.at || (it.dur || 60) !== dur || (it.iris && it.iris.state === 'missed')) {
        moves.push({ id: it.id, text: it.text, project: p.id, projectName: p.name, role: q.role, auto, from: hasDate(it) ? { day: it.day, at: it.at, dur: it.dur } : null, to: { day: slot.day, at: slot.at, dur } });
      }
    });
    // built but not validated yet: whatever follows waits at least until tomorrow
    if (state.get(p.id) === 'review') cur = later(cur, { day: addDays(today, reviewLag), at: 0 }); // (a project with nothing left to place does not take a day)
  });
  return { moves, creates, skipped, warnings };
}

// moves of blocks that already had a date (these are the ones the user has to confirm when he moves a project by hand)
export const needsConfirm = (r) => r.moves.some((m) => m.from);

export function describePlan(r) {
  const when = (x) => (x ? `${x.day} ${fmtMin(x.at)}` : 'sin fecha');
  return [
    ...r.moves.map((m) => `${m.projectName} · ${m.text}: ${when(m.from)} → ${when(m.to)}${m.auto ? ' (automática, de noche)' : ''}`),
    ...r.creates.map((c) => `${c.name}: nuevo bloque ${c.day} ${fmtMin(c.at)}${c.auto ? ' (automático)' : ''}`)
  ];
}

// Writes the plan: moves the blocks, creates the first block of projects that had none, arms the automatic ones and groups each night in one batch.
export function applyPlan(plan, areaId, r) {
  let next = plan;
  const touched = new Set();
  r.creates.forEach((c) => {
    const made = addDevStack(next, { area: areaId, name: c.name, day: c.day, note: c.summary });
    if (!made.id) return;
    next = { ...made.plan, items: made.plan.items.map((i) => (i.id === made.id ? { ...i, at: c.at, dur: c.dur, proj: c.project } : i)) };
    if (c.auto) touched.add(made.id);
  });
  r.moves.forEach((m) => {
    next = { ...next, items: next.items.map((i) => {
      if (i.id !== m.id) return i;
      const out = { ...i, day: m.to.day, at: m.to.at, dur: m.to.dur };
      if (out.iris && out.iris.state === 'missed') out.iris = { ...out.iris, state: 'pending' };
      return out;
    }) };
    if (m.auto) touched.add(m.id);
  });
  // arm the automatic ones that were not armed yet (this also leaves the order in the area's inbox)
  [...touched].forEach((id) => { const it = next.items.find((i) => i.id === id); if (it && !armed(it) && isDev(it)) next = setDevLaunch(next, id, true); });
  // each night is one batch (one opening of the conversation)
  const byNight = {};
  next.items.forEach((i) => { if (i.area === areaId && armed(i) && (!i.iris.state || i.iris.state === 'pending') && hasDate(i) && i.at >= NIGHT_FROM && !i.done && touched.has(i.id)) (byNight[i.day] = byNight[i.day] || []).push(i.id); });
  Object.entries(byNight).forEach(([day, ids]) => {
    const batch = ids.length > 1 ? `pj_${areaId.slice(0, 6)}_${day}` : null;
    next = { ...next, items: next.items.map((i) => { if (!ids.includes(i.id)) return i; const { batch: _b, ...iris } = i.iris; return { ...i, iris: batch ? { ...iris, batch } : iris }; }) };
  });
  return next;
}

// Plan and apply in one go (what the launcher does by itself when something is late or finishes early). Returns the same plan when nothing moves.
export function reflowProjects(plan, areaId, now = new Date()) {
  const r = planProjects(plan, areaId, now);
  if (!r.moves.length && !r.creates.length) return { plan, result: r };
  return { plan: applyPlan(plan, areaId, r), result: r };
}
