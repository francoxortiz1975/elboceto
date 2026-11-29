import * as F from '../../src/lib/finance.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const K = '2026-11';
let p = { areas: [], items: [] };

// categories and lines
ok(!F.hasFinance(p) && F.financeOf(p).cats.length === 0, 'an empty plan has no finances and nothing breaks');
ok(F.addCategory(p, { name: '   ' }).id === null, 'a category needs a name');
const c1 = F.addCategory(p, { name: ' Comida ', icon: 'shopping-cart' }, 'c1'); p = c1.plan;
const c2 = F.addCategory(p, { name: 'Ahorro', icon: 'piggy-bank', kind: 'saving' }, 'c2'); p = c2.plan;
ok(F.financeOf(p).cats.map((c) => c.name).join() === 'Comida,Ahorro' && F.financeOf(p).cats[1].kind === 'saving', 'categories are added, trimmed, and savings is a kind');
p = F.editCategory(p, 'c1', { name: 'Supermercado', icon: 'utensils' });
ok(F.financeOf(p).cats[0].name === 'Supermercado' && F.financeOf(p).cats[0].icon === 'utensils', 'a category is renamed and changes icon');
ok(F.editCategory(p, 'c1', { name: '  ' }).finance.cats[0].name === 'Supermercado', 'an empty rename is ignored');

ok(F.addItem(p, K, { cat: 'nope', label: 'x', amount: 5 }).id === null, 'a line needs an existing category');
ok(F.addItem(p, K, { cat: 'c1', label: '', amount: 5 }).id === null && F.addItem(p, K, { cat: 'c1', label: 'x', amount: 'abc' }).id === null, 'a line needs a label and a number');
p = F.addItem(p, K, { cat: 'c1', label: 'Groceries', amount: '200,5' }, 'i1').plan;
p = F.addItem(p, K, { cat: 'c1', label: 'Uni food', amount: 20, note: ' menú ' }, 'i2').plan;
p = F.addItem(p, K, { cat: 'c2', label: 'Savings', amount: 200 }, 'i3').plan;
ok(F.monthOf(p, K).items.length === 3 && F.monthOf(p, K).items[0].amount === 200.5 && F.monthOf(p, K).items[1].note === 'menú', 'lines are added; a comma decimal and a note work');
ok(F.parseAmount('−4') === -4 && F.parseAmount('1 200') === 1200 && Number.isNaN(F.parseAmount('1.2.3')) && Number.isNaN(F.parseAmount('')), 'amounts: minus sign, spaces, junk rejected');
p = F.editItem(p, K, 'i1', { amount: '180', label: 'Mercado' });
ok(F.monthOf(p, K).items[0].amount === 180 && F.monthOf(p, K).items[0].label === 'Mercado', 'a line is edited');
ok(F.editItem(p, K, 'i1', { amount: 'x' }) === p || F.monthOf(F.editItem(p, K, 'i1', { amount: 'x' }), K).items[0].amount === 180, 'an invalid amount never overwrites');
p = F.editItem(p, K, 'i2', { cat: 'c2' });
ok(F.monthOf(p, K).items[1].cat === 'c2', 'a line moves to another category');
p = F.deleteItem(p, K, 'i2');
ok(F.monthOf(p, K).items.map((i) => i.id).join() === 'i1,i3', 'a line is deleted');

// incomes, currencies and rates
ok(F.addIncome(p, K, { name: 'X', amount: 10, cur: 'GBP' }).id === null && F.addIncome(p, K, { name: '', amount: 10 }).id === null, 'an income needs a name and a known currency');
p = F.setRate(p, 'USD', '0,86');
ok(F.financeOf(p).rates.USD === 0.86 && F.setRate(p, 'USD', 0) === p && F.setRate(p, 'EUR', 2) === p, 'the rate is set; zero and EUR are refused');
p = F.addIncome(p, K, { name: 'Work', amount: 1100, cur: 'EUR' }, 'n1').plan;
p = F.addIncome(p, K, { name: 'MediLyft', amount: 300, cur: 'USD' }, 'n2').plan;
p = F.addIncome(p, K, { name: 'Loginet', amount: 200, cur: 'USD', rate: 0.9 }, 'n3').plan;
ok(F.incomeEur(p, F.monthOf(p, K).incomes[1]) === 258 && F.incomeEur(p, F.monthOf(p, K).incomes[2]) === 180 && F.incomeEur(p, F.monthOf(p, K).incomes[0]) === 1100, 'USD converts with the default rate or the line\'s own rate');
p = F.editIncome(p, K, 'n3', { cur: 'EUR' });
ok(!('rate' in F.monthOf(p, K).incomes[2]) && F.incomeEur(p, F.monthOf(p, K).incomes[2]) === 200, 'switching to EUR drops the rate');
p = F.editIncome(p, K, 'n2', { amount: 400 });
ok(F.incomeEur(p, F.monthOf(p, K).incomes[1]) === 344, 'changing the default rate is used by lines without their own');
p = F.deleteIncome(p, K, 'n3');
ok(F.monthOf(p, K).incomes.length === 2, 'an income is deleted');

