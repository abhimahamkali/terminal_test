const C = require('./core.js'), assert = require('assert'), eq = assert.deepStrictEqual;
eq(['05/12/26', '05-12-2026', '5 Dec 2026', '05-Dec-26', '2026-12-05', '31/02/2026', 'x'].map(C.parseDate), ['2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', null, null]);
// HDFC-like CSV with a preamble
let r = C.fromTable(C.csv('HDFC BANK\nAccount,XX1234\n\nDate,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\n01/12/26,"UPI-SWIGGY-swiggy@ybl, food",1,01/12/26,"1,250.50",,"48,749.50"\n02/12/26,NEFT CR SALARY ACME,2,02/12/26,,"85,000.00","1,33,749.50"\n'));
eq(r.map(x => [x.date, x.amount, x.dir, x.balance]), [['2026-12-01', 1250.5, 'out', 48749.5], ['2026-12-02', 85000, 'in', 133749.5]]);
// ICICI and SBI headings
r = C.fromTable([['S No.', 'Value Date', 'Transaction Date', 'Cheque Number', 'Transaction Remarks', 'Withdrawal Amount (INR )', 'Deposit Amount (INR )', 'Balance (INR )'], ['1', '03/12/2026', '03/12/2026', '-', 'UPI/zomato', '300.00', '0.00', '700.00']]);
eq([r.length, r[0].dir, r[0].amount, r[0].note], [1, 'out', 300, 'UPI/zomato']);
r = C.fromTable([['Txn Date', 'Description', 'Ref', 'Debit', 'Credit', 'Balance'], ['3 Dec 2026', 'BY TRANSFER', '', '', '500.00', '1500.00']]);
eq([r[0].dir, r[0].amount], ['in', 500]);
// one amount column with Dr/Cr
r = C.fromTable([['Date', 'Transaction Details', 'Amount (INR)', 'Debit/Credit'], ['01/12/2026', 'AMAZON', '999.00', 'Debit'], ['02/12/2026', 'PAYMENT RECEIVED', '5,000.00', 'Credit']]);
eq(r.map(x => x.dir), ['out', 'in']);
r = C.fromTable([['Date', 'Description', 'Amount'], ['01/12/2026', 'AMAZON', '999.00 Dr'], ['02/12/2026', 'REFUND', '99.00 Cr']]);
eq(r.map(x => [x.dir, x.amount]), [['out', 999], ['in', 99]]);
// PDF lines: the balance decides the direction, wrapped narration joins on
r = C.fromLines(['Opening Balance 10,000.00', '01/12/26 UPI-BLINKIT-PAY 0000433 01/12/26 450.00 9,550.00', 'blinkit@okaxis', '02/12/26 NEFT ACME CORP N33 02/12/26 20,000.00 29,550.00', 'Closing Balance 29,550.00']);
eq(r.map(x => [x.date, x.amount, x.dir, x.balance, x.sure]), [['2026-12-01', 450, 'out', 9550, true], ['2026-12-02', 20000, 'in', 29550, true]]);
assert(/blinkit@okaxis/.test(r[0].note));
r = C.fromLines(['02/12/2026 12:30:11 UBER INDIA 210.00', '03/12/2026 PAYMENT RECEIVED THANK YOU 5,000.00 Cr']); eq(r.map(x => [x.amount, x.dir]), [[210, 'out'], [5000, 'in']]);
// newest first
r = C.fromLines(['03/12/26 A SHOP 100.00 900.00', '02/12/26 B PERSON 500.00 1,000.00', '01/12/26 C SHOP 50.00 500.00']); eq(r.map(x => x.dir), ['out', 'in', 'out']);
// no double counting
const st = C.fromLines(['01/12/26 TEA STALL 20.00 980.00', '01/12/26 TEA STALL 20.00 960.00']), a = C.stage(st, 'x', [], {}); assert(a[0].id !== a[1].id);
eq(C.stage(st, 'x', a.map(t => ({ ...t, src: 'i' })), {}).map(t => t.on), [false, false]);
eq(C.stage(C.fromLines(['01/12/26 UPI TEA STALL 01/12/26 20.00 980.00', '01/12/26 COFFEE 20.00 960.00', '01/12/26 BUN 20.00 940.00']), 'x', a.map(t => ({ ...t, acc: 'x', src: 'i' })), {}).map(t => t.on), [false, false, true]);
eq(['UPI-UBER INDIA-UBER@HDFCBANK', 'POS 4321 QWERTY STORES MUMBAI', 'NEFT CR-ICIC0000012-ACME SOFTWARE-SALARY', 'TO TRANSFER-UPI/DR/433212345678/ZOMATO/YESB/q@ybl', 'NETFLIX.COM SUBSCRIPTION', 'ACH D- INDIAN CLEARING CORP-SIP', '12345'].map(C.title), ['Uber India', 'Qwerty Stores Mumbai', 'Acme Software', 'Zomato', 'Netflix.com Subscription', 'Indian Clearing Corp', '12345']);
eq(C.stage(st, 'x', [{ id: 'm', amount: 20, dir: 'out', date: '2026-12-02' }], {}).map(t => t.dup), ['manual', '']);
// quick entry and SMS
const q = s => { const x = C.quick(s, '2026-12-25', {}); return x && [x.amount, x.dir, x.cat, x.date, x.note]; };
eq(q('550 zomato'), [550, 'out', 'food', '2026-12-25', 'Zomato']); eq(q('uber 1.2k yesterday'), [1200, 'out', 'transport', '2026-12-24', 'Uber']); eq(q('salary 85,000'), [85000, 'in', 'salary', '2026-12-25', 'Salary']); eq(q('hello'), null);
eq(q('Rs.649.00 debited from A/c XX1234 on 20-12-26 to NETFLIX. Avl bal Rs.5,000.00'), [649, 'out', 'entertainment', '2026-12-20', 'NETFLIX']);
eq(C.categorise('UPI-CRED CLUB-cred.club@axisb', 'out'), 'transfer'); eq(C.categorise('POS 4321 QWERTY STORES', 'out', { ['out:' + C.merchant('POS 4321 QWERTY STORES')]: 'shopping' }), 'shopping');
// month sums, safe to spend, warnings
const T = (date, amount, cat, x) => ({ id: date + cat + amount, date, amount, cat, type: C.kindOf(cat), dir: C.kindOf(cat) === 'income' ? 'in' : 'out', acc: 'b', ...x });
const tx = [T('2026-12-01', 85000, 'salary'), T('2026-12-01', 18000, 'rent'), T('2026-12-02', 2000, 'food'), T('2026-12-05', 2000, 'food'), T('2026-12-09', 1000, 'food'), T('2026-12-03', 9000, 'invest')];
const m = C.month(tx, '2026-12', '2026-12-10', { budget: 40000, caps: { food: 10000 } }, [{ next: '2026-12-20', amount: 1000, cat: 'bills' }]);
eq([m.spent, m.income, m.saved, m.left, m.perDay, m.projected, m.free], [23000, 85000, 62000, 17000, Math.floor(16000 / 22), 23000 + 500 * 21 + 1000, 6]);
eq([m.caps[0].hit, m.caps[0].state], [20, 'warn']);
// balances start at the last known figure
eq(C.balance({ id: 'b', type: 'bank', balance: 1000, asOf: '2026-12-03', setAt: 5 }, tx), 1000 - 2000 - 1000); eq(C.balance({ id: 'b', type: 'card', balance: 1000, asOf: '2026-12-08', setAt: 5 }, tx), 2000);
eq(C.nextMonthly('2026-01-31', 31), '2026-02-28'); eq(C.addMonth('2026-12', 1), '2027-01');
eq(C.recurring([T('2026-10-16', 649, 'entertainment', { note: 'NETFLIX' }), T('2026-11-16', 649, 'entertainment', { note: 'Netflix' })], []).length, 1);
assert(!/123456789/.test(C.redact('A/c 123456789012 x')));
console.log('all checks pass');
