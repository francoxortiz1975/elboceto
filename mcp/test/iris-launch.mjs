import { findDue, launchPrompt, setLaunchState, isAutoStart } from '../../src/lib/irisLaunch.js';
import { addNotes } from '../../src/lib/iris.js';
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const at = (h, m) => new Date(2026, 10, 18, h, m);   // Wed 18 Nov 2026, local time
const blk = (id, extra) => ({ id, area: 'm', text: id, done: false, day: '2026-11-18', at: 21 * 60, dur: 60, iris: { launch: true, state: 'pending' }, ...extra });
let plan = { areas: [{ id: 'm', name: 'MediLyft', c: 3 }, { id: 'l', name: 'Loginet', c: 5 }], items: [blk('a'), blk('b', { area: 'l' }), { id: 'plain', area: 'm', text: 'x', done: false, day: '2026-11-18', at: 1260, dur: 60 }] };
plan = addNotes(plan, [{ area: 'm', kind: 'order', item: 'a', text: 'Hacer el botón de reagendar. Criterio: probado en rama.' }]);
const areas = { medilyft: '/Users/x/MEDILYFT', Loginet: '/Users/x/loginet-web' };
let r = findDue(plan, at(20, 59), areas); ok(!r.due.length && !r.missed.length, 'a minute before the block: nothing is due');
r = findDue(plan, at(21, 0), areas); ok(r.due.length === 2 && r.due.every((d) => d.dir), 'at the start time: both are due, each with its area folder (area names match case-insensitively)');
ok(findDue(plan, at(21, 40), areas).due.length === 2, 'a late pass inside the block still opens it (e.g. the Mac woke up late)');
r = findDue(plan, at(22, 0), areas); ok(!r.due.length && r.missed.length === 2, 'after the block ended without opening: missed, never opened late');
ok(!findDue(plan, at(21, 0), areas).due.some((d) => d.item.id === 'plain'), 'a block without the autostart mark is never opened');
r = findDue(plan, at(21, 0), { MediLyft: '/x' }); ok(r.due.length === 1 && r.noDir.length === 1 && r.noDir[0].id === 'b', 'an area with no folder is reported, not opened');
plan = { ...plan, items: plan.items.map((i) => (i.id === 'a' ? { ...i, done: true } : i)) };
ok(findDue(plan, at(21, 0), areas).due.length === 1, 'a block already done is not opened');
const after = setLaunchState(plan, ['b'], 'launched'); ok(after.items.find((i) => i.id === 'b').iris.state === 'launched' && findDue(after, at(21, 5), areas).due.length === 0, 'once launched it is not opened again');
ok(findDue({ ...plan, items: plan.items.map((i) => (i.id === 'b' ? { ...i, day: '2026-11-19' } : i)) }, at(21, 0), areas).due.length === 0, 'if the planner moved the block to another day, the start moves with it');
ok(findDue({ ...plan, items: [blk('c', { day: '2026-11-17' })] }, at(9, 0), areas).missed.length === 1, 'a block of a past day that never opened is marked missed');
const p = launchPrompt(addNotes({ ...plan, items: [blk('a')] }, [{ area: 'm', kind: 'order', item: 'a', text: 'Hacer el botón.' }]), blk('a'));
ok(/área MediLyft/.test(p) && /Hacer el botón/.test(p) && /21:00–22:00/.test(p) && /report_progress\(area="MediLyft", item_id="a"/.test(p) && /sin desplegar ni publicar/.test(p), 'the prompt names the area, carries the order, the time and how to report, and forbids deploying');
ok(isAutoStart(blk('z')) && !isAutoStart({ id: 'q' }), 'isAutoStart');
// ---- the link that opens the Claude desktop app ----
import { deepLink } from '../../src/lib/irisLaunch.js';
const url = deepLink('/Users/franco/Desktop/MEDILYFT/teledox', 'Hola: "x" & y\nlínea 2');
ok(url.startsWith('claude://code/new?folder=%2FUsers%2Ffranco%2FDesktop%2FMEDILYFT%2Fteledox&q='), 'the link targets a new Code session in the area folder');
const q = new URL(url).searchParams;
ok(q.get('folder') === '/Users/franco/Desktop/MEDILYFT/teledox' && q.get('q') === 'Hola: "x" & y\nlínea 2', 'folder and message survive the encoding (quotes, &, newlines, accents)');
const long = launchPrompt({ ...plan, items: [blk('a')], iris: { notes: [] } }, blk('a'));
const bigPlan = addNotes({ ...plan, items: [blk('a')] }, [{ area: 'm', kind: 'order', item: 'a', text: 'X'.repeat(4000) }]);
const cut = launchPrompt(bigPlan, blk('a'));
ok(cut.length < 2400 && /buzón de IRIS/.test(cut) && /report_progress/.test(cut), 'a very long order is cut to fit in a link; the rest stays in the inbox and the how-to-report line is kept');
ok(launchPrompt(bigPlan, blk('a'), { max: 5000 }).length > 2400, 'the cut is configurable');

// ---- orders finished without a report_progress ----
import { findFinished, markReported } from '../../src/lib/irisLaunch.js';
const fp = { ...plan, items: [blk('f1', { done: true, iris: { launch: true, state: 'launched' } }), blk('f2', { done: false, iris: { launch: true, state: 'launched' } }), blk('f3', { done: true, iris: { launch: true, state: 'launched', reported: true } }), blk('f4', { done: true, iris: { launch: true, state: 'pending' } })] };
ok(findFinished(fp).map((i) => i.id).join() === 'f1', 'finished = opened by IRIS+, now done, not yet reported (not-done, already-reported and never-opened ones are ignored)');
ok(findFinished(markReported(fp, ['f1'])).length === 0, 'once reported it is not reported again');
ok(/complete_item/.test(launchPrompt({ ...plan, items: [blk('a')] }, blk('a'))), 'the prompt tells the conversation what to do if it has no report_progress');

import { findCompanions, isNight } from '../../src/lib/irisLaunch.js';
const L = { findCompanions, isNight };
const bp2 = { items: [
  { id: 'a', area: 'm', day: '2026-11-20', at: 60, dur: 30, iris: { launch: true } },
  { id: 'b', area: 'm', day: '2026-11-20', at: 90, dur: 30, iris: { launch: true } },
  { id: 'c', area: 'm', day: '2026-11-20', at: 150, dur: 30, iris: { launch: true } },
  { id: 'd', area: 'm', day: '2026-11-20', at: 600, dur: 30, iris: { launch: true } },
  { id: 'e', area: 'x', day: '2026-11-20', at: 100, dur: 30, iris: { launch: true } },
  { id: 'f', area: 'm', day: '2026-11-20', at: 100, dur: 30, done: true, iris: { launch: true } }
] };
ok(L.findCompanions(bp2, bp2.items[0]).map((i) => i.id).join() === 'b,c', 'batch: next blocks of the same area within 3 h, in time order, max 3 in total');
ok(L.findCompanions(bp2, bp2.items[0], { max: 2 }).map((i) => i.id).join() === 'b', 'batch size is capped');
ok(L.findCompanions(bp2, bp2.items[0], { windowMin: 20 }).length === 0, 'blocks outside the window do not join');
ok(L.isNight(90) && L.isNight(22 * 60) && !L.isNight(10 * 60), 'night is 21:00-07:00');

import { completePastClasses } from '../../src/lib/areaPlan.js';
const cp = { items: [
  { id: 'im-g2:2026-11-20:08:30', day: '2026-11-20', at: 510, dur: 90, done: false },
  { id: 'im-g2:2026-11-20:12:00', day: '2026-11-20', at: 720, dur: 90, done: false },
  { id: 'im-g2:2026-11-19:08:30', day: '2026-11-19', at: 510, dur: 90, done: false },
  { id: 'ap_x', day: '2026-11-20', at: 60, dur: 30, done: false }
] };
const cn = completePastClasses(cp, new Date(2026, 10, 20, 12, 44));
ok(cn.items.map((i) => i.done).join() === 'true,false,true,false', 'classes that ended are done; one in progress and other blocks are not touched');
ok(completePastClasses(cn, new Date(2026, 10, 20, 12, 44)) === cn, 'nothing to change returns the same plan');

import { devStacks, addDevStack, addDevSlot, moveDevStack, removeDevItem } from '../../src/lib/devStacks.js';
let dp = { items: [{ id: 'z', area: 'm', text: 'otro', done: false, day: '2026-11-21', at: 'any' }] };
const a1 = addDevStack(dp, { area: 'm', name: 'Recordatorios', day: '2026-11-23' });
const a2 = addDevStack(a1.plan, { area: 'm', name: 'Login', day: '2026-11-22' });
ok(addDevStack(dp, { area: 'm', name: '  ' }).id === null, 'a stack needs a name');
ok(devStacks(a2.plan, 'm').map((s) => s.main.text).join() === 'Login,Recordatorios', 'stacks of an area come ordered by day; blocks that are not dev are ignored');
const s1 = addDevSlot(a2.plan, a1.id, 'check');
ok(devStacks(s1.plan, 'm').find((s) => s.id === a1.id).check.day === '2026-11-23' && addDevSlot(s1.plan, a1.id, 'check').id === null, 'plan / check pieces follow the feature day and are created once');
const mv = moveDevStack(s1.plan, a1.id, '2026-11-25');
ok(mv.items.filter((i) => i.dev && i.dev.s === a1.id).every((i) => i.day === '2026-11-25'), 'moving a stack moves all its pieces');
ok(removeDevItem(mv, a1.id).items.every((i) => !(i.dev && i.dev.s === a1.id)) && removeDevItem(mv, s1.id).items.length === mv.items.length - 1, 'removing the feature removes the stack; removing a piece removes only that piece');

import { migrateToDev, dropDev, detachDev, nudgeDevStack, setDevTime, setDevLaunch, devBrief } from '../../src/lib/devStacks.js';
const mp = { items: [
  { id: 'm1', area: 'm', text: 'A', done: false, day: '2026-11-23', at: 'any' },
  { id: 'm2', area: 'm', text: 'B', done: false, day: '2026-11-23', at: 'any', note: 'detalle' },
  { id: 'm3', area: 'm', text: 'ya hecha', done: true, day: '2025-01-01', at: 'any' },
  { id: 'r1', area: 'm', text: 'reel', done: false, day: '2026-11-23', at: 'any', reel: 'x' },
  { id: 'o1', area: 'other', text: 'otra área', done: false, day: '2026-11-23', at: 'any' }
] };
const mg = migrateToDev(mp, 'm');
ok(devStacks(mg, 'm').map((s) => s.id).join() === 'm1,m2' && migrateToDev(mg, 'm') === mg, 'import: open tasks of the area become stacks; very old done, generated and other-area ones do not; running it again changes nothing');
const dd = dropDev(mg, 'm2', 'm1', 'check');
ok(devStacks(dd.plan, 'm').length === 1 && devStacks(dd.plan, 'm')[0].check.id === 'm2', 'dropping a stack on an empty slot folds it into the other stack with that role');
ok(dropDev(dd.plan, 'm1', 'm1', 'plan').plan === dd.plan, 'a stack cannot be dropped on itself');
ok(detachDev(dd.plan, 'm2').items.find((i) => i.id === 'm2').dev.r === 'build', 'a piece can become its own stack again');
const nn = nudgeDevStack(mg, 'm2', -1);
ok(devStacks(nn, 'm').map((s) => s.id).join() === 'm2,m1' && nudgeDevStack(mg, 'm1', -1) === mg, 'stacks move up and down within their day; the first one cannot go higher');
ok(setDevLaunch(mg, 'm1', true) === mg, 'launching by itself needs a time');
const lt = setDevLaunch(setDevTime(mg, 'm2', 1290), 'm2', true);
ok(lt.items.find((i) => i.id === 'm2').iris.launch === true && lt.iris.notes.length === 1 && /detalle/.test(lt.iris.notes[0].text) && lt.iris.notes[0].kind === 'order' && lt.iris.notes[0].item === 'm2', 'turning the launch on marks the block and leaves the order (with the comments) in the area inbox');
ok(setDevLaunch(lt, 'm2', false).items.find((i) => i.id === 'm2').iris.launch === false, 'and it can be turned off');

import { needsReview, isValidated, toggleDevDone, setDevValid, stackSettled, reportOf } from '../../src/lib/devStacks.js';
const rp = { items: [
  { id: 'd1', area: 'm', text: 'hecha hoy', done: true, day: '2026-11-22', at: 'any' },
  { id: 'd2', area: 'm', text: 'hecha hace un mes y medio', done: true, day: '2026-10-01', at: 'any' },
  { id: 'd3', area: 'm', text: 'hecha hace 10 días', done: true, day: '2026-11-12', at: 'any' }
], iris: { notes: [{ id: 'n', item: 'd1', dir: 'to_hub', from: 'area', kind: 'report', text: 'LISTO: 2 usuarios demo' }, { id: 'l', item: 'd1', dir: 'to_hub', from: 'launcher', kind: 'report', text: 'aviso' }] } };
const rm = migrateToDev(rp, 'm', '2026-11-22');
ok(rm.items.find((i) => i.id === 'd1').dev.v === undefined && rm.items.find((i) => i.id === 'd3').dev.v === true && !rm.items.find((i) => i.id === 'd2').dev, 'import: done work from the last days waits for validation, older done work is already validated, very old is left out');
ok(needsReview(rm.items[0]) && !isValidated(rm.items[0]), 'a finished piece needs review');
const vv = setDevValid(rm, 'd1', true);
ok(isValidated(vv.items[0]) && stackSettled({ main: vv.items[0], plan: null, check: null }), 'once validated the stack settles (it leaves the default view)');
ok(needsReview(toggleDevDone(toggleDevDone(vv, 'd1'), 'd1').items[0]), 'finishing it again starts a new review');
ok(reportOf(rm, 'd1') === 'LISTO: 2 usuarios demo', 'the report shown is the area’s own, not the launcher’s notice');

import { setDevBatch } from '../../src/lib/devStacks.js';
const bb = { items: ['x', 'y', 'z'].map((id) => ({ id, area: 'm', text: id, done: false, day: '2026-11-30', at: 'any', dev: { s: id, r: 'build' } })) };
const bo = setDevBatch(bb, ['x', 'y', 'z'], { day: '2026-11-30', time: 600 });
ok(!bo.error && bo.plan.items.every((i) => i.iris.batch === bo.batch) && bo.plan.items.map((i) => i.at).join() === '600,660,720', 'a batch lines the features up one after another');
const lead = bo.plan.items[0];
ok(findCompanions(bo.plan, lead, { windowMin: 1, max: 2 }).map((i) => i.id).join() === 'y,z', 'a user batch ignores the night window and the size cap: every feature of the batch rides along');
ok(setDevBatch(bb, ['x'], { day: '2026-11-30', time: 600 }).error !== '' && setDevBatch(bb, ['x', 'y'], { day: 'later', time: 600 }).error !== '', 'a batch needs two features and an exact day and time');

import { unbatch } from '../../src/lib/devStacks.js';
const ub = unbatch(bo.plan, bo.batch);
ok(ub.items.every((i) => !i.iris.batch && i.iris.launch === true), 'undoing a batch keeps each feature launching on its own');

import { parseReport } from '../../src/lib/devStacks.js';
const sr = parseReport('RESUMEN: Botón rojo listo\nHECHO:\n- Cambié .btn-submit\n- Probé el hover\nVERIFICAR:\n1. Abre /login\n2. Mira el botón\nDECISIONES:\n- Dejé --primary igual\nPENDIENTE:\n- Nada\nRAMA: iris/boton · COMMIT: 93f8c16');
ok(sr.structured && sr.summary === 'Botón rojo listo' && sr.done.length === 2 && sr.verify.join() === 'Abre /login,Mira el botón' && sr.decisions.length === 1 && sr.branch === 'iris/boton' && sr.commit === '93f8c16', 'a report with sections is split into summary, done, verify steps, decisions, pending and branch/commit');
const fr = parseReport('LISTO bloque X. Rama local iris/demo-nova, commit 93f8c16 sobre main, sin push. QUÉ HACE: lista de servicios. Decisión que quedó para Franco: encender las variables. No pude leer las variables de Vercel porque me fue denegado.');
ok(!fr.structured && fr.branch === 'iris/demo-nova,' .replace(',', '') && fr.commit === '93f8c16' && fr.decisions.length === 1 && fr.pending.length === 1 && fr.done.length >= 1, 'a free-form report is split into sentences and sorted: decisions, things left undone, the rest as done; branch and commit are picked out');
ok(parseReport('').done.length === 0, 'an empty report parses to nothing');

import { batchStatus, addToBatch } from '../../src/lib/devStacks.js';
import { staleLaunched, markEnded } from '../../src/lib/irisLaunch.js';
const mk = (o) => ({ iris: { launch: true, state: 'launched', batch: 'b1', at: '2026-11-22T10:40:00Z', ...o.iris }, ...o, iris: { launch: true, state: 'launched', batch: 'b1', at: '2026-11-22T10:40:00Z', ...(o.iris || {}) } });
const st = (m) => ({ main: m });
ok(batchStatus([st(mk({ id: 'a', done: true })), st(mk({ id: 'b', done: false }))]).key === 'running', 'running while the other features are not finished and the run has not ended');
ok(batchStatus([st(mk({ id: 'a', done: true })), st(mk({ id: 'b', done: false, iris: { ended: 'x' } }))]).key === 'ended', 'the run ended with a feature left open: says so instead of "en marcha"');
ok(batchStatus([st(mk({ id: 'a', done: true })), st(mk({ id: 'b', done: true }))]).key === 'done' && batchStatus([st(mk({ id: 'a', iris: { state: 'pending' } }))]).key === 'pending', 'done and pending batches');
const sp = { items: [mk({ id: 'a', done: false }), mk({ id: 'b', done: true }), mk({ id: 'c', done: false, iris: { at: new Date().toISOString() } })] };
ok(staleLaunched(sp, Date.parse('2026-11-22T11:00:00Z')).map((i) => i.id).join() === 'a', 'only blocks launched a while ago and still open count as stale');
ok(markEnded(sp, ['a']).items[0].iris.ended && !markEnded(sp, ['a']).items[1].iris.ended, 'the end is stamped on the chosen blocks only');
const pb = { items: [
  { id: 'p1', area: 'm', text: 'P1', done: false, day: '2026-11-23', at: 600, dur: 60, dev: { s: 'p1', r: 'build' }, iris: { launch: true, state: 'pending', batch: 'bb' } },
  { id: 'p2', area: 'm', text: 'P2', done: false, day: '2026-11-23', at: 660, dur: 60, dev: { s: 'p2', r: 'build' }, iris: { launch: true, state: 'pending', batch: 'bb' } },
  { id: 'n1', area: 'm', text: 'N1', done: false, day: '2026-11-25', at: 'any', dev: { s: 'n1', r: 'build' } }
] };
const ab = addToBatch(pb, 'bb', ['n1']);
ok(!ab.error && ab.plan.items.find((i) => i.id === 'n1').at === 720 && ab.plan.items.find((i) => i.id === 'n1').day === '2026-11-23' && ab.plan.items.find((i) => i.id === 'n1').iris.batch === 'bb' && ab.plan.iris.notes.length === 1, 'adding to a pending batch puts the feature after the last one, same day, with its order');
const started = { items: pb.items.map((i) => (i.id === 'p1' ? { ...i, iris: { ...i.iris, state: 'launched' } } : i)) };
ok(addToBatch(started, 'bb', ['n1']).error.includes('ya empezó'), 'a batch that already started refuses new features');
ok(addToBatch({ items: [...pb.items, ...['x', 'y', 'z'].map((id) => ({ id, area: 'm', text: id, done: false, day: '2026-11-23', at: 'any', dev: { s: id, r: 'build' } }))] }, 'bb', ['n1', 'x', 'y', 'z']).error.includes('5'), 'a batch holds at most 5');

import { findByRef, assignCode, addModification, suggestModule, bulkAssign, nextFeatureCode, codeOf, parseCode, formatCode, setTag, migrateCodes, legacyCount, isLegacyCode } from '../../src/lib/devCodes.js';
const cp2 = { areas: [{ id: 'medilyft', name: 'MediLyft' }], items: [
  { id: 'k1', area: 'medilyft', text: 'Chat: flujo del bot', done: false, day: '2026-11-25', at: 'any', dev: { s: 'k1', r: 'build' } },
  { id: 'k2', area: 'medilyft', text: 'Agendamiento 1/3', done: false, day: '2026-11-24', at: 'any', dev: { s: 'k2', r: 'build' } },
  { id: 'k3', area: 'medilyft', text: 'Algo sin clasificar', done: false, day: '2026-11-24', at: 'any', dev: { s: 'k3', r: 'build' } },
  { id: 'k4', area: 'medilyft', text: 'Otro del bot de WhatsApp', done: false, day: '2026-11-26', at: 'any', dev: { s: 'k4', r: 'build' } }
] };
ok(formatCode('M', 12, 1) === 'M0012.1' && formatCode('M', 7) === 'M0007.1' && JSON.stringify(parseCode('M0012.3')) === JSON.stringify({ letter: 'M', order: 12, version: 3 }) && parseCode('MP006') === null && parseCode('M012.1') === null && isLegacyCode('MCB001.1') && isLegacyCode('MP006') && !isLegacyCode('M0012.1'), 'the code is letter + 4-digit order + .version; the old format is recognised apart');
const a1c = assignCode(cp2, 'k1', 'CB');
ok(a1c.code === 'M0001.1' && a1c.plan.items.find((i) => i.id === 'k1').dev.mod === 'CB' && assignCode(a1c.plan, 'k1', 'CB').error.includes('no cambian') && assignCode(cp2, 'k1', 'ZZ').error !== '', 'the first ticket is M0001.1, the product is only a tag, a code never changes and an unknown tag is refused');
const a2c = assignCode(a1c.plan, 'k4');
ok(a2c.code === 'M0002.1' && !a2c.plan.items.find((i) => i.id === 'k4').dev.mod && nextFeatureCode(a2c.plan, 'medilyft') === 'M0003.1', 'the order number runs across the whole area, whatever the product (and a tag is optional)');
const md = addModification(a2c.plan, 'm0001', 'Cambiar el saludo');
const md2 = addModification(md.plan, 'M0001.1', 'Otro ajuste');
ok(md.code === 'M0001.2' && md2.code === 'M0001.3' && addModification(md2.plan, 'M0001.2', 'Sobre otra versión').code === 'M0001.4', 'a modification is the next version of the same order (.2, .3, .4), even when asked from another version');
ok(md.plan.items.find((i) => i.id === md.id).dev.mod === 'CB', 'the new version keeps the product tag');
ok(addModification(cp2, 'k1', 'x').error.includes('código'), 'an order without a code cannot have versions');
ok(findByRef(md2.plan, 'M0001.3').id === md2.id && findByRef(md2.plan, 'm1.3').id === md2.id && findByRef(md2.plan, 'k2').id === 'k2', 'a stack is found by id, by code in any case, or in the short form (m1.3)');
ok(findByRef(md2.plan, 'M0001').id === md2.id && findByRef(md2.plan, 'M1').id === md2.id && findByRef(md2.plan, 'M0009') === null && findByRef(md2.plan, '') === null, 'an order without a version resolves to its latest version');
const st1 = setTag(md2.plan, 'k1', 'P');
ok(!st1.error && st1.plan.items.find((i) => i.id === 'k1').dev.mod === 'P' && st1.plan.items.find((i) => i.id === 'k1').dev.code === 'M0001.1' && setTag(st1.plan, 'k1', 'ZZ').error !== '' && !('mod' in setTag(st1.plan, 'k1', '').plan.items.find((i) => i.id === 'k1').dev), 'the tag changes any time without touching the code, and clears');
ok(suggestModule('Agendamiento 3/3: Mis citas', 'medilyft') === 'A' && suggestModule('Demo Nova: ensayo', 'medilyft') === 'D' && suggestModule('Adaptar métricas del panel de psicología', 'medilyft') === 'P' && suggestModule('Notificaciones a la psicóloga (WhatsApp)', 'medilyft') === 'P' && suggestModule('xyz', 'medilyft') === '', 'the product is guessed from the title');
const bk = bulkAssign(cp2, 'medilyft');
ok(bk.n === 4 && bk.left === 0 && codeOf(bk.plan.items.find((i) => i.id === 'k2')) === 'M0001.1' && codeOf(bk.plan.items.find((i) => i.id === 'k1')) === 'M0003.1' && !bk.plan.items.find((i) => i.id === 'k3').dev.mod && bk.plan.items.find((i) => i.id === 'k2').dev.mod === 'A', 'bulk assign codes every ticket in day order; the tag is the guessed one when there is one, otherwise none');

// ---- moving the old codes to the new scheme ----
const lg = (id, code, extra = {}) => ({ id, area: 'medilyft', text: id, done: true, day: '2026-11-20', at: 'any', dev: { s: id, r: 'build', code, ...extra } });
const old = { areas: [{ id: 'medilyft', name: 'MediLyft' }], items: [
  lg('a', 'MP006', { mod: 'P' }), lg('b', 'MCB001'), lg('c', 'MP006.1', { mod: 'P', parent: 'MP006' }), lg('d', 'MG003'), lg('e', 'MP010', { rev: 3 }), lg('f', 'MP010.1', { parent: 'MP010' }),
  { id: 'dep', area: 'medilyft', text: 'Subir a main', done: true, day: '2026-11-20', at: 'any' }, lg('fresh', 'M0020.1')
] };
ok(legacyCount(old, 'medilyft') === 6, 'six stacks still carry an old code');
const mgr = migrateCodes(old, 'medilyft');
const nc = (id) => mgr.plan.items.find((i) => i.id === id).dev;
ok(mgr.n === 6 && nc('a').code === 'M0021.1' && nc('c').code === 'M0021.2' && nc('b').code === 'M0022.1' && nc('d').code === 'M0023.1', 'old codes become orders in creation order, after the highest existing order; a feature and its modification share the order (.1, .2)');
ok(nc('e').code === 'M0024.3' && nc('f').code === 'M0024.4', 'a correction count (rev 3) is kept as the version and the next version stays above it');
ok(nc('a').legacy === 'MP006' && nc('b').legacy === 'MCB001' && nc('c').legacy === 'MP006.1', 'the old code is kept');
ok(nc('b').mod === 'CB' && nc('d').mod === undefined || nc('d').mod === 'G', 'the product letters of the old code become the tag (CB), and an existing tag is respected');
ok(nc('c').parent === 'M0021', 'a modification points at the new order');
ok(findByRef(mgr.plan, 'MP006').id === 'a' && findByRef(mgr.plan, 'MCB001').id === 'b' && findByRef(mgr.plan, 'mp006.1').id === 'c' && findByRef(mgr.plan, 'M0021.2').id === 'c', 'an old reference still finds its ticket');
ok(mgr.plan.items.find((i) => i.id === 'fresh').dev.code === 'M0020.1' && !mgr.plan.items.find((i) => i.id === 'dep').dev, 'new-style tickets and loose blocks are untouched');
ok(legacyCount(mgr.plan, 'medilyft') === 0 && migrateCodes(mgr.plan, 'medilyft').n === 0 && migrateCodes(mgr.plan, 'medilyft').plan === mgr.plan, 'migrating twice changes nothing');
ok(mgr.map.length === 6 && mgr.map[0][0] === 'MP006' && migrateCodes({ areas: [], items: [] }, 'x').n === 0, 'it reports the old to new map');

import { ticketStatus, launchNow, requestDeploy, applyDeploys, setNoDeploy, needsDeploy } from '../../src/lib/devStacks.js';
const lp = (m, extra = []) => ({ items: [{ id: 'f1', area: 'm', text: 'Feature', done: false, day: 'later', at: 'any', dev: { s: 'f1', r: 'build', code: 'MC001' }, ...m }, ...extra] });
const stOf = (p) => ({ id: 'f1', main: p.items[0] });
ok(ticketStatus(lp({}), stOf(lp({}))).key === 'pending' && ticketStatus(lp({}), stOf(lp({}))).action === 'schedule', 'a feature with no time is pending and offers to schedule');
const sc = lp({ day: '2026-11-25', at: 600, iris: { launch: true, state: 'pending' } });
ok(ticketStatus(sc, stOf(sc)).key === 'scheduled' && ticketStatus(sc, stOf(sc)).action === 'now', 'day + time + launch = scheduled, with a "launch now" action');
const rn = lp({ iris: { launch: true, state: 'launched' } });
ok(ticketStatus(rn, stOf(rn)).key === 'running', 'launched and open = running');
const dn = lp({ done: true, iris: { launch: true, state: 'launched' } });
ok(ticketStatus(dn, stOf(dn)).key === 'done' && ticketStatus(dn, stOf(dn)).action === 'validate', 'done waits for validation');
const vl = lp({ done: true, iris: { launch: true, state: 'launched' }, dev: { s: 'f1', r: 'build', code: 'MC001', v: true } });
ok(ticketStatus(vl, stOf(vl)).action === 'deploy' && needsDeploy(vl.items[0]) && !stackSettled({ main: vl.items[0] }), 'validated work that IRIS built still needs to reach main, so it does not leave the view');
ok(stackSettled({ main: setNoDeploy(vl, 'f1').items[0] }), 'marking "sin deploy" settles it');
const manual = lp({ done: true, dev: { s: 'f1', r: 'build', v: true } });
ok(!needsDeploy(manual.items[0]) && stackSettled({ main: manual.items[0] }), 'work IRIS never ran (no branch) never asks for a deploy');
ok(requestDeploy(dn, 'f1').error.includes('validado'), 'only validated work can be pushed to main');
const rd = requestDeploy(vl, 'f1', new Date(2026, 10, 22, 14, 5));
const di = rd.plan.items.find((i) => i.deploy);
ok(!rd.error && di.at === 845 && di.day === '2026-11-22' && di.iris.deploy === true && di.iris.launch === true && /iris\/MC001-/.test(rd.plan.iris.notes[0].text) && /--force|force/.test(rd.plan.iris.notes[0].text), 'asking for a deploy creates a block that starts now and leaves the exact steps (branch by code, no force)');
ok(requestDeploy(rd.plan, 'f1').error.includes('Ya se está'), 'a second request while one is running is refused');
ok(ticketStatus(rd.plan, { id: 'f1', main: rd.plan.items[0] }).key === 'deploying', 'while the block runs the status is "subiendo a main"');
const fin = { ...rd.plan, items: rd.plan.items.map((i) => (i.deploy ? { ...i, done: true } : i)) };
const ap = applyDeploys(fin, '2026-11-22T14:30:00Z');
ok(ap.items[0].dev.deployed === '2026-11-22T14:30:00Z' && applyDeploys(ap) === ap && ticketStatus(ap, { id: 'f1', main: ap.items[0] }).key === 'deployed' && stackSettled({ main: ap.items[0] }), 'a finished deploy block marks the feature as deployed and it settles');
const failed = { ...rd.plan, items: rd.plan.items.map((i) => (i.deploy ? { ...i, iris: { ...i.iris, state: 'launched', ended: 'x' } } : i)) };
ok(ticketStatus(failed, { id: 'f1', main: failed.items[0] }).action === 'retry' && !requestDeploy(failed, 'f1').error, 'a deploy run that ended without finishing offers a retry');
const ln = launchNow(lp({}), 'f1', new Date(2026, 10, 22, 9, 30));
ok(ln.items[0].at === 570 && ln.items[0].day === '2026-11-22' && ln.items[0].iris.launch === true, 'launch now = today at this minute');

import { stackVisible } from '../../src/lib/devStacks.js';
const vv1 = lp({ done: true, iris: { launch: true, state: 'launched' }, dev: { s: 'f1', r: 'build', code: 'MC001', v: true } });
const sv = { id: 'f1', main: vv1.items[0] };
ok(!stackVisible(vv1, sv, 'work') && stackVisible(vv1, sv, 'deploy') && stackVisible(vv1, sv, 'all'), 'validated work: hidden in the default view, listed under "por subir a main", shown in "todo"');
const dpl = { ...vv1, items: [{ ...vv1.items[0], dev: { ...vv1.items[0].dev, deployed: 'x' } }] };
ok(!stackVisible(dpl, { id: 'f1', main: dpl.items[0] }, 'work') && !stackVisible(dpl, { id: 'f1', main: dpl.items[0] }, 'deploy') && stackVisible(dpl, { id: 'f1', main: dpl.items[0] }, 'all'), 'deployed work is only in "todo"');
const pend = lp({});
ok(stackVisible(pend, { id: 'f1', main: pend.items[0] }, 'work') && !stackVisible(pend, { id: 'f1', main: pend.items[0] }, 'deploy'), 'open work is in the default view only');
const pushing = requestDeploy(vv1, 'f1', new Date(2026, 10, 22, 14, 5)).plan;
ok(stackVisible(pushing, { id: 'f1', main: pushing.items[0] }, 'work') && stackVisible(pushing, { id: 'f1', main: pushing.items[0] }, 'deploy'), 'a push in progress shows in both working views');

import { validateAndDeploy } from '../../src/lib/devStacks.js';
const vd = validateAndDeploy(dn, 'f1', new Date(2026, 10, 22, 14, 5));
ok(!vd.error && vd.plan.items[0].dev.v === true && vd.plan.items.some((i) => i.deploy && i.iris.deploy), 'one click validates and starts the push to main for work IRIS built');
const mv2 = validateAndDeploy(manual, 'f1');
ok(!mv2.error && !mv2.plan.items.some((i) => i.deploy), 'work with no branch is only validated, nothing is pushed');

const ms = lp({ day: '2026-11-27', at: 660, iris: { launch: true, state: 'missed' } });
ok(ticketStatus(ms, { id: 'f1', main: ms.items[0] }).key === 'missed' && ticketStatus(ms, { id: 'f1', main: ms.items[0] }).action === 'schedule', 'a block that was never opened shows as lost, with "agendar" to try again');

import { arrivedAt, finishedAt, scheduledISO, ticketTimeline } from '../../src/lib/devStacks.js';
const tp = { items: [{ id: 't1', area: 'm', text: 'T', done: true, day: '2026-11-22', at: 570, iris: { launch: true, state: 'launched', at: '2026-11-22T09:37:00Z', ended: '2026-11-22T10:50:00Z' }, dev: { s: 't1', r: 'build', v: true, vAt: '2026-11-22T12:05:00Z', created: '2026-11-20T10:00:00Z', deployed: '2026-11-22T15:20:00Z' } }],
  iris: { notes: [{ id: 'n1', item: 't1', dir: 'to_hub', from: 'area', kind: 'report', t: '2026-11-22T10:42:00Z', text: 'LISTO' }, { id: 'n2', item: 't1', dir: 'to_area', kind: 'order', t: '2026-11-20T09:00:00Z', text: 'o' }] } };
const tst = { id: 't1', main: tp.items[0] };
ok(scheduledISO(tp.items[0]) === '2026-11-22T09:30' && scheduledISO({ day: 'later', at: 'any' }) === '' && scheduledISO({ day: '2026-11-22', at: 'any' }) === '2026-11-22', 'the scheduled time is the block day and hour (date only without hour, nothing without an exact day)');
ok(arrivedAt(tp, tst) === '2026-11-20T10:00:00Z' && arrivedAt(tp, { id: 't1', main: { ...tp.items[0], dev: { s: 't1', r: 'build' } } }) === '2026-11-20T09:00:00Z', 'arrival: stamped on creation, else the first order note');
ok(finishedAt(tp, tst) === '2026-11-22T10:42:00Z', 'finish: the area\'s own report time when it was not stamped');
const tl = ticketTimeline(tp, tst);
ok(tl.map((x) => x.key).join() === 'arrived,scheduled,launched,finished,validated,main' && tl.every((x) => x.done) && tl[4].at === '2026-11-22T12:05:00Z' && tl[5].at === '2026-11-22T15:20:00Z', 'the timeline has the six steps with their dates');
const tp2 = { items: [{ id: 't2', area: 'm', text: 'T2', done: false, day: '2026-11-25', at: 600, iris: { launch: true, state: 'pending' }, dev: { s: 't2', r: 'build', created: '2026-11-21T08:00:00Z' } }] };
const tl2 = ticketTimeline(tp2, { id: 't2', main: tp2.items[0] });
ok(tl2[1].planned && tl2[1].at === '2026-11-25T10:00' && !tl2[2].done && !tl2[3].done, 'a scheduled ticket shows its planned time and the later steps pending');
const nv = setDevValid({ items: [{ ...tp.items[0], dev: { s: 't1', r: 'build' } }] }, 't1', true);
ok(nv.items[0].dev.vAt && toggleDevDone(toggleDevDone({ items: [{ id: 'q', area: 'm', done: false, dev: { s: 'q', r: 'build' } }] }, 'q'), 'q').items[0].dev.doneAt === undefined, 'validating stamps the date; reopening clears the finish date');

import { fmtWhen, whenOptions, scheduleStack, requestCorrection } from '../../src/lib/devStacks.js';
const NW = new Date(2026, 10, 23, 14, 0); // lunes 23 nov 2026
ok(fmtWhen('2026-11-23T22:00', NW) === '22:00', 'today shows only the time');
ok(fmtWhen('2026-11-24T22:00', NW) === 'Mañana · 22:00' && fmtWhen('2026-11-22T08:30', NW) === 'Ayer · 08:30', 'tomorrow and yesterday are named');
ok(fmtWhen('2026-11-25T10:00', NW) === 'mié. 25 · 10:00' && fmtWhen('2026-11-28', NW) === 'sáb. 28', 'within the week: weekday and day number (date only when there is no time)');
ok(fmtWhen('2026-12-03T09:00', NW) === '3 dic · 09:00' && fmtWhen('2027-01-05T09:00', NW) === '5 ene 2027 · 09:00' && fmtWhen('', NW) === '', 'further away: day and month (and year when it differs)');
ok(whenOptions(NW).map((o) => o.key).join() === 'now,tonight,tm-am,tm-pm' && whenOptions(new Date(2026, 10, 23, 22, 30)).map((o) => o.key).join() === 'now,tm-am,tm-pm', 'quick times: tonight is offered only while it is still ahead');
const sc2 = scheduleStack({ items: [{ id: 'w', area: 'm', text: 'W', done: false, day: 'later', at: 'any', dev: { s: 'w', r: 'build' } }] }, 'w', { day: '2026-11-24', at: 540 }, NW);
ok(sc2.items[0].day === '2026-11-24' && sc2.items[0].at === 540 && sc2.items[0].iris.launch === true, 'scheduling puts the ticket on the launcher calendar');
const corrP = { items: [{ id: 'c1', area: 'm', text: 'Feature', done: true, day: '2026-11-22', at: 600, iris: { launch: true, state: 'launched', ended: 'x' }, dev: { s: 'c1', r: 'build', code: 'MC001', v: true, vAt: 'y', doneAt: 'z', deployed: 'd' } }], iris: { notes: [{ id: 'r', item: 'c1', dir: 'to_hub', from: 'area', kind: 'report', t: '2026-11-22T10:00:00Z', text: 'RESUMEN: Hecho el flujo\nRAMA: iris/MC001-flujo · COMMIT: abc1234' }] } };
const cr = requestCorrection(corrP, 'c1', { text: 'El botón debe ser azul', day: '2026-11-24', at: 540 }, NW);
const c1 = cr.plan.items[0];
ok(!cr.error && cr.rev === 2 && c1.done === false && !c1.dev.v && !c1.dev.deployed && c1.dev.revisions.length === 1 && c1.day === '2026-11-24' && c1.at === 540 && c1.iris.state === 'pending', 'a correction reopens the ticket as v2, clears its validation and schedules it');
const corrN = cr.plan.iris.notes.filter((n) => n.kind === 'order' && n.item === 'c1').pop();
ok(/CORRECCIÓN v2 de MC001/.test(corrN.text) && /azul/.test(corrN.text) && /iris\/MC001-flujo/.test(corrN.text) && /MISMA rama/.test(corrN.text), 'the order carries the comment, the previous summary and the branch to keep working on');
ok(requestCorrection(corrP, 'c1', { text: '  ', day: '2026-11-24', at: 540 }, NW).error !== '' && requestCorrection(corrP, 'c1', { text: 'x' }, NW).error !== '' && requestCorrection(cr.plan, 'c1', { text: 'otra', day: '2026-11-25', at: 'now' }, NW).rev === 3, 'a correction needs a comment and a time; the next one is v3');

import { parseDecision, decisionsBrief } from '../../src/lib/devStacks.js';
import { mdPathsIn, filesOf } from '../../src/lib/devFiles.js';
const dq = parseDecision('¿Qué texto usar en el saludo? | A) Hola y nombre | B) Solo Hola | C) Sin saludo | RECOMIENDO: B');
ok(dq.q === '¿Qué texto usar en el saludo?' && dq.options.length === 3 && dq.options[1].text === 'Solo Hola' && dq.rec === 'B', 'a decision line becomes a question with its options and the recommended one');
ok(parseDecision('Decidir cómo se ve el backlog').options.length === 0 && parseDecision('¿X? | A) uno | RECOMIENDO: Z').rec === '', 'a decision without options is an open question; an unknown recommendation is ignored');
const rp2 = parseReport('RESUMEN: Listo\nDECISIONES:\n- ¿Color? | A) Rojo | B) Azul | RECOMIENDO: A\n- ¿Texto del botón?\nPENDIENTE:\n- Nada');
ok(rp2.decisionQs.length === 2 && rp2.decisionQs[0].rec === 'A' && rp2.decisionQs[1].options.length === 0, 'structured reports expose their decisions as questions');
const brief = decisionsBrief(rp2.decisionQs, [{ opt: 'B' }, { opt: 'otra', text: 'Guardar cambios' }], 'Gracias');
ok(/CAMBIOS A TUS DECISIONES/.test(brief) && /1\. ¿Color\?\n   Elegiste A\) Rojo\. Cámbialo a: B\) Azul/.test(brief) && /2\. ¿Texto del botón\?\n   Cámbialo a: Guardar cambios/.test(brief) && /Comentario: Gracias/.test(brief), 'only the changes go back: what the agent chose, and what the user wants instead');
ok(!/¿Color\?/.test(decisionsBrief(rp2.decisionQs, [{ opt: 'A' }, { opt: 'otra', text: 'Otra' }])) && /SIN CAMBIOS/.test(decisionsBrief(rp2.decisionQs, [{ opt: 'A' }, {}])), 'a decision the user keeps is not sent again; if nothing changes there is nothing to send');
const dcq = parseDecision('¿Modelo? | A) El actual | B) Otro | RECOMIENDO: A | ELEGIDA: A');
ok(dcq.chosen === 'A' && dcq.rec === 'A' && parseDecision('¿X? | A) uno | B) dos | RECOMIENDO: B').chosen === 'B' && parseDecision('¿X? | A) uno | B) dos | RECOMIENDO: B | ELEGIDA: A').chosen === 'A', 'the chosen option is what the agent says it implemented; it defaults to the recommended one');
ok(mdPathsIn('Guion en docs/entregables/guion-demo-nova.md y nota README.md. Ver https://x.com/a.md y ../fuera/x.md').join() === 'docs/entregables/guion-demo-nova.md,README.md', 'markdown paths are found; URLs and parent folders are not');
ok(filesOf({ devFiles: { a: [{ path: 'x.md' }] } }, 'a').length === 1 && filesOf({}, 'a').length === 0, 'files of an item');

