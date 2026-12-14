// The project journal: limits, the first read, the diff and the merge.
import * as J from '../../src/lib/journal.js';
import { mergePlans } from '../../src/lib/areaPlanMerge.js';

const check = (name, ok) => console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
const at = (m) => new Date(Date.UTC(2026, 11, 14, 10, m));
let plan = { items: [], areas: [] };
for (let i = 0; i < 20; i += 1) plan = J.addEntry(plan, 'm', { text: `entrada ${i}`, type: 'decision' }, `e${i}`, at(i));
plan = J.setState(plan, 'm', { done: '- uno\n- dos', now: ['1. tres'], blocked: [] }, 'conversacion', at(30));
check('an empty entry adds nothing', J.addEntry(plan, 'm', { text: '   ' }) === plan);
check('the note keeps its lines without bullets', J.stateOfArea(plan, 'm').done.join() === 'uno,dos' && J.stateOfArea(plan, 'm').now[0] === 'tres');
check('the note is capped', J.setState(plan, 'm', { done: Array(20).fill('x') }).journal.states.m.done.length === 6);
const first = J.digest(plan, 'm', null);
check('first read: the note and only the last 15', first.includes('EN QUÉ ESTAMOS') && first.includes('15 de 20') && !first.includes('entrada 4 ') && first.includes('entrada 19'));
const cursor = J.cursorOf(plan, 'm');
check('nothing new: nothing', J.digest(plan, 'm', cursor) === '');
let next = J.addEntry(plan, 'm', { text: 'nueva', by: 'iris' }, 'n1', at(40));
next = J.editEntry(next, 'e3', 'corregida', at(41));
next = J.removeEntry(next, 'e5');
const diff = J.digest(next, 'm', cursor);
check('the diff brings new, edited and removed only', diff.includes('nueva') && diff.includes('corregida') && diff.includes('BORRADO: e5') && !diff.includes('entrada 19') && !diff.includes('EN QUÉ ESTAMOS'));
check('a rewritten note comes again', J.digest(J.setState(plan, 'm', { now: ['otra'] }, 'iris', at(50)), 'm', cursor).includes('EN QUÉ ESTAMOS'));
check('other areas do not leak in', J.digest(J.addEntry(plan, 'z', { text: 'ajena' }, 'z1', at(45)), 'm', cursor) === '');
const phone = J.addEntry(plan, 'm', { text: 'desde el móvil' }, 'p1', at(42));
const cloud = J.markRead(J.addEntry(plan, 'm', { text: 'desde IRIS', by: 'iris' }, 'i1', at(43)), 'm', 'iris', at(44));
const merged = mergePlans(plan, phone, cloud);
check('entries from two places both survive', J.entriesOf(merged, 'm').length === 22);
check('unread counts what others wrote since', J.readerStatus(J.addEntry(merged, 'm', { text: 'x' }, 'x1', at(55)), 'm', 'iris').pending === 1);

let ruled = J.addRule(plan, 'm', '- Sin emojis', 'yo', at(60));
check('a rule is added once', J.rulesOf(ruled, 'm').text === '- Sin emojis' && J.addRule(ruled, 'm', 'Sin emojis') === ruled);
check('a rule that does not fit is not cut', J.addRule(J.setRules(ruled, 'm', 'x'.repeat(3995)), 'm', 'otra regla larga').journal.rules.m.text.length === 3995);
check('the rules open the first read', J.digest(ruled, 'm', null).startsWith('SUPERCLAUDE.md'));
check('a new rule reaches an open conversation', J.digest(ruled, 'm', cursor).includes('Sin emojis') && J.digest(ruled, 'm', J.cursorOf(ruled, 'm')) === '');
let big = J.setRules(plan, 'm', 'r'.repeat(4000), 'yo', at(61));
for (let i = 0; i < 20; i += 1) big = J.addEntry(big, 'm', { text: 'z'.repeat(700) }, `big${i}`, at(70 + i));
check('the first read stays under the hook limit', J.digest(big, 'm', null).length < 10000);
