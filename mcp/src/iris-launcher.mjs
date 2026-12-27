// IRIS+ launcher: opens an area's Claude Code conversation by itself when a block with an order starts.
// Runs every minute (launchd, see `npm run iris:launcher:install`) or in a terminal with --watch.
//   node iris-launcher.mjs --once      one pass (what launchd runs)
//   node iris-launcher.mjs --watch     a pass every 30 s, in this terminal
//   node iris-launcher.mjs --dry-run   say what it would open, change nothing
// Nothing is deployed, published or sent by it; permission prompts are never skipped.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { loadConfig, readPlan, mutatePlan, callWithToken } from './cloud.mjs';
import { pendingFiles, storeFiles } from './filesStore.mjs';
import { loadAreas } from './irisAreas.mjs';
import { modeFor, pinnedSession, pinnedDir, modelFlags, permissionFlags, sessionExists, sessionInUse, resumeMessage, resumeCommand, notifyArgs, toolsFor } from './irisResume.mjs';
import { findCompanions, isNight, staleLaunched, markEnded, findDue, launchPrompt, setLaunchState, deepLink, findFinished, markReported } from '../../src/lib/irisLaunch';
import { completePastClasses } from '../../src/lib/areaPlan';
import { applyDeploys, alertsDue, markAlerted } from '../../src/lib/devStacks';
import { heldBy } from '../../src/lib/projects';
import { reflowProjects, describePlan } from '../../src/lib/projectPlan';
import { analyzeStacks } from './gitMerged.mjs';
import { collectFiles } from './gitFiles.mjs';
import { readAreaRules } from './areaContext.mjs';
import { addWin, loadWins, saveWins, windowsToClose, closeWindow, screenHash } from './irisWindows.mjs';
import { sessionFile } from './irisResume.mjs';
import { addNotes, notesOf, markRead } from '../../src/lib/iris';
import { promptFor } from '../../src/lib/irisPrompt';
import { parseUsage, withUsage, usageFromStatusline } from '../../src/lib/macStatus';
import { backupPlan } from './planBackup.mjs';
import { ensureVoice } from './irisVoiceAuto.mjs';
import { watchTrips } from './tripsWatch.mjs';
import { runTrips, rehearse, note } from './tripsRun.mjs';
import { bringForward } from '../../src/lib/nightPlan';

const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
let lastUsageNote = ''; // last thing said about the Claude usage reading (so the log does not repeat it every 5 minutes)
const log = (...a) => console.log(`[${new Date().toLocaleTimeString('es-ES')}]`, ...a);

// What happens when a block with an order starts, per area (see irisResume.mjs):
//   resume   the area's pinned conversation is continued in Terminal: `claude --resume <id> "<message>"` (same history, nothing re-learned)
//   notify   a macOS notification; nothing opens. You type "ok" in the area's usual conversation and its IRIS hook delivers the order
//   app      a NEW Code session in the Claude desktop app through a claude:// link (you press Enter)
//   terminal a NEW conversation in Terminal (`claude "<order>"`, needs the command logged in)
// resume falls back to notify when the pinned conversation does not exist or is in use right now (never two windows on one history).
// A custom "opener" script, if set, wins over all of them. Permission prompts are never skipped; nothing is deployed or published.
const exec = (cmd, args) => new Promise((resolve, reject) => execFile(cmd, args, (e) => (e ? reject(e) : resolve())));
const terminalDo = (command) => new Promise((resolve, reject) => execFile('osascript', ['-e', 'on run argv', '-e', 'tell application "Terminal"', '-e', 'activate', '-e', 'set t to do script (item 1 of argv)', '-e', 'delay 1', '-e', 'set tt to tty of t', '-e', 'end tell', '-e', 'return tt', '-e', 'end run', command], (e, out) => (e ? reject(e) : resolve(String(out || '').trim()))));

