// What only the Mac can know and the web app shows: the Claude plan usage (read by the launcher with `claude -p "/usage"`)
// and when the launcher last wrote. Stored in plan.mac, which only the launcher writes.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "Dec 4 at 5:09am (Europe/Paris)" -> { mon: 11, d: 4, min: 309 }. Some versions omit the minutes ("2am").
export function parseReset(text) {
  const m = /([A-Za-z]{3})[a-z]*\s+(\d{1,2})(?:,)?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(String(text || ''));
  if (!m) return null;
  const mon = MONTHS.indexOf(m[1].toLowerCase());
  if (mon < 0) return null;
  return { mon, d: Number(m[2]), min: ((Number(m[3]) % 12) + (m[5].toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(m[4] || 0) };
}

export function parseUsage(text) {
  const read = (label) => {
    const m = new RegExp(`${label}:\\s*(\\d+(?:\\.\\d+)?)% used(?:\\s*·\\s*resets\\s+([^\\n]+))?`, 'i').exec(String(text || ''));
    return m ? { pct: Math.round(Number(m[1])), reset: parseReset(m[2]) } : null;
  };
  const session = read('Current session');
  const week = read('Current week \\(all models\\)');
  return session || week ? { session, week } : null;
}

// The reading the Claude Code status line leaves in ~/.fldsmdfr/usage.json (mcp/scripts/statusline-usage.py):
// { t: epoch s, session: { pct, resetsAt: epoch s }, week: {...} } -> { usage: { session, week }, at: ISO } in the same shape parseUsage gives.
// Null when it is missing, unreadable or older than maxAgeMs (default 36 h).
export function usageFromStatusline(raw, now = Date.now(), maxAgeMs = 36 * 3600000) {
  if (!raw || typeof raw.t !== 'number' || now - raw.t * 1000 > maxAgeMs) return null;
  const win = (w) => {
    if (!w || typeof w.pct !== 'number' || typeof w.resetsAt !== 'number') return null;
    const d = new Date(w.resetsAt * 1000);
    return { pct: Math.round(w.pct), reset: { mon: d.getMonth(), d: d.getDate(), min: d.getHours() * 60 + d.getMinutes() } };
  };
  const session = win(raw.session);
  const week = win(raw.week);
  return session || week ? { usage: { session, week }, at: new Date(raw.t * 1000).toISOString() } : null;
}

// The reset as a Date in the viewer's clock (the Mac and the phone are the same person, in the same time zone).
export function resetDate(reset, now = new Date()) {
  if (!reset) return null;
  const at = (y) => new Date(y, reset.mon, reset.d, Math.floor(reset.min / 60), reset.min % 60);
  const d = at(now.getFullYear());
  return d.getTime() < now.getTime() - 180 * 86400000 ? at(now.getFullYear() + 1) : d;
}

// How long until a limit resets: "en 40 min", "en 3 h 10", "en 2 días 5 h".
export function untilReset(reset, now = new Date()) {
  const min = Math.max(1, Math.round((reset.getTime() - now.getTime()) / 60000));
  if (min < 60) return `en ${min} min`;
  if (min < 24 * 60) return `en ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}`;
  const days = Math.floor(min / 1440);
  const hours = Math.floor((min % 1440) / 60);
  return `en ${days} ${days === 1 ? 'día' : 'días'}${hours ? ` ${hours} h` : ''}`;
}

export const macOf = (plan) => (plan && plan.mac) || null;

// Same plan object when there is nothing new worth syncing (numbers unchanged and written recently).
export function withUsage(plan, usage, now = new Date().toISOString(), keepMs = 14 * 60000) {
  const prev = macOf(plan);
  if (prev && JSON.stringify(prev.usage) === JSON.stringify(usage) && Date.parse(now) - Date.parse(prev.t) < keepMs) return plan;
  return { ...plan, mac: { t: now, usage } };
}
