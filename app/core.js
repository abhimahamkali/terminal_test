/* Money maths and statement reading. No page or network code, so `node test.js` can check it. */
const Core = (() => {
  const CATS = {
    food: ['Food and dining', 'fork-knife', '#e8731a'], groceries: ['Groceries', 'basket', '#2f9e44'], shopping: ['Shopping', 'shopping-cart', '#1c87d6'],
    bills: ['Bills and utilities', 'receipt', '#a02c3a'], transport: ['Fuel and transport', 'car', '#7a4fc9'], rent: ['Rent and home', 'house', '#2c6e6a'],
    entertainment: ['Entertainment', 'game-controller', '#c2389a'], health: ['Health', 'heartbeat', '#d6403f'], education: ['Education', 'graduation-cap', '#4a5fd0'],
    travel: ['Travel', 'airplane-tilt', '#0f8ea3'], loans: ['Loans and EMI', 'bank', '#8a6114'], family: ['Family and gifts', 'gift', '#cf5b7d'],
    cash: ['Cash withdrawn', 'money', '#5d7a2c'], fees: ['Fees and taxes', 'percent', '#6b7280'], other: ['Unsorted', 'question', '#7c8791'],
    salary: ['Salary', 'briefcase', '#0b7a5b', 'income'], interest: ['Interest and dividends', 'chart-line-up', '#0b7a5b', 'income'], refund: ['Refund or cashback', 'arrow-u-up-left', '#0b7a5b', 'income'], income: ['Other income', 'coins', '#0b7a5b', 'income'],
    invest: ['Savings and investments', 'piggy-bank', '#0b7a5b', 'transfer'], transfer: ['Own transfer or card payment', 'arrows-left-right', '#64748b', 'transfer'],
  };
  const kindOf = c => CATS[c]?.[3] || 'expense';
  const catsFor = kind => Object.keys(CATS).filter(c => kindOf(c) === kind);
  const FIXED = ['rent', 'loans', 'bills', 'education'];   // paid once a month: never stretched into a daily rate

  /* ---------- dates: always local "YYYY-MM-DD" text ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
  const addMonth = (m, n) => iso(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).slice(0, 7);
  const addDays = (d, n) => iso(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n));
  const dayGap = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
  const nextMonthly = (d, day, step = 1) => { const m = addMonth(d.slice(0, 7), step); return m + '-' + p2(Math.min(day, daysIn(m))); };
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const build = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 100) y += 2000; if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null; const s = y + '-' + p2(m) + '-' + p2(d); return d <= daysIn(s.slice(0, 7)) ? s : null; };
  const DATE = /(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{1,2}[\s\-\/]?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-\/,']*\d{2,4})/i;
  function parseDate(v) {
    if (v instanceof Date && !isNaN(v)) return iso(new Date(v.getTime() + 6e4));   // spreadsheet dates can sit seconds before midnight
    const s = String(v ?? '').trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return build(m[1], m[2], m[3]);
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/))) return build(m[3], m[2], m[1]);   // Indian statements: day first
    if ((m = s.match(/^(\d{1,2})[\s\-\/]?([a-z]{3})[a-z]*[\s\-\/,']*(\d{4}|\d{2})(?!\d)/i)) && MON[m[2].toLowerCase()]) return build(m[3], MON[m[2].toLowerCase()], m[1]);
    return null;
  }
  const num = v => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/₹|inr|rs\.?/gi, '').replace(/[,\s]/g, ''); const m = s.match(/^\(?([+-]?\d*\.?\d+)\)?(cr|dr)?\.?$/i); return m ? (s[0] === '(' ? -1 : 1) * +m[1] : NaN; };

  /* ---------- sorting into categories ---------- */
  const RULES = [
    ['transfer', /credit ?card (bill|pay)|cc ?(bill|payment)|\bcred\b|cred\.club|card payment|autopay.*card|own a\/?c|self transfer|\bto self\b|payment received|bill ?desk.*card|\bbppy\b/],
    ['invest', /zerodha|groww|upstox|mutual fund|\bsip\b|\bppf\b|\bnps\b|indian clearing|iccl|\bfd\b|fixed deposit|recurring deposit|kuvera|coin dcb|smallcase|sovereign gold/],
    ['rent', /\brent\b|landlord|nobroker|society maint|maintenance charge/], ['loans', /\bemi\b|\bloan\b|bajaj fin|home ?loan|\bach d\b.*fin/],
    ['groceries', /blinkit|zepto|bigbasket|big basket|instamart|dmart|avenue super|grofer|jiomart|grocer|kirana|supermarket|more retail|spencer|nature'?s basket|vegetable|\bmilk\b/],
    ['food', /swiggy|zomato|restaurant|cafe|coffee|starbucks|domino|pizza|mcdonald|kfc|burger|eatclub|faasos|biryani|bakery|chaayos|dhaba|hotel.*food|\bfood\b|lunch|dinner|breakfast|\btea\b|\bchai\b|snack|canteen|dosa|juice/],
    ['bills', /electric|bescom|tata power|adani|msedcl|tneb|bses|torrent power|water bill|gas bill|indane|bharat gas|hp gas|airtel|\bjio\b|vodafone|\bvi\b recharge|bsnl|broadband|act fibernet|hathway|recharge|\bdth\b|tata play|insurance|\blic\b|wifi/],
    ['transport', /\buber\b|\bola\b|olacabs|rapido|petrol|fuel|hpcl|bpcl|iocl|indian oil|shell|metro|fastag|parking|toll|namma yatri|\bauto\b|\bcab\b/],
    ['travel', /irctc|makemytrip|goibibo|indigo|air india|vistara|akasa|cleartrip|yatra|\boyo\b|airbnb|booking\.com|redbus|ixigo|railway|flight|hotel/],
    ['entertainment', /netflix|spotify|hotstar|prime video|youtube|bookmyshow|pvr|inox|sony ?liv|zee5|steam|playstation|jiocinema|google play|apple\.com|movie|game/],
    ['health', /pharm|apollo|medplus|1mg|netmeds|hospital|clinic|doctor|diagnos|\blab\b|dental|cult\.?fit|\bgym\b|medicine/],
    ['education', /school|college|university|udemy|coursera|tuition|byju|unacademy|\bfees?\b.*(school|coll|exam)|course/],
    ['shopping', /amazon|flipkart|myntra|ajio|meesho|nykaa|croma|reliance digital|tata ?cliq|decathlon|ikea|lifestyle|zara|h&m|westside|pantaloons|shopping|clothes|shoes/],
    ['cash', /\batm\b|cash wdl|cash withdrawal|\bnwd\b|\batw\b|\bcwdr\b/], ['fees', /charges?\b|\bgst\b|penalty|annual fee|late fee|income ?tax|\btds\b|\bfee\b|cbdt/],
    ['family', /\bgift\b|\bmom\b|\bdad\b|family|donation/],
  ];
  const INRULES = [['transfer', /own a\/?c|self transfer|payment received|cc payment|autopay|\bcred\b/], ['refund', /refund|cashback|reversal|\brev\b|reward/], ['salary', /salary|\bsal\b|payroll|stipend/], ['interest', /interest|int\.? ?pd|int\.? cr|dividend|\bdiv\b/], ['invest', /mutual fund|redemption|zerodha|groww/]];
  /** the part of a bank line that names the shop, so one correction teaches the app for next time */
  /** a bank's line as a person would say it: "UPI-UBER INDIA-UBER@YBL-123" is "Uber India" */
  function title(note) {
    const s = String(note || ''), skip = /^(upi|pos|neft|imps|rtgs|ach|nach|ecs|inb|mmt|bil|vps|vsi|cr|dr|c|d|p2m|p2a|p2p|to|by|from|transfer|debit|credit|payment|purchase|[a-z]{4}0[a-z0-9]{6})$/i;
    for (const part of s.split(/[-\/|*:]+/)) {
      const w = part.replace(/\S*@\S*/g, ' ').trim().split(/\s+/).filter(x => x && !/^[x#.]*\d[\dx.]*$/i.test(x)); while (w.length && skip.test(w[0])) w.shift();
      const t = w.join(' '); if ((t.match(/[a-z]/gi) || []).length > 2 && !/^[a-z]*\d{5,}\w*$/i.test(t)) return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[ (&])[a-z]/g, c => c.toUpperCase()) : t;
    }
    return s;
  }
  const merchant = note => String(note || '').toLowerCase().replace(/\b(upi|pos|neft|imps|rtgs|ach|nach|ecs|vps|vsi|dr|cr|p2m|p2a|debit|credit|card|payment|pay|to|from|by|at|via|ref|no|in|india|ltd|pvt|limited|private|bank|hdfc|icici|sbi|axis|kotak|ybl|okaxis|okhdfcbank|oksbi|okicici|paytm|ptm|razorpay|bangalore|mumbai|delhi)\b/g, ' ').replace(/[^a-z&. ]+/g, ' ').split(/\s+/).filter(w => w.length > 2).slice(0, 2).join(' ');
  function categorise(note, dir, learned = {}) {
    const s = String(note || '').toLowerCase(), key = merchant(note);
    if (key && learned[dir + ':' + key]) return learned[dir + ':' + key];
    for (const [c, r] of dir === 'in' ? INRULES : RULES) if (r.test(s)) return c;
    return dir === 'in' ? 'income' : 'other';
  }
  /** "550 zomato", "salary 85000", or a pasted bank SMS */
  function quick(text, today, learned) {
    const s = text.trim(), low = s.toLowerCase();
    const m = low.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/) || low.match(/(?:^|\s)\+?([\d,]*\d(?:\.\d{1,2})?)(k?)(?=\s|$)/); if (!m) return null;
    const amount = +m[1].replace(/,/g, '') * (m[2] === 'k' ? 1000 : 1); if (!(amount > 0)) return null;
    const sms = /debited|credited|spent|withdrawn|a\/c|avl/.test(low), out = /debited|spent|withdrawn|paid|sent/.test(low);
    const dir = !out && /credited|received|salary|refund|cashback|interest|^\+/.test(low) ? 'in' : 'out';
    let note, date = today;
    if (sms) { const w = s.match(/(?:\bat|\bto|\btowards|\binfo:?|;|\bfrom)\s+(?!a\/c|ac\b|your|rs|inr)([A-Za-z][\w&.@ \-]{2,40}?)(?=\s+(?:on|ref|upi|avl|not|via|credited)\b|[.,;(]|$)/i); note = w ? w[1].trim() : dir === 'in' ? 'Money received' : 'Card or UPI payment'; const d = s.match(DATE); if (d) { const x = parseDate(d[1]); if (x && x <= today && dayGap(x, today) < 400) date = x; } }
    else { if (/\byesterday\b/.test(low)) date = addDays(today, -1); note = s.replace(/₹|\b(rs\.?|inr)\b/gi, '').replace(/\+?[\d,]*\d(\.\d{1,2})?k?(?=\s|$)/i, ' ').replace(/\b(yesterday|today|on|for|spent|paid|at)\b/gi, ' ').replace(/\s+/g, ' ').trim(); note = note ? note[0].toUpperCase() + note.slice(1) : ''; }
    const cat = categorise(sms ? s : note, dir, learned); return { amount, dir, date, note, cat, type: kindOf(cat) };
  }

  /* ---------- reading statements ---------- */
  const row = (date, note, amount, dir, balance, sure = true) => ({ date, note: String(note).replace(/\s+/g, ' ').trim().slice(0, 160), amount: Math.round(Math.abs(amount) * 100) / 100, dir, balance: Number.isFinite(balance) ? balance : null, sure });
  /** CSV or spreadsheet cells: finds the heading row, whatever stands above it */
  function fromTable(cells) {
    const has = (r, x) => r.findIndex(c => x.test(String(c ?? '').toLowerCase().trim()));
    let h = -1, c;
    for (let i = 0; i < Math.min(cells.length, 60); i++) {
      const r = cells[i] || [], date = has(r, /date/), debit = has(r, /withdraw|debit|paid out|^dr\b(?!.*\/)/), credit = has(r, /deposit|(?<!\/ ?)\bcredit(?! card)|paid in|^cr\b/);
      const amount = has(r, /amount|^amt/); if (date < 0 || (debit < 0 && credit < 0 && amount < 0)) continue;
      h = i; c = { date, note: has(r, /narration|description|particular|details|remark|merchant/), debit, credit, amount, kind: has(r, /^(dr ?\/ ?cr|cr ?\/ ?dr|type|debit ?\/ ?credit|transaction type|billing ?amount ?sign)/), balance: has(r, /balance/) };
      if (c.kind >= 0 || c.debit === c.credit) { if (c.debit === c.kind || c.debit === c.credit) c.debit = -1; if (c.credit === c.kind || c.credit === c.debit) c.credit = -1; if (c.debit < 0) c.credit = -1; }
      break;
    }
    if (h < 0) return [];
    const out = [];
    for (const r of cells.slice(h + 1)) {
      const date = parseDate(r?.[c.date]); if (!date) { continue; }
      const note = c.note >= 0 ? r[c.note] ?? '' : '', bal = c.balance >= 0 ? num(r[c.balance]) : NaN;
      if (c.debit >= 0 || c.credit >= 0) { const d = Math.abs(num(r[c.debit])) || 0, k = Math.abs(num(r[c.credit])) || 0; if (d) out.push(row(date, note, d, 'out', bal)); else if (k) out.push(row(date, note, k, 'in', bal)); }
      else { const raw = r[c.amount], a = num(raw), k = (c.kind >= 0 ? String(r[c.kind]) : '') + ' ' + raw; if (!a) continue; const cr = /\bcr|credit|\dcr/i.test(k), dr = /\bdr|debit|\ddr/i.test(k); out.push(row(date, note, a, cr ? 'in' : dr || a < 0 ? 'out' : 'out', bal, cr || dr || a < 0)); }
    }
    return settle(out);
  }
  /** text lines of a PDF: a date first, amounts last; the running balance tells money in from money out */
  function fromLines(lines) {
    const out = []; let opening = NaN, cur = null;
    const AMT = /(?<![\d.\/])[₹]?\s?-?(\d[\d,]*\.\d{2})(?!\d)\s*(cr|dr)?\b\.?/gi;
    for (const line of lines) {
      const s = line.trim(), m = s.match(new RegExp('^(?:\\d{1,4}\\s+)?' + DATE.source, 'i')), date = m && parseDate(m[1]);
      const nums = [...s.matchAll(AMT)].map(x => ({ v: num(x[1]), k: (x[2] || '').toLowerCase(), i: x.index })).filter(x => x.v);
      if (/opening balance|balance b\/?f|brought forward|\bb\/f\b/i.test(s) && nums.length) { opening = nums.at(-1).v; cur = null; continue; }
      if (/closing balance|statement summary|page \d+|^total\b|grand total|generated on|carried forward/i.test(s)) { cur = null; continue; }
      if (date && nums.length) {
        const two = nums.length > 1, amt = two ? nums.at(-2) : nums[0], bal = two ? nums.at(-1).v * (nums.at(-1).k === 'dr' ? -1 : 1) : NaN;
        const note = s.slice(m[0].length, amt.i).replace(new RegExp('^[\\s|:\\-]*(?:' + DATE.source + ')?(\\s*\\d{1,2}:\\d{2}(:\\d{2})?)?', 'i'), '').replace(/[|₹]/g, ' ').replace(new RegExp('\\s+' + DATE.source + '\\s*$', 'i'), '');
        const k = amt.k || (two ? '' : nums[0].k);
        cur = row(date, note, amt.v, k === 'cr' ? 'in' : 'out', bal, !!k); out.push(cur);
      } else if (cur && s && !date && !nums.length && cur.note.length < 110 && /[a-z]/i.test(s) && s.length < 90) cur.note = (cur.note + ' ' + s).trim().slice(0, 160);
      else if (!s) cur = null;
    }
    return settle(out, opening);
  }
  function settle(rows, opening = NaN) {
    if (rows.length > 1 && rows[0].date > rows.at(-1).date) rows.reverse();   // newest first: turn round
    let prev = opening;
    for (const r of rows) {
      if (r.balance != null && Number.isFinite(prev)) { const d = r.balance - prev; if (Math.abs(Math.abs(d) - r.amount) < 0.02) { r.dir = d > 0 ? 'in' : 'out'; r.sure = true; } }
      if (!r.sure && /salary|refund|cashback|interest|credited|payment received|neft cr|deposit/i.test(r.note)) r.dir = 'in';
      if (r.balance != null) prev = r.balance;
    }
    return rows;
  }
  /** a small CSV reader: quotes, commas, tabs or semicolons */
  function csv(text) {
    const head = text.slice(0, 4000), sep = [',', '\t', ';', '|'].map(s => [head.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = [[]]; let f = '', q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"' && !f.trim()) { q = true; f = ''; } else if (c === sep) { rows.at(-1).push(f.trim()); f = ''; } else if (c === '\n') { rows.at(-1).push(f.trim()); f = ''; rows.push([]); } else if (c !== '\r') f += c; }
    rows.at(-1).push(f.trim()); return rows;
  }
  const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(36) + (a >>> 0).toString(36); };
  /** same line, same id: a statement added twice, or two that overlap, never counts twice */
  function stage(rows, acc, existing, learned) {
    const seen = {}, ids = new Set(existing.map(t => t.id)), used = new Set();
    const made = rows.map(r => {
      const k = [acc, r.date, r.amount, r.dir, r.note.toLowerCase().replace(/\W/g, '')].join('|'); seen[k] = (seen[k] || 0) + 1;
      return 's' + hash(k + '|' + seen[k]);
    });
    made.forEach(id => ids.has(id) && used.add(id));
    return rows.map((r, i) => {
      const id = made[i], cat = categorise(r.note, r.dir, learned);
      const twin = ids.has(id) ? null : existing.find(t => !t.src && !used.has(t.id) && t.amount === r.amount && t.dir === r.dir && (!t.acc || t.acc === acc) && Math.abs(dayGap(t.date, r.date)) <= 2);
      // the same line out of another file type (PDF, then Excel) is worded differently
      const same = ids.has(id) || twin ? null : existing.find(t => t.src && !used.has(t.id) && t.acc === acc && t.date === r.date && t.amount === r.amount && t.dir === r.dir);
      if (twin || same) used.add((twin || same).id);
      const saved = ids.has(id) || !!same;
      return { ...r, id, cat, dup: saved ? 'saved' : twin ? 'manual' : '', on: !saved && !twin };
    });
  }
  const redact = s => s.replace(/[\w.+-]+@[\w-]+\.[a-z.]+/gi, 'email').replace(/\d[\d ]{7,}\d/g, '#').replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '#');

  /* ---------- sums ---------- */
  const sum = (l, f = t => t.amount) => Math.round(l.reduce((a, t) => a + f(t), 0) * 100) / 100;
  function month(txs, m, today, plan = {}, bills = []) {
    const list = txs.filter(t => t.date.startsWith(m)), ex = list.filter(t => t.type === 'expense'), days = daysIn(m), now = today.slice(0, 7);
    const day = m < now ? days : m > now ? 0 : +today.slice(8), spent = sum(ex), income = sum(list.filter(t => t.type === 'income'));
    const cats = {}; for (const t of ex) cats[t.cat] = Math.round(((cats[t.cat] || 0) + t.amount) * 100) / 100;
    const daily = Array(days + 1).fill(0); for (const t of ex) daily[+t.date.slice(8)] += t.amount;
    const due = m === now ? bills.filter(b => b.next.startsWith(m) && kindOf(b.cat) === 'expense') : [], dueSum = sum(due);
    const fixed = sum(ex.filter(t => FIXED.includes(t.cat))), rate = day ? (spent - fixed) / day : 0;
    const projected = m === now ? Math.round(spent + rate * (days - day) + dueSum) : spent, budget = plan.budget || 0, left = budget - spent;
    const caps = Object.entries(plan.caps || {}).map(([cat, cap]) => { const s = cats[cat] || 0, n = ex.filter(t => t.cat === cat).length, r = day ? s / day : 0;
      const hit = m === now && s < cap && day >= 5 && n >= 3 && !FIXED.includes(cat) && r * days > cap ? Math.min(days, Math.max(day + 1, Math.ceil(cap / r))) : 0;
      return { cat, cap, spent: s, pct: cap ? s / cap : 0, hit, state: s > cap ? 'over' : hit || s >= cap * 0.9 ? 'warn' : 'ok' }; }).sort((a, b) => b.pct - a.pct);
    const free = day ? daily.slice(1, day + 1).filter(v => !v).length : 0;
    return { list, spent, income, saved: Math.round((income - spent) * 100) / 100, cats, daily, days, day, due, dueSum, projected, budget, left, perDay: m === now ? Math.max(0, Math.floor((left - dueSum) / (days - day + 1))) : 0, caps, free, sorted: Object.entries(cats).sort((a, b) => b[1] - a[1]) };
  }
  /** balance = what the bank last said, plus everything after that */
  function balance(a, txs) {
    let b = a.balance || 0; const s = a.type === 'card' ? -1 : 1;
    for (const t of txs) { if (t.date < a.asOf || (t.date === a.asOf && (t.src || (t.createdAt || 0) <= (a.setAt || 0)))) continue; if (t.acc === a.id) b += s * (t.dir === 'in' ? t.amount : -t.amount); if (t.toAcc === a.id) b += s * t.amount; }
    return Math.round(b * 100) / 100;
  }
  function recurring(txs, bills) {
    const g = {}; for (const t of txs) if (t.type === 'expense' && !['food', 'groceries', 'cash', 'transport'].includes(t.cat)) { const k = merchant(t.note); if (k) (g[k] ||= []).push(t); }
    return Object.entries(g).map(([k, l]) => { l.sort((a, b) => (a.date < b.date ? 1 : -1)); const ms = new Set(l.map(t => t.date.slice(0, 7))), last = l[0], ok = ms.size >= 2 && l.length <= ms.size + 1 && l.every(t => Math.abs(t.amount - last.amount) <= last.amount * 0.2); return ok && !bills.some(b => merchant(b.name) === k || b.key === k) ? { key: k, last, months: ms.size } : null; }).filter(Boolean);
  }
  return { CATS, kindOf, catsFor, iso, daysIn, addMonth, addDays, dayGap, nextMonthly, parseDate, num, title, merchant, categorise, quick, fromTable, fromLines, csv, stage, redact, sum, month, balance, recurring, hash };
})();
if (typeof module !== 'undefined') module.exports = Core;