// totals
let t = F.totals(p, K);
ok(t.spend === 380 && t.saving === 200 && t.income === 1444 && t.left === 1064, 'totals: spend, saving, income (EUR) and what is left');
ok(F.totals(p, K).byCat[0].cat.id === 'c1' && F.totals(p, K).byCat[0].total === 180, 'totals by category');
ok(F.totals(p, '2027-01').left === 0 && F.totals(p, '2027-01').pct === 0, 'an empty month is all zeros');
ok(F.projection(t).length === 5 && F.projection(t)[0] === 1444 && F.projection(t)[4] === 1064, 'projection goes from the income to what is left');

// wishlist
p = F.addWish(p, { name: 'Teclado', price: 900 }, 'w1').plan;
p = F.addWish(p, { name: 'Mochila', price: 70 }, 'w2').plan;
p = F.addWish(p, { name: 'Zapatillas', price: 95 }, 'w3').plan;
ok(F.addWish(p, { name: 'X', price: -5 }).id === null, 'a price cannot be negative');
let fit = F.wishFit(p, K);
ok(fit[0].ok && fit[1].ok && !fit[2].ok && fit[2].missing === 1, 'wishlist in priority order: 1.064 - 900 - 70 leaves 94, so 95 is 1 short');
p = F.editWish(p, 'w1', { price: 2000 });
fit = F.wishFit(p, K);
ok(!fit[0].ok && fit[0].missing === 936, 'a wish that does not fit says how much is missing (2.000 - 1.064)');
ok(fit[1].ok && fit[2].ok, 'a wish that does not fit does not block the cheaper ones after it');
p = F.moveWish(p, 'w3', -1);
ok(F.financeOf(p).wish.map((w) => w.id).join() === 'w1,w3,w2', 'a wish moves up in priority');
ok(F.moveWish(p, 'w1', -1) === p, 'the first cannot move up');
p = F.deleteWish(p, 'w2');
ok(F.financeOf(p).wish.length === 2, 'a wish is deleted');

// months
ok(F.addMonth('2026-11', 2) === '2027-01' && F.addMonth('2026-01', -1) === '2025-12' && F.monthLabel('2026-11') === 'Noviembre 2026', 'month arithmetic and label');
ok(F.prevMonthWithData(p, '2026-12') === K && F.prevMonthWithData(p, K) === null, 'the previous month with data is found');
p = F.copyMonth(p, K, '2026-12');
ok(F.monthOf(p, '2026-12').items.length === 2 && F.monthOf(p, '2026-12').incomes.length === 2 && F.monthOf(p, '2026-12').items[0].id !== 'i1', 'copying a month duplicates lines with new ids');
ok(F.copyMonth(p, K, '2026-12') === p, 'copying onto a month that has data does nothing');
p = F.editItem(p, '2026-12', F.monthOf(p, '2026-12').items[0].id, { amount: 1 });
ok(F.monthOf(p, K).items[0].amount === 180, 'the copy is independent of the original');

// deleting a category takes its lines with it
ok(F.categoryItemCount(p, 'c1') === 2, 'lines per category across months are counted');
p = F.deleteCategory(p, 'c1');
ok(F.financeOf(p).cats.length === 1 && F.monthOf(p, K).items.every((i) => i.cat === 'c2') && F.monthOf(p, '2026-12').items.every((i) => i.cat === 'c2'), 'deleting a category removes its lines in every month');

// seed from the note
let s = F.seedFromNote({ areas: [], items: [] }, K);
const ts = F.totals(s, K);
ok(ts.spend === 1321 && ts.saving === 200 && F.financeOf(s).cats.length === 6 && F.financeOf(s).rates.USD === 0.86, 'the seed from the budget note totals 1.321 and is fully editable data');
ok(F.totals(s, K).byCat[0].total === 681 && F.totals(s, K).byCat[4].total === 40, 'seed: rent nets 681 and subscriptions add up to 40');
ok(s.areas !== undefined && JSON.stringify(F.seedFromNote({ areas: [1], items: [] }, K).areas) === '[1]', 'finance never touches the rest of the plan');
process.exit(bad ? 1 : 0);