import { parseMarkdown, parseInline } from '../../src/lib/mdParse.js';
const mdb = parseMarkdown('# Guion\n\nTexto con **negrita**, `código` y [enlace](https://a.com) o [malo](javascript:alert(1)).\n\n## Escena\n\n| Escribe | El bot responde |\n|---|---|\n| `hola` | Saluda |\n| **Sí** | Lista |\n\n- uno\n- dos\n  - sub\n\n1. a\n2. b\n\n> nota\n\n---\n\n```js\nx = 1\n```');
ok(mdb[0].t === 'h' && mdb[0].n === 1 && mdb[2].t === 'h' && mdb[2].n === 2, 'headings are read with their level');
ok(mdb[1].c.some((n) => n.t === 'b') && mdb[1].c.some((n) => n.t === 'code') && mdb[1].c.some((n) => n.t === 'a' && n.href === 'https://a.com') && !mdb[1].c.some((n) => n.t === 'a' && /javascript/.test(n.href)), 'inline bold, code and links; a javascript: link is kept as plain text');
const mtb = mdb.find((b) => b.t === 'table');
ok(mtb && mtb.head.length === 2 && mtb.rows.length === 2 && mtb.rows[1][0][0].t === 'b', 'tables keep their header, rows and the formatting inside cells');
const mls = mdb.filter((b) => b.t === 'list');
ok(mls.length === 2 && !mls[0].ordered && mls[0].items.length === 2 && mls[0].items[1].sub.length === 1 && mls[1].ordered, 'lists: bullets with one nested level, and numbered');
ok(mdb.some((b) => b.t === 'quote') && mdb.some((b) => b.t === 'hr') && mdb.some((b) => b.t === 'code' && b.v === 'x = 1'), 'quotes, rules and fenced code');
ok(parseInline('<script>alert(1)</script>').every((n) => n.t === 'text'), 'raw HTML in a file stays text: nothing is ever rendered as markup');

