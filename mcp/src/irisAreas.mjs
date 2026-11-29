// Which folder (repo) belongs to each area on THIS computer, for IRIS+ (opening conversations by themselves).
// File: ~/.config/boceto-mcp/iris-areas.json
//   { "areas": { "Loginet": "/path/to/repo" },
//     "sessions": { "Loginet": { "id": "<claude session id>" } },   <- the area's conversation to continue (`npm run iris:pin`)
//     "modes": { "Loginet": "resume" | "notify" | "app" | "terminal" },  <- per area; default: resume if a session is pinned, else notify
//     "courseRoot": "/Users/me/Documents/_26_MASTER",  <- folder that holds one subfolder per course (study blocks of a course open in <courseRoot>/<course code>)
//     "courseMode": "app" | "notify" | "terminal",        <- how study blocks open (default app: a new Code session you start with Enter)
//     "mode": "notify" | "app" | "terminal", "opener": "optional script", "maxPerTick": 3, "claudeBin": "/path/to/claude", "window": false  (true = open a Terminal window instead of running in the background),
//     "model": "claude-sonnet-5-5", "effort": "medium",           <- what IRIS runs on (these are the defaults)
//     "permissionMode": "auto", "disallowedTools": [...], "allowedTools": [...] }   <- unattended runs: auto mode + things never allowed
// `npm run iris:install -- "MediLyft" /path` fills it in. IRIS_AREAS (a JSON string) overrides the file, for tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_DENY, DEFAULT_ALLOW } from './irisResume.mjs';

// Terminal.app opens a clean login shell: a `claude` installed through nvm (or Homebrew) is often NOT on its PATH.
// So the launcher calls it by its full path. Order: "claudeBin" in the file, then the usual places.
export function findClaude(configured = '') {
  const home = os.homedir();
  const candidates = [configured, path.join(home, '.local', 'bin', 'claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'];
  try {
    const nvm = path.join(home, '.nvm', 'versions', 'node');
    fs.readdirSync(nvm).sort().reverse().forEach((v) => candidates.push(path.join(nvm, v, 'bin', 'claude')));
  } catch { /* no nvm */ }
  return candidates.find((c) => c && fs.existsSync(c)) || '';
}

export const areasFile = () => path.join(os.homedir(), '.config', 'boceto-mcp', 'iris-areas.json');

export function loadAreas() {
  let raw = {};
  try {
    raw = process.env.IRIS_AREAS ? JSON.parse(process.env.IRIS_AREAS) : JSON.parse(fs.readFileSync(areasFile(), 'utf8'));
  } catch { /* no file yet */ }
  return { courseRoot: process.env.IRIS_COURSE_ROOT || (typeof raw.courseRoot === 'string' ? raw.courseRoot : ''), courseMode: ['app', 'notify', 'terminal'].includes(raw.courseMode) ? raw.courseMode : 'app', areas: raw.areas || {}, sessions: raw.sessions || {}, modes: raw.modes || {}, opener: process.env.IRIS_OPENER || raw.opener || '', mode: ['notify', 'app', 'terminal', 'resume'].includes(raw.mode) ? raw.mode : '', maxPerTick: raw.maxPerTick || 3, notifySound: raw.notifySound || '', model: raw.model || 'claude-sonnet-5-5', effort: raw.effort || 'medium', permissionMode: raw.permissionMode || 'auto', disallowedTools: Array.isArray(raw.disallowedTools) ? raw.disallowedTools : DEFAULT_DENY, allowedTools: Array.isArray(raw.allowedTools) ? raw.allowedTools : DEFAULT_ALLOW, areaAllow: raw.areaAllow && typeof raw.areaAllow === 'object' ? raw.areaAllow : {}, windowIdleMinutes: Number(raw.windowIdleMinutes ?? 2), windowDoneSeconds: Number(raw.windowDoneSeconds ?? 20), maxBudgetUsd: Number(raw.maxBudgetUsd ?? 5), batchMinutes: Number(raw.batchMinutes ?? 180), batchMax: Number(raw.batchMax ?? 3), batchNightOnly: raw.batchNightOnly !== false, background: raw.window === true ? false : true, claudeBin: findClaude(process.env.IRIS_CLAUDE || raw.claudeBin || '') };
}
