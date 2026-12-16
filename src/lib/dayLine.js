// A day read as a line in time: the free stretches between blocks, where "now" falls and what already slipped by.
import { durOf, durLabel } from './areaPlan.js';

export const GAP_MIN = 30; // shorter breathers are not worth a line
export const gapHeight = (min) => Math.round(Math.max(22, Math.min(64, min * 0.35))); // grows with the time, but a free afternoon stays short

const timed = (i) => typeof i.at === 'number';
// minutes of [from, to] that no block takes
export function freeBetween(busy, from, to) {
  let at = from;
  let free = 0;
  busy.slice().sort((a, b) => a.at - b.at).forEach((b) => {
    if (b.at >= to || b.at + durOf(b) <= at) return;
    free += Math.max(0, b.at - at);
    at = Math.max(at, b.at + durOf(b));
  });
  return free + Math.max(0, to - at);
}

// shown: the rows on screen. busy: every block that takes time that day (classes and hidden ones too), so none of it reads as free.
// now: minutes since midnight when the day is today, else null.
export function timeline(shown, busy, now = null) {
  const list = shown.filter(timed).slice().sort((a, b) => a.at - b.at);
  const taken = busy.filter(timed);
  const out = [];
  let end = null;
  let placed = now === null;
  const gap = (to, key) => {
    if (end === null || to <= end) return;
    const min = freeBetween(taken, end, to);
    if (min >= GAP_MIN) out.push({ type: 'gap', key, min, text: `libre ${durLabel(min)}` });
  };
  list.forEach((it) => {
    if (!placed && it.at + durOf(it) > now) {
      gap(Math.min(now, it.at), `g0-${it.id}`);
      out.push({ type: 'now', key: 'now' });
      end = now;
      placed = true;
    }
    gap(it.at, `g-${it.id}`);
    const over = now !== null && !it.done && it.at + durOf(it) <= now ? now - (it.at + durOf(it)) : null;
    out.push({ type: 'item', key: it.id, it, late: over === null ? '' : over < 1 ? 'se pasó ahora' : `se pasó hace ${durLabel(over)}` });
    end = Math.max(end === null ? 0 : end, it.at + durOf(it));
  });
  if (!placed && list.length) out.push({ type: 'now', key: 'now' });
  shown.filter((i) => !timed(i)).forEach((it) => out.push({ type: 'item', key: it.id, it, late: '' }));
  return out;
}

// Where a block dropped between others starts: stuck to the one above; on top of everything, just before the one below.
// afterNow: it was dropped below the "now" line, so it can't start in the past.
export function dropTime({ above, below, dur, now = null, afterNow = false, from, to, step }) {
  let at = above ? above.at + durOf(above) : afterNow ? now : below ? below.at - dur : null;
  if (at === null) return null;
  if (afterNow && now !== null) at = Math.max(at, now);
  at = Math.ceil(at / step) * step;
  return Math.max(from, Math.min(to - dur, at));
}
