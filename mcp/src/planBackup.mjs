// One copy of the plan per day, kept on this Mac only (~/.config/boceto-mcp/backups, private, gzip).
// The last 14 good days are kept. A plan that suddenly lost most of itself is never counted as a good copy: it is set aside as
// "sospechoso", nothing old is deleted, and the user is told once a day.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

export const KEEP_DAYS = 14;
export const backupDir = () => path.join(os.homedir(), '.config', 'boceto-mcp', 'backups');
const DAILY = /^plan-\d{4}-\d{2}-\d{2}\.json\.gz$/;

const shape = (plan) => ({ items: ((plan && plan.items) || []).length, courses: ((plan && plan.school && plan.school.courses) || []).length });
export const looksDamaged = (last, now) => !!last && ((last.items >= 40 && now.items < last.items / 2) || (last.courses > 0 && now.courses === 0));

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const writeFile = (file, data) => { const tmp = `${file}.tmp`; fs.writeFileSync(tmp, data, { mode: 0o600 }); fs.renameSync(tmp, file); };
const pack = (plan) => zlib.gzipSync(Buffer.from(JSON.stringify(plan)), { level: 9 });

export const listBackups = (dir = backupDir()) => { try { return fs.readdirSync(dir).filter((f) => /\.json(\.gz)?$/.test(f) && f !== 'index.json').sort(); } catch { return []; } };
export function readBackup(file) {
  const raw = fs.readFileSync(file);
  return JSON.parse((file.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString('utf8'));
}

// today: 'YYYY-MM-DD'. Returns { saved: file or '', damaged, warn (true the first time in a day), pruned: [] }.
export function backupPlan(plan, { today, dir = backupDir(), keep = KEEP_DAYS } = {}) {
  const out = { saved: '', damaged: false, warn: false, pruned: [] };
  if (!plan || !Array.isArray(plan.items) || !Array.isArray(plan.areas)) return out;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const indexFile = path.join(dir, 'index.json');
  const index = readJson(indexFile, {});
  const now = shape(plan);
  if (looksDamaged(index.last, now)) {
    out.damaged = true;
    const file = path.join(dir, `plan-${today}-sospechoso.json.gz`);
    if (!fs.existsSync(file)) { writeFile(file, pack(plan)); out.saved = file; }
    if (index.warned !== today) { out.warn = true; writeFile(indexFile, JSON.stringify({ ...index, warned: today })); }
    return out;
  }
  const file = path.join(dir, `plan-${today}.json.gz`);
  if (fs.existsSync(file)) {
    // today's copy is made; remember the largest shape seen so a loss later the same day is noticed
    if (index.last && now.items > index.last.items) writeFile(indexFile, JSON.stringify({ ...index, last: { ...now, day: today } }));
    return out;
  }
  writeFile(file, pack(plan));
  out.saved = file;
  writeFile(indexFile, JSON.stringify({ last: { ...now, day: today } }));
  const daily = fs.readdirSync(dir).filter((f) => DAILY.test(f)).sort();
  daily.slice(0, Math.max(0, daily.length - keep)).forEach((f) => { fs.unlinkSync(path.join(dir, f)); out.pruned.push(f); });
  return out;
}