const qp = (extra) => ({ areas: [{ id: 'm', name: 'MediLyft' }], items: [{ id: 'q1', area: 'm', text: 'Q', done: false, day: '2026-11-23', at: 1380, dur: 30, iris: { launch: true, state: 'pending', ...extra } }] });
const lateNow = new Date(2026, 10, 24, 0, 40);
ok(findDue(qp({}), lateNow, { MediLyft: '/d' }).missed.length === 1, 'a block that never became due and whose slot is over is missed');
const qd = findDue(qp({ notified: true }), lateNow, { MediLyft: '/d' });
ok(qd.missed.length === 0 && qd.due.length === 1, 'a block that was already waiting in the queue keeps its place after its slot passes');
ok(findDue(qp({ notified: true }), new Date(2026, 10, 26, 9, 0), { MediLyft: '/d' }).missed.length === 1, 'but not for ever: after a day it is missed');

import { newsAt, needsMe, isUnread, markSeen, alertsDue, markAlerted } from '../../src/lib/devStacks.js';
const NOWMS = Date.parse('2026-11-23T23:00:00Z');
const np = (dev, iris, notes = []) => ({ items: [{ id: 'n1', area: 'm', text: 'Ticket', done: true, day: '2026-11-23', at: 600, dev: { s: 'n1', r: 'build', code: 'MC001', ...dev }, iris: { launch: true, state: 'launched', ...iris } }], iris: { notes } });
const nst = (p) => ({ id: 'n1', main: p.items[0] });
const fresh = np({ doneAt: '2026-11-23T22:50:00Z' }, { ended: '2026-11-23T22:40:00Z' });
ok(newsAt(fresh, nst(fresh)) === '2026-11-23T22:50:00Z', 'the news time is the latest event: report, finish, end of run, validation…');
const rpn = np({}, {}, [{ id: 'r', item: 'n1', dir: 'to_hub', from: 'area', kind: 'report', t: '2026-11-23T22:55:00Z', text: 'x' }, { id: 'l', item: 'n1', dir: 'to_hub', from: 'launcher', kind: 'report', t: '2026-11-23T22:59:00Z', text: 'aviso' }]);
ok(newsAt(rpn, nst(rpn)) === '2026-11-23T22:55:00Z', 'the launcher\'s own notices are not news');
ok(isUnread(fresh, nst(fresh), NOWMS) && !isUnread(markSeen(fresh, 'n1', '2026-11-23T22:58:00Z'), nst(markSeen(fresh, 'n1', '2026-11-23T22:58:00Z')), NOWMS), 'news is unread until the user opens the ticket (seen after the news)');
ok(!isUnread(np({ doneAt: '2026-11-10T10:00:00Z' }, {}), nst(np({ doneAt: '2026-11-10T10:00:00Z' }, {})), NOWMS) && !isUnread(np({}, {}), nst(np({}, {})), NOWMS), 'old news and tickets without news are not unread');
ok(needsMe(fresh, nst(fresh)) && !needsMe(np({ doneAt: 'x', v: true, deployed: 'd' }, {}), nst(np({ doneAt: 'x', v: true, deployed: 'd' }, {}))), 'waiting for review needs the user; a ticket in main does not');
const al = alertsDue(fresh, NOWMS);
ok(al.notify.length === 1 && al.notify[0].code === 'MC001' && /revisión/.test(al.notify[0].why) && al.silent.length === 0, 'fresh news that needs an answer is notified');
const al2 = alertsDue(markAlerted(fresh, al.notify), NOWMS);
ok(al2.notify.length === 0 && al2.silent.length === 0, 'once alerted it is not notified again');
ok(alertsDue(np({ doneAt: '2026-11-23T10:00:00Z' }, {}), NOWMS).notify.length === 0 && alertsDue(np({ doneAt: '2026-11-23T10:00:00Z' }, {}), NOWMS).silent.length === 1, 'old news is marked silently, not notified');
ok(alertsDue(markSeen(fresh, 'n1', '2026-11-23T22:58:00Z'), NOWMS).notify.length === 0, 'what the user already read is not notified');

