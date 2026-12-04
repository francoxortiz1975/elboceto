// Objectives per area (plan.goals). For now they are only written down and ticked off; tracking comes later.
const isoRe = /^\d{4}-\d{2}-\d{2}$/;
const gid = () => `gl_${Math.random().toString(36).slice(2, 10)}`;

// A goal never ends before it starts.
const ordered = (g) => (g.start && g.date && g.start > g.date ? { ...g, start: g.date, date: g.start } : g);

export const allGoals = (plan) => (Array.isArray(plan.goals) ? plan.goals : []);
// Open ones first (the closest date on top, undated after), achieved at the end.
export const goalsOf = (plan, areaId) => allGoals(plan).filter((g) => g.area === areaId)
  .sort((a, b) => Number(!!a.done) - Number(!!b.done) || String(a.date || '9999').localeCompare(String(b.date || '9999')) || String(a.created).localeCompare(String(b.created)));
export const openGoals = (plan, areaId) => goalsOf(plan, areaId).filter((g) => !g.done);

// The whole is 100 %: every area weighs the same (1 of N), and an area earns its part as its objectives are achieved.
export function goalProgress(plan) {
  const n = plan.areas.length;
  const parts = plan.areas.map((a) => {
    const g = allGoals(plan).filter((x) => x.area === a.id);
    return { area: a, share: g.length ? g.filter((x) => x.done).length / g.length : 0 };
  });
  return { pct: n ? Math.round((parts.reduce((s, p) => s + p.share, 0) / n) * 100) : 0, parts };
}

export function addGoal(plan, areaId, text, date = '', now = new Date().toISOString(), start = '') {
  const clean = String(text || '').trim().slice(0, 200);
  if (!clean || !plan.areas.some((a) => a.id === areaId)) return plan;
  const goal = ordered({ id: gid(), area: areaId, text: clean, created: now, ...(isoRe.test(date) ? { date } : {}), ...(isoRe.test(start) ? { start } : {}) });
  return { ...plan, goals: [...allGoals(plan), goal] };
}

// fields: { text?, area?, start? and date? ('' removes them), done? }
export function editGoal(plan, id, fields, now = new Date().toISOString()) {
  if (!allGoals(plan).some((g) => g.id === id)) return plan;
  return {
    ...plan,
    goals: allGoals(plan).map((g) => {
      if (g.id !== id) return g;
      const next = { ...g };
      if (typeof fields.text === 'string' && fields.text.trim()) next.text = fields.text.trim().slice(0, 200);
      ['date', 'start'].forEach((k) => { if (typeof fields[k] === 'string') { if (isoRe.test(fields[k])) next[k] = fields[k]; else if (!fields[k]) delete next[k]; } });
      if (fields.area && plan.areas.some((a) => a.id === fields.area)) next.area = fields.area;
      if (typeof fields.done === 'boolean') { if (fields.done) { next.done = true; next.doneAt = now; } else { delete next.done; delete next.doneAt; } }
      return ordered(next);
    })
  };
}
export const deleteGoal = (plan, id) => ({ ...plan, goals: allGoals(plan).filter((g) => g.id !== id) });