// Background run: its own session (survives the launcher, which exits every minute), no window; the output goes to ~/Library/Logs/iris-runs/.
function runLog(sid) {
  const dir = path.join(os.homedir(), 'Library', 'Logs', 'iris-runs');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${String(sid).slice(0, 8)}.log`);
}
const background = (command) => { const c = spawn('/bin/sh', ['-c', command], { detached: true, stdio: 'ignore' }); c.unref(); };

async function openFor(c, file, conf) {
  const write = (text) => fs.writeFileSync(file, text, { mode: 0o600 });
  if (conf.opener) { write(c.prompt); await exec(conf.opener, [c.dir, file]); return 'opener'; }
  if (process.platform !== 'darwin') throw new Error('Solo sé abrir conversaciones en macOS; define "opener" en iris-areas.json.');
  let mode = c.mode;
  let why = '';
  if (mode === 'resume') {
    const sid = pinnedSession(conf, c.areaName);
    const rdir = pinnedDir(conf, c.areaName) || c.dir; // the conversation may live in another folder than the area's repo
    if (!sid || !sessionExists(rdir, sid)) { mode = 'notify'; why = 'la conversación fijada no existe en esa carpeta'; }
    else if (sessionInUse(rdir, sid)) { mode = 'notify'; why = 'esa conversación está en uso ahora mismo'; if (c.item.iris && c.item.iris.notified) return `wait (${why})`; }
    else {
      write(c.msg || resumeMessage(c.item, c.areaName, '', c.more || []));
      const logFile = conf.background ? runLog(sid) : '';
      const command = resumeCommand({ dir: rdir, sid, promptFile: file, claudeBin: conf.claudeBin, model: conf.model, effort: conf.effort, permissionMode: conf.permissionMode, deny: toolsFor(conf, c.areaName, { deploy: !!c.item.deploy }).deny, allow: toolsFor(conf, c.areaName, { deploy: !!c.item.deploy }).allow, logFile, maxBudget: conf.maxBudgetUsd * (1 + (c.more || []).length) });
      if (logFile) background(command); else { const tty = await terminalDo(command); if (/^\/dev\/ttys?\d+$/.test(tty)) addWin({ tty, sid, dir: rdir, openedAt: new Date().toISOString(), items: [c.item.id, ...(c.more || []).map((i) => i.id)] }); }
      return 'resume';
    }
  }
  if (mode === 'notify') {
    await exec('osascript', notifyArgs(`IRIS · ${c.areaName}`, `Empieza “${c.item.text}”. Escribe “ok” en la conversación de ${c.areaName}: recogerá el encargo.`, conf.notifySound));
    return why ? `notify (${why})` : 'notify';
  }
  write(c.prompt);
  if (mode === 'terminal') {
    const bin = conf.claudeBin ? q(conf.claudeBin) : 'claude';
    const withPath = conf.claudeBin ? `PATH=${q(path.dirname(conf.claudeBin))}:"$PATH" ` : '';
    await terminalDo(`cd ${q(c.dir)} && ${withPath}${bin} "$(cat ${q(file)})"${modelFlags(conf.model, conf.effort)}${permissionFlags(conf.permissionMode, conf.disallowedTools, conf.allowedTools)}`);
    return 'terminal';
  }
  await exec('open', [deepLink(c.dir, c.prompt)]);
  return 'app';
}

// The trips mission: a new Claude Code conversation in Terminal, connected to the user's Chrome. Its permission prompts stay as they are.
async function openTrips(file, conf) {
  const dir = path.dirname(file);
  const bin = conf.claudeBin ? q(conf.claudeBin) : 'claude';
  const withPath = conf.claudeBin ? `PATH=${q(path.dirname(conf.claudeBin))}:"$PATH" ` : '';
  await terminalDo(`cd ${q(dir)} && ${withPath}${bin} "$(cat ${q(file)})" --chrome --model sonnet`);
}

// Claude plan usage, asked to the CLI itself (`/usage` makes no model request). safe-mode: no hooks or MCP; nothing is saved as a session.
export function readUsage(bin) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|ANTHROPIC_)/.test(k)));
  env.PATH = `${path.dirname(bin)}:${env.PATH || '/usr/bin:/bin'}`;
  return new Promise((resolve, reject) => {
    const child = execFile(bin, ['-p', '/usage', '--output-format', 'json', '--safe-mode', '--no-session-persistence'], { env, cwd: os.homedir(), timeout: 40000 }, (e, out) => {
      if (e) return reject(e);
      try { resolve(parseUsage(JSON.parse(out).result)); } catch (err) { reject(err); }
    });
    child.stdin.end();
  });
}

// One pass. Returns what it did (for logs and tests).
export async function tick({ now = new Date(), dry = false } = {}) {
  // The voice call is kept open on this Mac (first of all: it does not need the cloud)
  if (!dry && !process.env.IRIS_AREAS && process.platform === 'darwin') {
    try { if (await ensureVoice()) log('voz: arrancada en http://127.0.0.1:5199'); } catch (e) { log(`voz: ${e.message}`); }
  }
  const cfg = loadConfig();
  const conf = loadAreas();
  const { plan } = await readPlan(cfg);
  // One copy of the plan a day on this Mac (IRIS_AREAS = a test run: it never touches the real folder)
  if (!dry && !process.env.IRIS_AREAS) {
    try {
      const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const b = backupPlan(plan, { today: d });
      if (b.saved) log(`copia del plan guardada: ${path.basename(b.saved)}`);
      if (b.warn) {
        log('AVISO: el plan en la nube perdió gran parte de su contenido; las copias anteriores se conservan');
        if (process.platform === 'darwin') await exec('osascript', notifyArgs('FLDSMDFR · revisa tu plan', 'Perdió gran parte de su contenido. Tus copias anteriores están a salvo.', conf.notifySound)).catch(() => {});
      }
    } catch (e) { log(`copia del plan: ${e.message}`); }
  }
  // Trips: reminders to confirm each train and news of free seats (Apple Reminders, which reaches the iPhone)
  if (!dry && !process.env.IRIS_AREAS && process.platform === 'darwin') {
    try { await watchTrips(plan, { now, log }); } catch (e) { log(`viajes: ${e.message}`); }
    try { await runTrips(plan, { now, log, open: (file) => openTrips(file, conf), save: (fn) => mutatePlan(cfg, (p) => ({ plan: fn(p), result: null })), cmd: `${q(process.execPath)} ${q(fileURLToPath(import.meta.url))} --viaje` }); } catch (e) { log(`viajes: ${e.message}`); }
  }
  // First: orders it opened that are now done but nobody reported (the conversation had no report_progress): report for them.
  const finished = findFinished(plan);
  if (finished.length && !dry) {
    await mutatePlan(cfg, (p) => {
      const fin = findFinished(p);
      if (!fin.length) return { plan: p, result: null };
      const next = addNotes(markReported(p, fin.map((i) => i.id)), fin.map((i) => ({ area: i.area, dir: 'to_hub', kind: 'report', from: 'launcher', item: i.id, text: `“${i.text}” se marcó como hecho. (Aviso automático: la conversación no envió un avance propio; mira su respuesta para el detalle.)` })), now.toISOString());
      return { plan: next, result: null };
    });
    log(`avisado al centro: ${finished.map((i) => i.text).join(', ')}`);
  }
  // Classes that already ended are ticked as done (the app does the same when it is open; this works with it closed)
  if (!dry && completePastClasses(plan, now) !== plan) {
    await mutatePlan(cfg, (p) => ({ plan: completePastClasses(p, now), result: null }));
    log('clases terminadas marcadas como hechas');
  }
  // Blocks that were opened and are not done, once nothing is working on their conversation any more: stamp "ended" so the planner can say
  // that the run is over (instead of "in progress" for ever). Only when the area's conversation is known and free.
  if (!dry) {
    const quiet = staleLaunched(plan, now.getTime()).filter((i) => {
      const areaName = (plan.areas.find((a) => a.id === i.area) || {}).name || '';
      const sid = pinnedSession(conf, areaName); const rdir = pinnedDir(conf, areaName) || conf.areas[areaName];
      return sid && rdir && !sessionInUse(rdir, sid);
    });
    if (quiet.length) { await mutatePlan(cfg, (p) => ({ plan: markEnded(p, quiet.map((i) => i.id), now.toISOString()), result: null })); log(`ejecución terminada, quedan abiertas: ${quiet.map((i) => i.text).join(', ')}`); }
  }
  // Terminal windows the launcher opened are closed after `windowIdleMinutes` without activity in their conversation
  if (!dry && conf.windowIdleMinutes > 0) {
    try {
      const wins = loadWins();
      // Activity = the conversation being written to OR the window's screen changing (the transcript is not written while a tool runs)
      let touched = false;
      for (const w of wins) {
        const h = await screenHash(w.tty);
        if (h && h !== w.h) { w.h = h; w.ch = Date.now(); touched = true; }
      }
      if (touched) saveWins(wins);
      const doneIds = new Set(plan.items.filter((i) => i.done).map((i) => i.id));
      const idle = windowsToClose(wins, {
        idleMs: conf.windowIdleMinutes * 60000,
        doneIdleMs: conf.windowDoneSeconds * 1000,
        isDone: (w) => Array.isArray(w.items) && w.items.length > 0 && w.items.every((id) => doneIds.has(id)),
        lastActivity: (w) => { let m = 0; try { m = fs.statSync(sessionFile(w.dir, w.sid)).mtimeMs; } catch { /* no transcript */ } return Math.max(m, w.ch || 0); }
      });
      const done = [];
      for (const w of idle) {
        const r = await closeWindow(w).catch((e) => `error: ${e.message}`);
        if (r === 'busy') continue; // still working (CPU): look again next minute
        done.push(w);
        log(`ventana cerrada por inactividad (${conf.windowIdleMinutes} min): ${w.sid.slice(0, 8)} → ${r}`);
      }
      if (done.length) saveWins(wins.filter((w) => !done.includes(w)));
    } catch (e) { log(`ventanas: ${e.message}`); }
  }
  // A finished "subir a main" block marks its feature as deployed (works with the app closed)
  if (!dry && applyDeploys(plan) !== plan) {
    await mutatePlan(cfg, (p) => ({ plan: applyDeploys(p, now.toISOString()), result: null }));
    log('subido a main: tickets marcados como deployados');
  }
  // The project agenda: when something is late or finishes early, what comes after is placed again by itself (same rules; nothing is deleted).
  // Only once the user has turned the project list on (plan.projectsCfg.on): until then it is a preview.
  if (!dry && plan.projectsCfg && plan.projectsCfg.on && (plan.projects || []).length) {
    try {
      const areaIds = [...new Set(plan.projects.map((x) => x.area))];
      let lines = [];
      await mutatePlan(cfg, (p) => {
        let next = p; lines = [];
        areaIds.forEach((id) => { const out = reflowProjects(next, id, now); if (out.plan !== next) { lines.push(...describePlan(out.result).map((l) => `${id}: ${l}`)); next = out.plan; } });
        if (!lines.length) return { plan: p, result: null };
        const area = areaIds[0];
        return { plan: addNotes(next, [{ area, dir: 'to_hub', kind: 'report', from: 'launcher', text: `Agenda de proyectos reajustada sola:\n${lines.slice(0, 12).join('\n')}${lines.length > 12 ? `\n… y ${lines.length - 12} más` : ''}` }], now.toISOString()), result: null };
      });
      if (lines.length) log(`proyectos: ${lines.length} cambio(s) de agenda`);
    } catch (e) { log(`proyectos: ${e.message}`); }
  }
  // A notification only when a ticket needs an answer from the user (waiting for review, left open, failed), once per piece of news
  if (!dry && process.platform === 'darwin') {
    try {
      const { notify, silent } = alertsDue(plan, Date.now());
      if (notify.length || silent.length) {
        const nameOf = (id) => (plan.areas.find((a) => a.id === id) || {}).name || 'IRIS';
        for (const n of notify.slice(0, 3)) {
          await exec('osascript', notifyArgs(`IRIS · ${nameOf(n.area)}`, `${n.code ? `${n.code} ` : ''}${n.why}: ${n.text}`.slice(0, 140), conf.notifySound)).catch(() => {});
        }
        if (notify.length > 3) await exec('osascript', notifyArgs('IRIS', `y ${notify.length - 3} tickets más esperan algo de ti`, conf.notifySound)).catch(() => {});
        await mutatePlan(cfg, (p) => ({ plan: markAlerted(p, [...notify, ...silent]), result: null }));
        if (notify.length) log(`aviso: ${notify.map((n) => n.code || n.text).join(', ')}`);
      }
    } catch (e) { log(`avisos: ${e.message}`); }
  }
  // Every 2 minutes: markdown files named in the areas' reports are read and kept in the plan so the web page can show and download them
  if (!dry && now.getMinutes() % 2 === 0) {
    try {
      const nameOf = (id) => (plan.areas.find((a) => a.id === id) || {}).name || '';
      const dirOf = (areaId) => { const n = nameOf(areaId); const k = Object.keys(conf.areas).find((x) => x.toLowerCase() === n.toLowerCase()); return pinnedDir(conf, n) || (k ? conf.areas[k] : ''); };
      const found = collectFiles(plan, dirOf);
      const lists = pendingFiles(plan, found);
      if (Object.keys(lists).length) {
        const save = (await storeFiles(callWithToken(cfg), lists)) || found;
        if (Object.keys(save).length) {
          await mutatePlan(cfg, (p) => ({ plan: { ...p, devFiles: { ...(p.devFiles || {}), ...save } }, result: null }));
          log(`archivos guardados para ${Object.keys(save).length} ticket(s)`);
        }
      }
    } catch (e) { log(`archivos md: ${e.message}`); }
  }
  // Every 5 minutes: the Claude plan usage goes into the plan for the home screen (IRIS_AREAS = a test run: never calls the real CLI).
  // `claude -p /usage` is tried first; newer CLIs print only the cost summary there, so the last reading the Claude Code status
  // line left in ~/.fldsmdfr/usage.json (mcp/scripts/statusline-usage.py) is the fallback, stamped with the time it was really read.
  if (!dry && now.getMinutes() % 5 === 0 && conf.claudeBin && !process.env.IRIS_AREAS) {
    let usage = null;
    let at = now.toISOString();
    let note = '';
    try {
      usage = await readUsage(conf.claudeBin);
      if (!usage) note = '/usage ya no trae los porcentajes del plan';
    } catch (e) { note = String(e.message).split('\n')[0].slice(0, 160); }
    let source = '/usage';
    if (!usage) {
      try {
        const s = usageFromStatusline(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.fldsmdfr', 'usage.json'), 'utf8')), now.getTime());
        if (s) { usage = s.usage; at = s.at; source = 'línea de estado'; }
      } catch { /* no file yet */ }
    }
    // said once per change, not every 5 minutes
    const said = usage ? (note ? `${note}; leo la línea de estado (${at})` : '') : `${note || 'sin lectura'}; sin lectura de la línea de estado: abre una sesión de Claude Code para que la escriba`;
    if (said !== lastUsageNote) { lastUsageNote = said; if (said) log(`uso de Claude: ${said}`); }
    try {
      if (usage && withUsage(plan, usage, at) !== plan) await mutatePlan(cfg, (p) => ({ plan: withUsage(p, usage, at), result: null }));
    } catch (e) { log(`uso de Claude (${source}): ${String(e.message).split('\n')[0].slice(0, 160)}`); }
  }
  // Every 10 minutes: the project's own rules (CLAUDE.md, the El Boceto part) go into the plan, so the page shows what else the agent receives
  if (!dry && now.getMinutes() % 10 === 0) {
    try {
      const found = {};
      plan.areas.forEach((a) => {
        const k = Object.keys(conf.areas).find((x) => x.toLowerCase() === a.name.toLowerCase());
        const dir = pinnedDir(conf, a.name) || (k ? conf.areas[k] : '');
        if (!dir) return;
        const r = readAreaRules(dir);
        const prev = (plan.devContext || {})[a.id] || {};
        if (r.file && (r.rules !== prev.rules || r.file !== prev.file)) found[a.id] = { ...r, at: new Date().toISOString() };
      });
      if (Object.keys(found).length) {
        await mutatePlan(cfg, (p) => ({ plan: { ...p, devContext: { ...(p.devContext || {}), ...found } }, result: null }));
        log(`reglas del proyecto guardadas: ${Object.keys(found).length} área(s)`);
      }
    } catch (e) { log(`reglas del proyecto: ${e.message}`); }
  }
  // Every 5 minutes: features whose branch is already in main (merged by hand) are marked "deployado en main"
  if (!dry && now.getMinutes() % 5 === 0) {
    try {
      const nameOf = (id) => (plan.areas.find((a) => a.id === id) || {}).name || '';
      const dirOf = (areaId) => { const n = nameOf(areaId); const k = Object.keys(conf.areas).find((x) => x.toLowerCase() === n.toLowerCase()); return pinnedDir(conf, n) || (k ? conf.areas[k] : ''); };
      const merged = analyzeStacks(plan, { dirOf }).filter((r) => r.state === 'merged').map((r) => r.id);
      if (merged.length) {
        await mutatePlan(cfg, (p) => ({ plan: { ...p, items: p.items.map((i) => (merged.includes(i.id) ? { ...i, dev: { ...i.dev, deployed: now.toISOString(), deployedBy: 'git' } } : i)) }, result: null }));
        log(`ya estaban en main: ${merged.length} tickets marcados como deployados`);
      }
    } catch (e) { log(`comprobación de main: ${e.message}`); }
  }
  // Night controller: while the user sleeps, bring queued night work forward if the weekly pace allows it (it opens on the next pass)
  if (!dry && bringForward(plan, now).moved) {
    let moved = null;
    await mutatePlan(cfg, (p) => {
      const out = bringForward(p, now);
      moved = out.moved;
      if (!moved) return { plan: p, result: null };
      return { plan: addNotes(out.plan, [{ area: moved.area, dir: 'to_hub', kind: 'report', from: 'launcher', item: moved.id, text: `Modo nocturno: “${moved.text}” se adelantó a ahora (era ${moved.day}).` }], now.toISOString()), result: null };
    });
    if (moved) log(`modo nocturno: adelantado ${moved.text}`);
  }
  const heldOf = (pl) => (pl.projectsCfg && pl.projectsCfg.on ? (it) => !!heldBy(pl, it) : null);
  const peek = findDue(plan, now, conf.areas, { courseRoot: conf.courseRoot, held: heldOf(plan) });
  if (!peek.due.length && !peek.missed.length && !peek.noDir.length) return { opened: [], missed: [], noDir: [], reported: finished.map((i) => i.id) };
  if (dry) {
    peek.due.forEach((d) => {
      const areaName = (plan.areas.find((x) => x.id === d.item.area) || {}).name || '';
      log(`abriría: ${d.item.text} -> ${d.dir} [${conf.opener ? 'opener' : d.item.course ? conf.courseMode : modeFor(conf, areaName)}]`);
    });
    peek.missed.forEach((i) => log(`perdido: ${i.text}`));
    peek.noDir.forEach((i) => log(`sin carpeta para el área de: ${i.text}`));
    return { opened: peek.due.map((d) => d.item.id), missed: peek.missed.map((i) => i.id), noDir: peek.noDir.map((i) => i.id), dry: true };
  }

  // Claim first, open after: the state is saved before anything opens, so two passes (or two computers) never open the same block twice.
  let claimed = [];
  const missedIds = [];
  await mutatePlan(cfg, (p) => {
    const cur = findDue(p, now, conf.areas, { courseRoot: conf.courseRoot, held: heldOf(p) });
    const taken = new Set();
    claimed = [];
    // pushes to main go first (short, and the user is waiting on them); then the earliest request
    const dueSorted = cur.due.slice().sort((x, y) => (x.item.deploy ? 0 : 1) - (y.item.deploy ? 0 : 1) || `${x.item.day}${String(x.item.at).padStart(5, '0')}`.localeCompare(`${y.item.day}${String(y.item.at).padStart(5, '0')}`));
    for (const d of dueSorted) {
      if (claimed.length >= conf.maxPerTick) break;
      if (taken.has(d.item.id)) continue; // already travelling in another block's batch
      const areaName = (p.areas.find((a) => a.id === d.item.area) || {}).name || '';
      // a study block of a course is a session with the user, never an unattended run: it opens (app/notify/terminal) in the course folder
      const mode = conf.opener ? 'opener' : d.item.course ? conf.courseMode : modeFor(conf, areaName);
      // Late-night batching: the next blocks of the same area ride in this same conversation turn (only when the conversation can be resumed)
      const sid = mode === 'resume' ? pinnedSession(conf, areaName) : '';
      const night = !conf.batchNightOnly || isNight(d.item.at);
      const more = d.item.deploy ? [] : sid && d.item.iris && d.item.iris.batch ? findCompanions(p, d.item).filter((i) => !taken.has(i.id)) : sid && night && conf.batchMinutes > 0 ? findCompanions(p, d.item, { windowMin: conf.batchMinutes, max: conf.batchMax }).filter((i) => !taken.has(i.id)) : [];
      more.forEach((i) => taken.add(i.id));
      // the exact message the conversation receives (the user's edited text if there is one); the web page shows the same text beforehand
      claimed.push({ item: d.item, dir: d.dir, areaName, mode, prompt: launchPrompt(p, d.item), more, msg: promptFor(p, [d.item, ...more], areaName) });
    }
    missedIds.splice(0, missedIds.length, ...cur.missed.map((i) => i.id));
    if (!claimed.length && !cur.missed.length) return { plan: p, result: null };
    let next = setLaunchState(p, claimed.flatMap((c) => [c.item.id, ...c.more.map((i) => i.id)]), 'launched', now.toISOString());
    // The orders are inside the message now: mark them read so the session hook does not hand them over a second time
    const claimedIds = new Set(claimed.flatMap((c) => [c.item.id, ...c.more.map((i) => i.id)]));
    const orderIds = notesOf(p).filter((n) => n.kind === 'order' && n.dir === 'to_area' && !n.read && claimedIds.has(n.item)).map((n) => n.id);
    if (orderIds.length) next = markRead(next, { ids: orderIds }).plan;
    next = setLaunchState(next, missedIds, 'missed', now.toISOString());
    const areaName = (id) => (p.areas.find((a) => a.id === id) || {}).name || id;
    next = addNotes(next, [
      ...cur.missed.map((i) => ({ area: i.area, dir: 'to_hub', kind: 'report', from: 'launcher', item: i.id, text: `“${i.text}” no se abrió a tiempo (el ordenador estaba apagado o dormido, o el lanzador no corría).` }))
    ], now.toISOString());
    return { plan: next, result: null };
  });

  const dir = path.join(os.homedir(), '.config', 'boceto-mcp', 'launch');
  const opened = [];
  for (const c of claimed) {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const file = path.join(dir, `${c.item.id.replace(/[^\w.-]/g, '_')}.txt`);
      const how = await openFor(c, file, conf);
      const areaLabel = c.areaName || c.item.area;
      const fellBack = c.mode === 'resume' && (how.startsWith('notify (') || how.startsWith('wait ('));
      const say = (text) => ({ area: c.item.area, dir: 'to_hub', kind: 'report', from: 'launcher', item: c.item.id, text });
      if (fellBack) {
        // Could not resume (the conversation is in use or gone): the block is NOT opened. Keep it pending so the next pass tries again
        // while the block lasts, and say it once, truthfully.
        const first = how.startsWith('notify (');
        await mutatePlan(cfg, (p) => {
          let next = setLaunchState(p, [c.item.id, ...c.more.map((i) => i.id)], 'pending', now.toISOString());
          next = { ...next, items: next.items.map((i) => (i.id === c.item.id ? { ...i, iris: { ...i.iris, notified: true } } : i)) };
          if (first) next = addNotes(next, [say(`No se pudo reanudar la conversación de ${areaLabel} para “${c.item.text}”: ${how.slice(8, -1)}. Se avisó por notificación y se reintenta cada minuto mientras dure el bloque.`)], now.toISOString());
          return { plan: next, result: null };
        });
        log(`${first ? 'avisada' : 'esperando'}: ${c.item.text} (${c.dir}) [${how}] — se reintenta mientras dure el bloque`);
      } else {
        opened.push(c.item.id, ...c.more.map((i) => i.id));
        const text = how === 'resume' ? `Se reanudó la conversación de ${areaLabel} para “${c.item.text}”.`
          : how === 'notify' ? `Empezó “${c.item.text}”: se avisó por notificación; la conversación de ${areaLabel} recogerá el encargo con su siguiente mensaje.`
          : `Se abrió la conversación de ${areaLabel} para “${c.item.text}”.`;
        const extra = c.more.map((i) => ({ area: i.area, dir: 'to_hub', kind: 'report', from: 'launcher', item: i.id, text: `Se reanudó la conversación de ${areaLabel} y “${i.text}” va en el mismo lote que “${c.item.text}” (se hace después, en orden).` }));
        await mutatePlan(cfg, (p) => ({ plan: addNotes(p, [say(text), ...extra], now.toISOString()), result: null }));
        log(`${how.startsWith('notify') ? 'avisada' : 'abierta'}: ${c.item.text} (${c.dir}) [${how}]`);
      }
      await new Promise((r) => setTimeout(r, Number(process.env.IRIS_STAGGER_MS ?? 4000))); // do not open several windows on top of each other
    } catch (e) {
      log(`no pude abrir ${c.item.text}: ${e.message}`);
      // A network hiccup (cloud timeout, fetch failure) is not a lost block: put it back in the queue and try again next minute.
      const transient = /timeout|timed out|fetch failed|network|ECONN|ENOTFOUND|EAI_AGAIN|upstream|socket|502|503|504/i.test(String(e.message));
      try {
        await mutatePlan(cfg, (p) => (transient
          ? { plan: { ...setLaunchState(p, [c.item.id, ...(c.more || []).map((i) => i.id)], 'pending', now.toISOString()), items: setLaunchState(p, [c.item.id, ...(c.more || []).map((i) => i.id)], 'pending', now.toISOString()).items.map((i) => (i.id === c.item.id ? { ...i, iris: { ...i.iris, notified: true } } : i)) }, result: null }
          : { plan: addNotes(setLaunchState(p, [c.item.id], 'missed', now.toISOString()), [{ area: c.item.area, dir: 'to_hub', kind: 'report', from: 'launcher', item: c.item.id, text: `No pude abrir la conversación para “${c.item.text}”: ${e.message}` }], now.toISOString()), result: null }));
      } catch (e2) { log(`tampoco pude guardar el estado de ${c.item.text}: ${e2.message}`); }
    }
  }
  return { opened, missed: missedIds, noDir: peek.noDir.map((i) => i.id) };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry-run');
  if (args[0] === '--viaje') mutatePlan(loadConfig(), (p) => ({ plan: note(p, args.slice(1)), result: null })).then(() => { console.log('Anotado en Viajes.'); process.exit(0); }).catch((e) => { console.error(e.message); process.exit(1); });
  else if (args.includes('--probar-viajes')) rehearse((file) => openTrips(file, loadAreas())).then(() => process.exit(0));
  else {
  const run = () => tick({ dry }).catch((e) => log(`error: ${e.message}`));
  if (args.includes('--watch')) { log('IRIS+ lanzador en marcha (Ctrl+C para parar)'); run(); setInterval(run, 30000); } else run().then(() => process.exit(0));
  }
}
