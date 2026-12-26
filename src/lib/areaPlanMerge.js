// Three-way merge of the area plan, so the app and the MCP / server job can both write the same cloud row without
// one overwriting the other (the cloud copy gets IRIS notes, "done" ticks and nightly moves while the app is open).
//
//   base   what this device last agreed with the cloud (the plan after its last pull or successful push)
//   local  what this device has now
//   cloud  what the cloud has now
//
// Rule of thumb: a side that did not change something leaves it to the other side; if both changed the same thing, the device
// in the user's hands (local) wins. Notes are never lost: they are united by id, and "read" is sticky.

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MAX_NOTES = 300;
const MAX_HISTORY = 500;

// Lists of objects with an id (items, areas, ...).
function mergeById(base, local, cloud) {
  const b = new Map((base || []).map((x) => [x.id, x]));
  const l = new Map((local || []).map((x) => [x.id, x]));
  const c = new Map((cloud || []).map((x) => [x.id, x]));
  const keep = (id) => {
    const bi = b.get(id); const li = l.get(id); const ci = c.get(id);
    if (li && ci) return same(li, bi) ? ci : same(ci, bi) ? li : li;      // untouched on one side: take the other; both: local
    if (li && !ci) return bi && same(li, bi) ? null : li;                  // cloud deleted it: drop it, unless it was edited here
    if (!li && ci) return bi && same(ci, bi) ? null : ci;                  // deleted here: drop it, unless it was edited in the cloud
    return null;
  };
  const out = [];
  const seen = new Set();
  [...(cloud || []), ...(local || [])].forEach((x) => {
    if (seen.has(x.id)) return;
    seen.add(x.id);
    const k = keep(x.id);
    if (k) out.push(k);
  });
  return out;
}

// plan.projects: the content of each project merges like any list by id; the ORDER (the priority) comes from the side that changed it
// (both: local), so reordering on the phone is not undone by a copy that still has the old order.
function mergeProjects(base, local, cloud) {
  const merged = mergeById(base, local, cloud);
  const ids = (x) => (x || []).map((p) => p.id);
  const sameOrder = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const keepIds = new Set(merged.map((p) => p.id));
  const only = (list) => ids(list).filter((id) => keepIds.has(id));
  const b = only(base); const l = only(local); const c = only(cloud);
  const order = !sameOrder(l.filter((id) => b.includes(id)), b.filter((id) => l.includes(id))) ? l : c.length ? c : l;
  const rank = new Map(order.map((id, i) => [id, i]));
  return merged.map((p, i) => ({ p, i })).sort((x, y) => (rank.has(x.p.id) ? rank.get(x.p.id) : 1e6 + x.i) - (rank.has(y.p.id) ? rank.get(y.p.id) : 1e6 + y.i)).map((x) => x.p);
}

function mergeNotes(local, cloud) {
  const byId = new Map();
  [...(cloud || []), ...(local || [])].forEach((n) => {
    const prev = byId.get(n.id);
    byId.set(n.id, prev ? { ...prev, ...n, read: !!(prev.read || n.read) } : n);
  });
  const all = [...byId.values()].sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0));
  if (all.length <= MAX_NOTES) return all;
  let extra = all.length - MAX_NOTES;
  const drop = new Set();
  all.forEach((n) => { if (extra > 0 && n.read) { drop.add(n.id); extra -= 1; } });
  all.forEach((n) => { if (extra > 0 && !drop.has(n.id)) { drop.add(n.id); extra -= 1; } });
  return all.filter((n) => !drop.has(n.id));
}

function mergeHistory(local, cloud) {
  const key = (h) => `${h.t}|${h.kind}|${h.id || ''}`;
  const seen = new Set();
  const out = [];
  [...(cloud || []), ...(local || [])].forEach((h) => { const k = key(h); if (!seen.has(k)) { seen.add(k); out.push(h); } });
  return out.sort((x, y) => (x.t < y.t ? -1 : x.t > y.t ? 1 : 0)).slice(-MAX_HISTORY);
}

// plan.scheduler: settings merge key by key; history is united; "lastRollover" keeps the most recent run.
function mergeScheduler(base, local, cloud) {
  const b = base || {}; const l = local || {}; const c = cloud || {};
  const out = {};
  new Set([...Object.keys(l), ...Object.keys(c)]).forEach((k) => {
    if (k === 'history') out.history = mergeHistory(l.history, c.history);
    else if (k === 'lastRollover') {
      const a = l.lastRollover; const z = c.lastRollover;
      out.lastRollover = !a ? z : !z ? a : (a.day || '') !== (z.day || '') ? ((a.day || '') > (z.day || '') ? a : z) : ((a.t || '') >= (z.t || '') ? a : z);
    } else if (k === 'generated') out.generated = { ...(c.generated || {}), ...(l.generated || {}) };
    else if (k === 'attrs') out.attrs = { ...(c.attrs || {}), ...(l.attrs || {}) };
    else out[k] = same(l[k], b[k]) ? c[k] : l[k];
  });
  Object.keys(out).forEach((k) => { if (out[k] === undefined) delete out[k]; });
  return out;
}

// Key by key: a key only one side changed is taken from that side; if both changed the same key, local wins.
function mergeKeys(base, local, cloud) {
  const b = base || {}; const l = local || {}; const c = cloud || {};
  const out = {};
  new Set([...Object.keys(l), ...Object.keys(c)]).forEach((k) => { out[k] = same(l[k], b[k]) ? c[k] : l[k]; });
  Object.keys(out).forEach((k) => { if (out[k] === undefined) delete out[k]; });
  return out;
}

