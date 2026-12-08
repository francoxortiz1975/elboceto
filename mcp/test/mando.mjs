import { parseUsage, parseReset, resetDate, withUsage } from '../../src/lib/macStatus.js';
import { possibleColors, readTempo, fetchTempo } from '../../src/lib/tempo.js';
import { runs, runNow, pause, resume, reschedule, undoMove, replanNow, lastNight, nextMidnight, timeline } from '../../src/lib/irisControl.js';
import { mapNodes, todayBlocks, ringPositions, weekGrid, sleepLeft } from '../../src/lib/mando.js';
import { addGoal, editGoal, deleteGoal, openGoals, goalsOf, goalProgress } from '../../src/lib/goals.js';
import { spanOf, timeRange, barOf, dragSpan, setSpan, placeGoal, timelineRows } from '../../src/lib/timeline.js';
import { savingsTotal, addSaving, deleteSaving, setSavingsTarget, savingsTarget } from '../../src/lib/savings.js';
import { addWish, buyWish, unbuyWish, boughtSummary, wishFit, moveWish, financeOf, addCategory, totals, copyMonth, monthOf, addItem } from '../../src/lib/finance.js';
import { nowNext, moveTarget } from '../../src/lib/mando.js';
import { rollover } from '../../src/lib/scheduler/rollover.js';
import { mergePlans } from '../../src/lib/areaPlanMerge.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };

const text = 'You are currently using your subscription\n\nCurrent session: 72% used · resets Dec 4 at 5:09am (Europe/Paris)\nCurrent week (all models): 17% used · resets Dec 10 at 2am (Europe/Paris)\n';
const u = parseUsage(text);
ok(u.session.pct === 72 && u.week.pct === 17, 'usage percentages');
ok(u.session.reset.min === 309 && u.week.reset.d === 10 && u.week.reset.min === 120, 'usage reset times');
ok(parseUsage('nothing here') === null, 'no usage, no data');
ok(parseReset('Dec 4 at 12:30pm').min === 750 && parseReset('Jan 1 at 12am').min === 0, 'noon and midnight');
ok(resetDate(parseReset('Jan 2 at 3am'), new Date(2026, 11, 31)).getFullYear() === 2027, 'reset across the new year');
const withU = withUsage({ items: [] }, u, '2026-12-04T10:00:00.000Z');
ok(withUsage(withU, u, '2026-12-04T10:05:00.000Z') === withU, 'unchanged usage is not rewritten');
ok(withUsage(withU, u, '2026-12-04T10:20:00.000Z') !== withU, 'but the heartbeat is refreshed');
const base = { items: [], areas: [] };
ok(mergePlans(base, base, { ...base, mac: withU.mac }).mac.usage.week.pct === 17, 'the app takes the Mac status from the cloud');
const newer = { ...base, mac: { ...withU.mac, t: 'z' } };
ok(mergePlans({ ...base, mac: withU.mac }, { ...base, mac: withU.mac }, newer).mac.t === 'z', 'a stale device does not overwrite a newer reading');

ok(possibleColors(new Date(2026, 11, 5)).join() === 'azul,blanco', 'Saturday is never red');
ok(possibleColors(new Date(2026, 11, 6)).join() === 'azul', 'Sunday is always blue');
ok(possibleColors(new Date(2026, 11, 7)).includes('rojo') && !possibleColors(new Date(2026, 5, 8)).includes('rojo'), 'red only in winter');
const t = readTempo({ codeJour: 2 }, { codeJour: 0 }, { joursRougesRestants: 20, joursBlancsRestants: 33, joursBleusRestants: 217, joursBleusConsommes: 83 });
ok(t.today === 'blanco' && t.tomorrow === null && t.left.azulTotal === 300, 'tempo answer');
ok((await fetchTempo(() => Promise.reject(new Error('down')))) === null, 'tempo down gives no data');