const qd2 = requestDeploy({ items: [{ id: 'k', area: 'm', text: 'K', done: true, day: '2026-11-22', at: 600, dev: { s: 'k', r: 'build', code: 'MC001', v: true }, iris: { launch: true, state: 'launched' } }] }, 'k', new Date(2026, 10, 23, 23, 36)).plan;
ok(ticketStatus(qd2, { id: 'k', main: qd2.items[0] }).label === 'En cola para subir a main', 'a push to main that has not started shows as queued, not as running');
const run2 = { ...qd2, items: qd2.items.map((i) => (i.deploy ? { ...i, iris: { ...i.iris, state: 'launched' } } : i)) };
ok(ticketStatus(run2, { id: 'k', main: run2.items[0] }).label === 'Subiendo a main', 'once it starts it says it is going up');
const qs3 = lp({ day: '2026-11-25', at: 600, iris: { launch: true, state: 'pending', notified: true } });
ok(ticketStatus(qs3, { id: 'f1', main: qs3.items[0] }).label === 'En cola', 'a scheduled block waiting for a busy conversation shows as queued');

import { queueOrder } from '../../src/lib/devStacks.js';
const qplan = { areas: [{ id: 'm', name: 'MediLyft' }], items: [
  { id: 'a', area: 'm', text: 'A', done: false, day: '2026-11-23', at: 1380, dur: 30, iris: { launch: true, state: 'pending', notified: true } },
  { id: 'b', area: 'm', text: 'B', done: false, day: '2026-11-23', at: 1300, dur: 30, iris: { launch: true, state: 'pending', notified: true } },
  { id: 'd', area: 'm', text: 'Subir', done: false, day: '2026-11-23', at: 1390, dur: 30, deploy: { stack: 'a' }, iris: { launch: true, state: 'pending', notified: true, deploy: true } },
  { id: 'r', area: 'm', text: 'R', done: false, day: '2026-11-23', at: 1200, dur: 30, iris: { launch: true, state: 'launched' } },
  { id: 'f', area: 'm', text: 'F', done: false, day: '2026-11-25', at: 600, dur: 30, iris: { launch: true, state: 'pending' } }
] };
const qo = queueOrder(qplan, new Date(2026, 10, 24, 0, 5));
ok(qo.queue.join() === 'd,b,a' && qo.running.join() === 'r', 'the queue is: pushes to main first, then the earliest request; a block that is running is listed apart; future blocks are not in it');