// plan.finance: categories, wishlist and every month's lines and incomes merge line by line, so a phone and IRIS adding to the same month both survive.
function mergeFinance(base, local, cloud) {
  const b = base || {}; const l = local || {}; const c = cloud || {};
  const months = {};
  new Set([...Object.keys(l.months || {}), ...Object.keys(c.months || {})]).forEach((k) => {
    const bm = (b.months || {})[k] || {}; const lm = (l.months || {})[k] || {}; const cm = (c.months || {})[k] || {};
    months[k] = { items: mergeById(bm.items, lm.items, cm.items), incomes: mergeById(bm.incomes, lm.incomes, cm.incomes) };
  });
  return { rates: mergeKeys(b.rates, l.rates, c.rates), cats: mergeById(b.cats, l.cats, c.cats), months, wish: mergeById(b.wish, l.wish, c.wish) };
}

// plan.school: courses by id; the grades of each course merge by id as well, so a grade added on the phone and another from IRIS both survive.
function mergeSchool(base, local, cloud) {
  const b = base || {}; const l = local || {}; const c = cloud || {};
  const byId = (x) => Object.fromEntries((x.courses || []).map((k) => [k.id, k]));
  const bc = byId(b), lc = byId(l), cc = byId(c);
  const merged = mergeById(b.courses, l.courses, c.courses).map((k) => {
    const bk = bc[k.id] || {}; const lk = lc[k.id]; const ck = cc[k.id];
    return lk && ck ? { ...k, grades: mergeById(bk.grades, lk.grades, ck.grades), deadlines: mergeById(bk.deadlines, lk.deadlines, ck.deadlines), parts: mergeById(bk.parts, lk.parts, ck.parts) } : k;
  });
  return { ...mergeKeys({ max: b.max, pass: b.pass }, { max: l.max, pass: l.pass }, { max: c.max, pass: c.pass }), courses: merged };
}

export function mergePlans(base, local, cloud) {
  const b = base || {};
  const keys = new Set([...Object.keys(local || {}), ...Object.keys(cloud || {})]);
  const out = {};
  keys.forEach((k) => {
    if (k === 'items') out.items = mergeById(b.items, local.items, cloud.items);
    else if (k === 'areas') out.areas = mergeById(b.areas, local.areas, cloud.areas);
    else if (k === 'iris') out.iris = { ...(cloud.iris || {}), ...(local.iris || {}), notes: mergeNotes((local.iris || {}).notes, (cloud.iris || {}).notes) };
    else if (k === 'scheduler') out.scheduler = mergeScheduler(b.scheduler, local.scheduler, cloud.scheduler);
    else if (k === 'finance') out.finance = mergeFinance(b.finance, local.finance, cloud.finance);
    else if (k === 'school') out.school = mergeSchool(b.school, local.school, cloud.school);
    else if (k === 'inbox') out.inbox = mergeById(b.inbox, local.inbox, cloud.inbox);
    else if (k === 'goals') out.goals = mergeById(b.goals, local.goals, cloud.goals);
    else if (k === 'futureProjects') out.futureProjects = mergeById(b.futureProjects, local.futureProjects, cloud.futureProjects);
    else if (k === 'journal') {
      const j = (x) => x || {};
      out.journal = { entries: mergeById(j(b.journal).entries, j(local.journal).entries, j(cloud.journal).entries), states: mergeKeys(j(b.journal).states, j(local.journal).states, j(cloud.journal).states), rules: mergeKeys(j(b.journal).rules, j(local.journal).rules, j(cloud.journal).rules), reads: mergeKeys(j(b.journal).reads, j(local.journal).reads, j(cloud.journal).reads) };
    }
    else if (k === 'savings') out.savings = mergeById(b.savings, local.savings, cloud.savings);
    else if (k === 'grocery') {
      const g = (x) => x || {};
      out.grocery = { items: mergeById(g(b.grocery).items, g(local.grocery).items, g(cloud.grocery).items), trips: mergeById(g(b.grocery).trips, g(local.grocery).trips, g(cloud.grocery).trips) };
    }
    // each train on its own: a tab left open must not drop one noted from outside
    else if (k === 'trips') { const t = (x) => x || {}; out.trips = { ...mergeKeys(t(b.trips), t(local.trips), t(cloud.trips)), plans: mergeKeys(t(b.trips).plans, t(local.trips).plans, t(cloud.trips).plans), skip: mergeKeys(t(b.trips).skip, t(local.trips).skip, t(cloud.trips).skip), booked: mergeById(t(b.trips).booked, t(local.trips).booked, t(cloud.trips).booked) }; }
    else if (k === 'food') { const f = (x) => x || {}; out.food = { days: mergeKeys(f(b.food).days, f(local.food).days, f(cloud.food).days), recipes: mergeById(f(b.food).recipes, f(local.food).recipes, f(cloud.food).recipes), cookies: mergeById(f(b.food).cookies, f(local.food).cookies, f(cloud.food).cookies) }; }
    else if (k === 'projects') out.projects = mergeProjects(b.projects, local.projects, cloud.projects);
    else if (k === 'habits') out.habits = mergeKeys(b.habits, local.habits, cloud.habits);
    else if (k === 'tempoLog') out.tempoLog = mergeKeys(b.tempoLog, local.tempoLog, cloud.tempoLog);
    else if (k === 'ui') out.ui = { ...mergeKeys(b.ui, local.ui, cloud.ui), widgets: mergeKeys((b.ui || {}).widgets, (local.ui || {}).widgets, (cloud.ui || {}).widgets) };
    else out[k] = same(local[k], b[k]) ? cloud[k] : local[k];
  });
  Object.keys(out).forEach((k) => { if (out[k] === undefined) delete out[k]; });
  return out;
}