const NOW = new Date(2026, 11, 4, 10, 0);
const plan = {
  areas: [{ id: 's', name: 'School', c: 0 }, { id: 'l', name: 'Life', c: 1 }],
  items: [
    { id: 'q', area: 's', text: 'Queued', done: false, day: '2026-12-09', at: 1380, dur: 30, iris: { launch: true, state: 'pending' } },
    { id: 'o', area: 's', text: 'Open run', done: false, day: '2026-12-01', at: 600, dur: 30, lock: true, iris: { launch: true, state: 'launched', at: '2026-12-01T09:00:00.000Z', ended: '2026-12-01T09:13:00.000Z' } },
    { id: 'm', area: 'l', text: 'Old task', done: false, day: '2026-12-03', at: 600, dur: 30 }
  ]
};
ok(runs(plan).map((r) => `${r.item.id}:${r.kind}`).join() === 'q:queued,o:open', 'runs and their states');
const p1 = pause(plan, 'q', NOW);
ok(runs(p1).find((r) => r.item.id === 'q').kind === 'paused', 'pause');
ok(runs(resume(p1, 'q', NOW))[0].kind === 'queued', 'resume');
const p2 = runNow(plan, 'o', NOW).items.find((i) => i.id === 'o');
ok(p2.day === '2026-12-04' && p2.at === 600 && p2.iris.state === 'pending' && !p2.iris.at, 'run now queues it for this minute');
const p3 = reschedule(plan, 'q', '2026-12-05', 540, NOW);
ok(p3.items[0].day === '2026-12-05' && p3.items[0].at === 540 && timeline(p3, p3.items[0]).length === 1, 'reschedule leaves a line');
ok(timeline(plan, plan.items[1]).length === 2, 'timeline has opening and end');
const rolled = rollover(plan, '2026-12-04', { nowMin: 5, now: '2026-12-04T00:05:00.000Z' }).plan;
ok(lastNight(rolled).moves.some((m) => m.id === 'm'), 'the old task moved overnight');
const again = replanNow(rolled, NOW).plan;
ok(lastNight(again).moves.some((m) => m.id === 'm'), 'replanning again keeps what can be undone');
const back = undoMove(again, 'm', NOW);
ok(back.items.find((i) => i.id === 'm').day === '2026-12-03' && !lastNight(back).moves.some((m) => m.id === 'm'), 'undo one move only');
ok(nextMidnight(NOW).getDate() === 5 && nextMidnight(NOW).getHours() === 0, 'next midnight');