import { overdueItems } from '../../src/lib/scheduler/overdue.js';
const odp = { items: [
  { id: 'o1', area: 'm', text: 'normal', done: false, day: '2026-11-23', at: 600 },
  { id: 'o2', area: 'm', text: 'running', done: false, day: '2026-11-23', at: 600, iris: { launch: true, state: 'launched' } },
  { id: 'o3', area: 'm', text: 'queued', done: false, day: '2026-11-23', at: 600, iris: { launch: true, state: 'pending', notified: true } },
  { id: 'o4', area: 'm', text: 'deploy', done: false, day: '2026-11-23', at: 600, deploy: { stack: 'x' }, iris: { launch: true, state: 'pending' } },
  { id: 'o5', area: 'm', text: 'never ran', done: false, day: '2026-11-23', at: 600, iris: { launch: true, state: 'pending' } }
] };
ok(overdueItems(odp, '2026-11-24').map((i) => i.id).join() === 'o1,o5', 'the nightly rollover leaves alone what IRIS+ is running or has queued, and push-to-main blocks');

import { closeWithoutDeploy } from '../../src/lib/devStacks.js';
const cwp = requestDeploy({ items: [{ id: 'k2', area: 'm', text: 'K2', done: true, day: '2026-11-22', at: 600, dev: { s: 'k2', r: 'build', code: 'MC001', v: true }, iris: { launch: true, state: 'launched' } }] }, 'k2', new Date(2026, 10, 23, 23, 36)).plan;
const failed2 = { ...cwp, items: cwp.items.map((i) => (i.deploy ? { ...i, iris: { ...i.iris, state: 'launched', ended: 'x' } } : i)) };
ok(ticketStatus(failed2, { id: 'k2', main: failed2.items[0] }).key === 'deployfail', 'a push that ended unfinished is an error');
const closed = closeWithoutDeploy(failed2, 'k2', '2026-11-24T00:30:00Z');
const cst = ticketStatus(closed, { id: 'k2', main: closed.items[0] });
ok(cst.tone === 'green' && cst.label === 'Cerrado' && closed.items.find((i) => i.deploy).iris.launch === false && closed.items.find((i) => i.deploy).deploy.failed === true, '"solo cerrar" turns the error into a closed ticket and drops the push');
ok(closed.items.filter((i) => i.deploy && !i.done).length === 0, 'a cancelled push does not stay as an open task');
const retried = requestDeploy(failed2, 'k2');
ok(retried.plan.items.filter((i) => i.deploy && !i.done).length === 1, 'asking again leaves only the new push open');
const closedQ = closeWithoutDeploy(cwp, 'k2');
ok(ticketStatus(closedQ, { id: 'k2', main: closedQ.items[0] }).tone === 'green' && queueOrder({ ...closedQ, areas: [{ id: 'm', name: 'MediLyft' }] }, new Date(2026, 10, 24, 0, 10)).queue.length === 0, 'a queued push that is cancelled leaves the queue and never launches');
const closedOpen = closeWithoutDeploy({ items: [{ id: 'w', area: 'm', text: 'W', done: false, day: '2026-11-23', at: 600, dev: { s: 'w', r: 'build' }, iris: { launch: true, state: 'launched', ended: 'x' } }] }, 'w');
ok(closedOpen.items[0].done === true && closedOpen.items[0].dev.nodeploy === true, 'closing an open ticket also marks it done');

