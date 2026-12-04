// The test a study block is for: the first date of its course on or after the day the block was planned. Pure.
export function examFor(plan, item) {
  if (!item || !item.course || !/^\d{4}-\d{2}-\d{2}$/.test(item.day || '')) return null;
  const course = ((plan.school && plan.school.courses) || []).find((c) => c.id === item.course);
  if (!course) return null;
  return (course.deadlines || []).filter((d) => d.date >= item.day).sort((a, b) => (a.date < b.date ? -1 : 1))[0] || null;
}
