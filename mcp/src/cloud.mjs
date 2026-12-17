// Reads and writes the plan through the two functions of supabase/mcp_access.sql, using a personal
// token. The settings come from env vars or from ~/.config/boceto-mcp/config.json.

import { applyOffPeak } from '../../src/lib/offPeak.js';
import { settleTimes, needsTime } from '../../src/lib/settle.js';
import { fmtMin } from '../../src/lib/areaPlan.js';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

export function loadConfig() {
  let file = {};
  try {
    file = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config', 'boceto-mcp', 'config.json'), 'utf8'));
  } catch { /* no file: env vars only */ }
  const cfg = {
    url: process.env.BOCETO_SUPABASE_URL || file.url,
    key: process.env.BOCETO_SUPABASE_KEY || file.key,
    token: process.env.BOCETO_TOKEN || file.token
  };
  if (!cfg.url || !cfg.key || !cfg.token) {
    throw new Error('Falta la configuración de El Boceto: ~/.config/boceto-mcp/config.json con url, key y token.');
  }
  return cfg;
}

export const callWithToken = (cfg) => (name, args) => rpc(cfg, name, { p_token: cfg.token, ...args });

async function rpc(cfg, name, body) {
  const res = await fetch(`${cfg.url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = (data && (data.message || data.error)) || text || res.statusText;
    const err = new Error(msg);
    err.conflict = /conflict/i.test(msg);
    throw err;
  }
  return data;
}

// The plan weighs over a megabyte and the launcher asks every minute, so only its date is asked first: the whole plan is
// downloaded when that date changed. The copy lives in memory and, for the real cloud, on disk (the launcher is a new process each time).
const kept = new Map();
const cacheFile = (cfg) => (/^https:/.test(cfg.url)
  ? path.join(os.homedir(), '.config', 'boceto-mcp', `plan-cache-${createHash('sha256').update(`${cfg.url}|${cfg.token}`).digest('hex').slice(0, 12)}.json`)
  : null);
const firstRow = (rows) => (Array.isArray(rows) ? rows[0] : rows);

function cached(cfg, stamp) {
  let c = kept.get(cfg.token);
  if (!c && cacheFile(cfg)) {
    try { c = JSON.parse(fs.readFileSync(cacheFile(cfg), 'utf8')); } catch { /* no copy yet */ }
  }
  return c && c.stamp === stamp ? c : null;
}

function keep(cfg, stamp, text) {
  const c = { stamp, text };
  kept.set(cfg.token, c);
  const file = cacheFile(cfg);
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${file}.${process.pid}`, JSON.stringify(c), { mode: 0o600 });
    fs.renameSync(`${file}.${process.pid}`, file);
  } catch { /* the copy only saves traffic */ }
}

export async function readPlan(cfg) {
  const body = { p_token: cfg.token };
  const missing = 'No hay plan en la nube para este token (¿token revocado, o el plan aún no se ha guardado desde la app?).';
  const head = firstRow(await rpc(cfg, 'mcp_plan_get?select=updated_at', body));
  if (!head) throw new Error(missing);
  const same = cached(cfg, head.updated_at);
  if (same) return { plan: JSON.parse(same.text), stamp: same.stamp };
  const row = firstRow(await rpc(cfg, 'mcp_plan_get', body));
  if (!row || !row.plan) throw new Error(missing);
  keep(cfg, row.updated_at, JSON.stringify(row.plan));
  return { plan: row.plan, stamp: row.updated_at };
}

export async function writePlan(cfg, plan, expected) {
  return rpc(cfg, 'mcp_plan_set', { p_token: cfg.token, p_plan: plan, p_expected: expected });
}

// Read -> change -> write, retrying once if the app saved in between.
export async function mutatePlan(cfg, fn) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { plan, stamp } = await readPlan(cfg);
    const out = fn(plan);
    const { result } = out;
    if (out.plan === plan) return result;
    const timed = settleTimes(out.plan);
    const next = applyOffPeak(timed);
    // What got an hour just now is said in the answer, so IRIS never reports a task as dateless.
    const offPeak = next === timed ? [] : next.items.filter((i) => timed.items.some((t) => t.id === i.id && (t.day !== i.day || t.at !== i.at)));
    const placed = next === out.plan ? [] : out.plan.items.filter(needsTime).map((i) => next.items.find((x) => x.id === i.id)).filter((i) => typeof i.at === 'number');
    const said = placed.length && typeof result === 'string' ? `${result}\nCon hora según las reglas: ${placed.slice(0, 5).map((i) => `“${i.text}” ${i.day} ${fmtMin(i.at)}`).join('; ')}${placed.length > 5 ? ` y ${placed.length - 5} más` : ''}.` : result;
    const told = offPeak.length && typeof said === 'string' ? `${said}\nPor la tarifa de luz (día rojo o blanco): ${offPeak.map((i) => `“${i.text}” pasa a ${i.day} ${fmtMin(i.at)}`).join('; ')}.` : said;
    try {
      await writePlan(cfg, next, stamp);
      return told;
    } catch (e) {
      if (!e.conflict || attempt === 2) throw e;
    }
  }
  return null;
}