import { briefFor, defaultPrompt, promptFor, isEdited, setLaunchPrompt, approxTokens } from '../../src/lib/irisPrompt.js';
const ip = { areas: [{ id: 'm', name: 'MediLyft' }], items: [
  { id: 'p1', area: 'm', text: 'Flujo del bot', note: 'Cambiar el saludo', done: false, day: '2026-11-25', at: 600, dev: { s: 'p1', r: 'build', code: 'MC001' }, iris: { launch: true, state: 'pending' } },
  { id: 'p2', area: 'm', text: 'Otro', done: false, day: '2026-11-25', at: 660, dev: { s: 'p2', r: 'build', code: 'MC002' }, iris: { launch: true, state: 'pending', batch: 'b1' } },
  { id: 'p3', area: 'm', text: 'Tercero', done: false, day: '2026-11-25', at: 720, dev: { s: 'p3', r: 'build', code: 'MC003' }, iris: { launch: true, state: 'pending', batch: 'b1' } }
], iris: { notes: [] } };
const d1 = defaultPrompt(ip, [ip.items[0]], 'MediLyft');
ok(/Encargo automático/.test(d1) && /No consultes el calendario/.test(d1) && /\[MC001\] "Flujo del bot"/.test(d1) && /Cambiar el saludo/.test(d1) && /item_id="p1"/.test(d1) && /Sin push, sin deploy/.test(d1), 'the message states it is automatic, forbids checking the calendar, carries the ticket and its comments, and the rules');
ok(!/pide confirmación/i.test(d1) && !/buzón/i.test(d1), 'no asking for confirmation (nobody is there) and no pointing to the inbox: the task is inside the message');
const d3 = defaultPrompt(ip, [ip.items[1], ip.items[2]], 'MediLyft');
ok(/Son 2 encargos/.test(d3) && d3.indexOf('MC002') < d3.indexOf('MC003') && /item_id="p2"/.test(d3) && /item_id="p3"/.test(d3), 'a batch lists every task in order, each with its item id');
const edited = setLaunchPrompt(ip, 'p1', 'Haz solo X.', d1);
ok(isEdited(edited.items[0]) && promptFor(edited, [edited.items[0]], 'MediLyft') === 'Haz solo X.' && !isEdited(setLaunchPrompt(edited, 'p1', '', d1).items[0]) && !isEdited(setLaunchPrompt(ip, 'p1', d1, d1).items[0]), 'an edited message is what gets sent; empty or equal to the default restores it');
const cp3 = { ...ip, items: [{ ...ip.items[0], dev: { ...ip.items[0].dev, rev: 2 } }, ...ip.items.slice(1)], iris: { notes: [{ id: 'c', item: 'p1', kind: 'order', dir: 'to_area', t: '2026-11-24T10:00:00Z', text: 'CORRECCIÓN v2 de MC001: Flujo\n\nHaz el botón azul' }] } };
ok(/Haz el botón azul/.test(briefFor(cp3, cp3.items[0])) && /Cambiar el saludo/.test(briefFor(ip, ip.items[0])), 'a correction sends its saved order; a plain ticket sends its current text and comments');
const dep = { ...ip, items: [{ id: 'd1', area: 'm', text: 'Subir MC001 a main', done: false, day: '2026-11-24', at: 0, deploy: { stack: 'p1' }, iris: { launch: true, state: 'pending', deploy: true } }], iris: { notes: [{ id: 'dn', item: 'd1', kind: 'order', dir: 'to_area', t: 'x', text: 'SUBIR A MAIN: pasos' }] } };
ok(/SÍ puede hacer git merge y push a main/.test(defaultPrompt(dep, [dep.items[0]], 'MediLyft')) && /SUBIR A MAIN: pasos/.test(defaultPrompt(dep, [dep.items[0]], 'MediLyft')), 'a push-to-main message says this run may push, and carries the steps');
ok(approxTokens('x'.repeat(400)) === 100, 'a rough token count');