const nodes = mapNodes(plan, NOW);
ok(nodes.length === 2 && nodes[0].open === 2 && nodes[0].next.id === 'q' && nodes[0].href === '/school', 'map nodes');
ok(todayBlocks(plan, NOW).list.length === 0 && ringPositions(7).length === 7, 'today and ring');
const g1 = addGoal(addGoal(plan, 's', 'Aprobar el semestre', ''), 's', 'Nota 14 en POO', '2027-01-15');
ok(openGoals(g1, 's').length === 2 && goalsOf(g1, 's')[0].date === '2027-01-15' && addGoal(g1, 's', '  ') === g1 && addGoal(g1, 'zz', 'x') === g1, 'objectives are added and ordered by date');
const gid = goalsOf(g1, 's')[0].id;
ok(openGoals(editGoal(g1, gid, { done: true }), 's').length === 1 && !('date' in goalsOf(editGoal(g1, gid, { date: '' }), 's').find((g) => g.id === gid)) && deleteGoal(g1, gid).goals.length === 1, 'tick, remove date, delete');
const other = addGoal(plan, 'l', 'Ahorrar');
ok(mergePlans(plan, g1, other).goals.length === 3, 'objectives from two devices are both kept');
ok(mapNodes(g1, NOW)[0].goals.length === 2, 'the map node carries them');
const withClass = { ...plan, items: [...plan.items, { id: 'c', area: 's', text: 'Cours (app)', done: false, day: '2026-12-04', at: 615, dur: 90, lock: true, kind: 'meeting', src: 'captura del horario' }, { id: 'n', area: 'l', text: 'Sofa', done: false, day: '2026-12-04', at: 1170, dur: 30 }] };
const td = todayBlocks(withClass, NOW);
ok(td.list.map((i) => i.id).join() === 'n' && td.classes === 1 && td.classSpan[0] === 615, 'today leaves the classes out and counts them apart');
ok(goalProgress(plan).pct === 0 && goalProgress(editGoal(g1, gid, { done: true })).pct === 25 && goalProgress(editGoal(other, other.goals[0].id, { done: true })).pct === 50, 'the centre: each area weighs the same and earns it with its objectives');
const wk = weekGrid(withClass, NOW);
ok(wk.days[0] === '2026-11-30' && wk.days[6] === '2026-12-06' && wk.rows[0].cells[4].some((c) => c.cls) && wk.rows[1].cells[3].length === 1, 'week grid by area and day');
ok(sleepLeft(new Date(2026, 11, 4, 2, 35)).text === '4 h 55' && sleepLeft(new Date(2026, 11, 4, 23, 0)).text === '8 h 30', 'sleep left at night');
ok(sleepLeft(new Date(2026, 11, 4, 7, 30)) === null && sleepLeft(new Date(2026, 11, 4, 15, 0)) === null, 'nothing during the day');
const rg = timeRange(g1, '2026-12-04');
ok(rg.from === '2026-12-01' && rg.months.length === 8 && rg.months[1].label === 'ene' && rg.to === '2027-08-01', 'eight months from this one');
ok(timelineRows(g1).placed.length === 1 && timelineRows(g1).unplaced.length === 1, 'only dated objectives become bars');
const pl = placeGoal(g1, timelineRows(g1).unplaced[0].goal.id, '2026-12-04');
ok(timelineRows(pl).placed.length === 2 && timelineRows(pl).unplaced.length === 0, 'place one from today');
ok(dragSpan({ start: '2026-12-04', end: '2026-12-10' }, 'move', 3).end === '2026-12-13' && dragSpan({ start: '2026-12-04', end: '2026-12-10' }, 'end', -30).end === '2026-12-04', 'drag moves or stretches');
const sp = setSpan(g1, gid, { start: '2027-02-08', end: '2027-02-28' });
ok(spanOf(sp.goals.find((g) => g.id === gid)).start === '2027-02-08' && editGoal(sp, gid, { start: '2027-03-30' }).goals.find((g) => g.id === gid).date === '2027-03-30', 'dates are saved and stay in order');
const bb = barOf({ start: '2026-11-01', end: '2028-01-01' }, rg);
ok(bb.left === 0 && Math.round(bb.width) === 100 && bb.before && bb.after, 'bars are cut at the edges');
let s1 = addSaving(plan, { amount: '100', date: '2026-12-01' }).plan;
s1 = addSaving(s1, { amount: -30, date: '2026-12-03', note: 'tren' }).plan;
ok(savingsTotal(s1) === 70 && addSaving(s1, { amount: 'x', date: '2026-12-03' }).id === null && deleteSaving(s1, s1.savings[0].id).savings.length === 1, 'savings add up and can be removed');
ok(savingsTarget(setSavingsTarget(s1, '1000')) === 1000 && savingsTarget(setSavingsTarget(s1, '')) === 0, 'savings target');
ok(mergePlans(plan, s1, addSaving(plan, { amount: 5, date: '2026-12-04' }).plan).savings.length === 3, 'savings from two devices are both kept');
let w1 = addWish(plan, { name: 'Mesa', price: 100 }, 'w1').plan; w1 = addWish(w1, { name: 'Wifi', price: 75 }, 'w2').plan; w1 = addWish(w1, { name: 'Sofa', price: 50 }, 'w3').plan;
const w2 = buyWish(w1, 'w2', { date: '2026-12-08', price: '60' });
ok(wishFit(w2, '2026-12').length === 2 && boughtSummary(w2).total === 60 && boughtSummary(w2).diff === -15, 'a bought wish leaves the list and is analysed');
ok(financeOf(moveWish(w2, 'w3', -1)).wish.map((w) => w.id).join() === 'w3,w2,w1', 'reordering skips what was bought');
ok(boughtSummary(unbuyWish(w2, 'w2')).list.length === 0 && buyWish(w1, 'zz', { date: '2026-12-08' }) === w1, 'undo a purchase; unknown wish is ignored');
ok(financeOf(addCategory(w2, { name: 'X' }).plan).wish[1].bought.price === 60, 'other finance edits keep the purchase');
const day = { ...plan, items: [{ id: 'g', area: 'l', text: 'GYM', done: false, day: '2026-12-08', at: 1140, dur: 60 }, { id: 'n', area: 'l', text: 'show', done: false, day: '2026-12-08', at: 1200, dur: 60 }] };
const nn = nowNext(day, new Date(2026, 11, 8, 19, 50));
ok(nn.current.id === 'g' && nn.left === 10 && nn.next.id === 'n' && nn.wait === 10 && !nn.fixed, 'now and next');
ok(nowNext(day, new Date(2026, 11, 8, 18, 0)).current === null && moveTarget(day.items[0], 'hour', new Date(2026, 11, 8, 19, 50)).at === 1260 && moveTarget(day.items[0], 'later', new Date(2026, 11, 8, 22, 0)).at === 1380 && moveTarget(day.items[0], 'tomorrow', new Date(2026, 11, 8, 19, 50)).day === '2026-12-09', 'move targets');
ok(totals(w2, '2026-12').spend === 60 && monthOf(w2, '2026-12').items[0].label === 'Wifi' && financeOf(w2).cats.some((c) => c.name === 'Compras'), 'a purchase is spent that month, under Compras');
ok(totals(buyWish(w2, 'w2', { date: '2026-12-09', price: 70 }), '2026-12').spend === 70 && totals(unbuyWish(w2, 'w2'), '2026-12').spend === 0, 'buying again replaces the line, undoing removes it');
const two = buyWish(w2, 'w1', { date: '2026-12-08' });
ok(financeOf(two).cats.filter((c) => c.name === 'Compras').length === 1 && totals(two, '2026-12').spend === 160, 'one Compras category');
const rent = addItem(addCategory(w2, { name: 'Casa' }, 'casa').plan, '2026-12', { cat: 'casa', label: 'Rent', amount: 800 }).plan;
ok(monthOf(copyMonth(rent, '2026-12', '2027-01'), '2027-01').items.map((i) => i.label).join() === 'Rent', 'a purchase is not copied into the next month');
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
