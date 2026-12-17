// Automatic work runs at night, stacked: from 21:00, up to `max` blocks of the same area per night, one after another, so the
// conversation opens once. Nothing here touches pushes to main, courses, meetings or blocks the user fixed with a padlock.
// (self-contained on purpose: the plain-node tests import it without a bundler)
const isAutoStart = (it) => !!(it && it.iris && it.iris.launch === true);
const stateOf = (it) => (it.iris && it.iris.state) || 'pending';
const isNight = (at) => at >= 21 * 60 || at < 7 * 60;
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const NIGHT_FROM = 21 * 60;
const addDay = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d); };

// Where an automatic block should go. null = leave it where it is.
export function nightSlotFor(plan, item, now = new Date(), max = 3) {
  if (!item || item.deploy || item.course || item.kind === 'meeting' || item.lock) return null;
  if (typeof item.at !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(item.day || '') || isNight(item.at)) return null;
  const dur = item.dur || 60;
  const today = isoOf(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let n = 0; n < 30; n += 1) {
    const day = addDay(item.day, n);
    if (day < today) continue;
    const mates = plan.items.filter((i) => i.id !== item.id && i.area === item.area && i.day === day && isAutoStart(i) && stateOf(i) === 'pending' && !i.done
      && !i.deploy && !i.course && typeof i.at === 'number' && i.at >= NIGHT_FROM);
    if (mates.length >= max) continue;
    const at = Math.max(NIGHT_FROM, ...mates.map((i) => i.at + (i.dur || 60)));
    if (at + dur > 24 * 60) continue;
    if (day === today && at <= nowMin + 5) continue;
    return { day, at };
  }
  return null;
}