import { docPathsIn, kindOf as kindOfFile } from '../../src/lib/devFiles.js';
ok(docPathsIn('Examen en docs/entregables/examen-demo-anonimo/examen-demo-anonimo.pdf y la captura x/captura.png; guion docs/g.md, datos a.csv. Ver https://x.com/a.pdf').join() === 'docs/entregables/examen-demo-anonimo/examen-demo-anonimo.pdf,x/captura.png,docs/g.md,a.csv', 'PDFs, images, documents and data files named in a report are found; URLs are not');
ok(kindOfFile('a/x.pdf') === 'pdf' && kindOfFile('x.PNG') === 'image' && kindOfFile('x.md') === 'markdown' && kindOfFile('x.csv') === 'text', 'each file is shown by its kind');

const buried = { areas: [{ id: 'm', name: 'MediLyft' }], items: [{ id: 'bt', area: 'm', text: 'Demo Nova', note: 'Original', done: false, day: '2026-11-24', at: 600, dev: { s: 'bt', r: 'build', code: 'MD004', rev: 2 }, iris: { launch: true, state: 'pending' } }], iris: { notes: [
  { id: 'a', item: 'bt', kind: 'order', dir: 'to_area', t: '2026-11-23T22:33:11Z', text: 'Ticket MD004. generico' },
  { id: 'b', item: 'bt', kind: 'order', dir: 'to_area', t: '2026-11-23T22:33:11Z', text: 'CORRECCIÓN v2 de MD004: Demo\n\nLo que Franco pide corregir:\nCambiar la escena 4' },
  { id: 'c', item: 'bt', kind: 'order', dir: 'to_area', t: '2026-11-23T22:33:20Z', text: 'Ticket MD004. generico otra vez (se reagendó)' }
] } };
ok(/Cambiar la escena 4/.test(briefFor(buried, buried.items[0])) && /Cambiar la escena 4/.test(defaultPrompt(buried, [buried.items[0]], 'MediLyft')), 'a later generic order (made when the block is scheduled again) no longer buries the correction');
const v3 = { ...buried, items: [{ ...buried.items[0], dev: { ...buried.items[0].dev, rev: 3 } }] };
ok(!/Cambiar la escena 4/.test(briefFor(v3, v3.items[0])), 'only the correction of the current version is sent, not an older one');
const cr3 = requestCorrection({ items: [{ id: 'z', area: 'm', text: 'Z', note: 'Descripción original', done: true, day: '2026-11-22', at: 600, dev: { s: 'z', r: 'build', code: 'MD009', v: true }, iris: { launch: true, state: 'launched' } }], iris: { notes: [] } }, 'z', { text: 'Arregla X', day: '2026-11-25', at: 600 }, new Date(2026, 10, 24, 1, 0));
ok(/Encargo original:\nDescripción original/.test(cr3.plan.iris.notes.filter((n) => /^CORRECCIÓN/.test(n.text)).pop().text), 'the correction also carries the original description so it stands on its own');

// ---- study blocks of a course open in the course folder ----
import { addCourse, addDeadline } from '../../src/lib/school.js';
let schp = { areas: [{ id: 's', name: 'School', c: 1 }], items: [], school: { max: 20, pass: 10, courses: [] } };
schp = addCourse(schp, { name: 'POO', code: '26_S1_POO', mode: 'mixto' }, 'poo').plan;
schp = addCourse(schp, { name: 'Sin carpeta' }, 'nc').plan;
schp = addDeadline(schp, 'poo', { label: 'Examen final', date: '2026-12-10', kind: 'exam' }, 'd1').plan;
const study = (id, extra) => ({ id, area: 's', course: 'poo', text: 'Repasar héritage', done: false, day: '2026-11-18', at: 21 * 60, dur: 90, iris: { launch: true, state: 'pending' }, ...extra });
schp = { ...schp, items: [study('st1'), study('st2', { course: 'nc' }), study('st3', { course: undefined })] };
r = findDue(schp, at(21, 0), { School: '/Users/x/school-repo' }, { courseRoot: '/Users/x/_26_MASTER' });
ok(r.due.find((d) => d.item.id === 'st1').dir === '/Users/x/_26_MASTER/26_S1_POO', 'a study block opens in <courses root>/<course code>, not in the area folder');
ok(r.due.find((d) => d.item.id === 'st3').dir === '/Users/x/school-repo', 'a block of the same area without a course still uses the area folder');
ok(r.noDir.map((i) => i.id).join() === 'st2', 'a course without a folder code is reported, not opened');
r = findDue(schp, at(21, 0), { School: '/Users/x/school-repo' }, {});
ok(!r.due.some((d) => d.item.id === 'st1') && r.noDir.some((i) => i.id === 'st1'), 'without a courses root on this computer a study block is reported, not opened');
const stprompt = launchPrompt(schp, schp.items[0]);
ok(/Sesión de estudio de POO/.test(stprompt) && /21:00–22:30/.test(stprompt) && /90 min/.test(stprompt) && /objetivos\.md, progreso\.md y notas\//.test(stprompt) && /report_progress\(area="School", item_id="st1"/.test(stprompt), 'the study prompt names the course, the time, the files to read and how to report');
ok(!/Trabaja en una rama/.test(stprompt) && !/Eres la conversación del área/.test(stprompt), 'it is a study session, not a code order');
ok(!/Próxima fecha/.test(launchPrompt({ ...schp, school: { ...schp.school, courses: schp.school.courses.map((c) => ({ ...c, deadlines: [] })) } }, schp.items[0])), 'no deadline line when the course has none');

// ---- a correction is the next version; a ticket pushed by hand can be closed; deploy blocks are never tickets ----
import { markDeployed } from '../../src/lib/devStacks.js';
const nvp = { items: [
  { id: 'n1', area: 'm', text: 'Feature', done: true, day: '2026-11-22', at: 600, iris: { launch: true, state: 'launched', ended: 'x' }, dev: { s: 'n1', r: 'build', code: 'M0012.1', v: true, vAt: 'y', doneAt: 'z', deployed: 'd' } },
  { id: 'n2', area: 'm', text: 'Mod', done: false, day: 'later', at: 'any', dev: { s: 'n2', r: 'build', code: 'M0012.2' } }
] };
const cv = requestCorrection(nvp, 'n1', { text: 'cámbialo', day: '2026-11-25', at: 600 }, new Date(2026, 10, 24));
const cvx = cv.plan.items.find((i) => i.id === 'n1');
ok(cvx.dev.code === 'M0012.3' && cvx.dev.rev === 3 && cvx.dev.codeHistory.join() === 'M0012.1,M0012.3' && /CORRECCIÓN v3 de M0012\.3/.test(cv.plan.iris.notes[1].text) && /Rama: iris\/M0012-<nombre corto>/.test(cv.plan.iris.notes[0].text), 'a correction of M0012.1 takes the next free version of the order (.3, because .2 exists) and the code changes its suffix');
ok(findByRef(cv.plan, 'M0012.1').id === 'n1' && findByRef(cv.plan, 'M0012.3').id === 'n1', 'the previous version code still finds the ticket');
const hand = { items: [
  { id: 'h1', area: 'm', text: 'Hecho a mano', done: false, day: '2026-12-08', at: 1170, iris: { launch: true, state: 'pending' }, dev: { s: 'h1', r: 'build', code: 'M0030.1' } },
  { id: 'hd', area: 'm', text: 'Subir M0030.1 a main', done: false, day: '2026-11-30', at: 600, deploy: { stack: 'h1' }, iris: { launch: true, state: 'pending', deploy: true } }
] };
const md3 = markDeployed(hand, 'h1', '2026-11-30T10:00:00Z');
const h1 = md3.plan.items.find((i) => i.id === 'h1');
ok(!md3.error && h1.done && h1.dev.v && h1.dev.deployed === '2026-11-30T10:00:00Z' && h1.dev.deployedBy === 'user' && h1.iris.launch === false && h1.iris.state === 'skipped', 'a ticket pushed by hand closes as validated and in main, and its pending launch is cancelled');
ok(md3.plan.items.find((i) => i.id === 'hd').done && md3.plan.items.find((i) => i.id === 'hd').iris.state === 'skipped', 'its pending deploy block is closed too');
ok(markDeployed(md3.plan, 'h1').error.includes('Ya está') && markDeployed(hand, 'nada').error !== '', 'already deployed or unknown: refused');
const imp = migrateToDev({ areas: [], items: [{ id: 'z1', area: 'm', text: 'Subir X a main', done: false, day: '2026-11-30', at: 600, deploy: { stack: 'q' } }, { id: 'z2', area: 'm', text: 'Tarea suelta', done: false, day: '2026-11-30', at: 'any' }] }, 'm', '2026-11-30');
ok(!imp.items.find((i) => i.id === 'z1').dev && imp.items.find((i) => i.id === 'z2').dev, 'a deploy block is never turned into a ticket (it used to, and then it asked to be validated and pushed itself)');


// ---- timetable taken from a screenshot also counts as classes ----
const shot = { items: [{ id: 'ap_c', day: '2026-11-20', at: 600, dur: 90, kind: 'meeting', src: 'captura del horario', done: false, lock: true }, { id: 'ap_m', day: '2026-11-20', at: 600, dur: 30, kind: 'meeting', done: false }] };
const shotDone = completePastClasses(shot, new Date(2026, 10, 20, 13, 0));
ok(shotDone.items[0].done === true && shotDone.items[1].done === false, 'a past class from a timetable screenshot is ticked; an ordinary meeting is not');
