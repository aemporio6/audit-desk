/* Audit Desk engine — pure functions, runs in browser and Node. Money is kept in pence (integers). */
(function (G) {
'use strict';
const AD = {};
AD.VERSION = '1.0.0';

// ---------- small helpers ----------
const P = x => { const n = num(x); return n === null ? 0 : Math.round(n * 100); };
function num(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim();
  if (!s || s === '--' || s === '-' || /^#(DIV|N\/A|VALUE|REF)/i.test(s)) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/[£$€]|GBP|USD|EUR|US|AU|CA|C\$|A\$/gi, '').replace(/\s/g, '');
  if (/^-?[\d.]+,\d{1,2}$/.test(s) && s.indexOf('.') > -1 && s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  s = s.replace(/,/g, '');
  if (s.endsWith('-')) { neg = !neg; s = s.slice(0, -1); }
  if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
  const n = parseFloat(s);
  return neg ? -n : n;
}
AD.num = num; AD.P = P;
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
AD.norm = norm;
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
// returns 'YYYY-MM-DD' or null. dmy = prefer day-first for 01/02/2026
function parseDate(v, dmy = true) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return iso(v.getFullYear(), v.getMonth(), v.getDate());
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  const s = String(v).trim();
  let m;
  if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return iso(+m[1], +m[2] - 1, +m[3]);
  if ((m = s.match(/^(\d{1,2})[\s\-\/.]([A-Za-z]{3,9})[\s\-\/.,]+(\d{2,4})/))) { const mo = MON[m[2].toLowerCase().slice(0, 4)] ?? MON[m[2].toLowerCase().slice(0, 3)]; if (mo !== undefined) return iso(yr(m[3]), mo, +m[1]); }
  if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{2,4})/))) { const mo = MON[m[1].toLowerCase().slice(0, 4)] ?? MON[m[1].toLowerCase().slice(0, 3)]; if (mo !== undefined) return iso(yr(m[3]), mo, +m[2]); }
  if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) {
    let d = +m[1], mo = +m[2];
    if (!dmy || mo > 12) { if (d <= 12) { const t = d; d = mo; mo = t; } }
    return iso(yr(m[3]), mo - 1, d);
  }
  return null;
}
const yr = y => { y = +y; return y < 100 ? 2000 + y : y; };
const dim = (y, m) => [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m];
function iso(y, m, d) { if (m < 0 || m > 11 || d < 1 || d > dim(y, m)) return null; return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
AD.parseDate = parseDate;
const monthOf = d => d ? d.slice(0, 7) : null;
AD.monthOf = monthOf;
AD.addMonths = (m, k) => { let [y, mo] = m.split('-').map(Number); mo += k; while (mo > 12) { mo -= 12; y++; } while (mo < 1) { mo += 12; y--; } return `${y}-${String(mo).padStart(2, '0')}`; };
const ORDER_RE = /\b\d{2}-\d{5}-\d{5}\b/;
AD.ORDER_RE = ORDER_RE;
const cleanOrder = v => { const m = String(v == null ? '' : v).match(ORDER_RE); return m ? m[0] : null; };
AD.cleanOrder = cleanOrder;

// ---------- CSV ----------
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const first = text.slice(0, 5000).split(/\r?\n/).slice(0, 15).join('\n');
  const delim = [',', ';', '\t', '|'].map(d => [d, (first.match(new RegExp(d === '|' ? '\\|' : d, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"' && f === '') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
AD.parseCSV = parseCSV;

// Read any file into sheets [{name, rows}] . XLSX global (SheetJS) used for spreadsheets.
// what a file really is, from its first bytes (names and extensions can be anything)
AD.sniff = function (data) {
  if (!data || typeof data === 'string') return null;
  const u = data instanceof Uint8Array ? data : new Uint8Array(data.buffer || data, 0, Math.min(32, data.byteLength || 0));
  const b = i => u[i], str = (i, n) => String.fromCharCode(...u.slice(i, i + n));
  if (u.length < 4) return null;
  if (b(0) === 0x89 && str(1, 3) === 'PNG') return 'image';
  if (b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF) return 'image';
  if (str(0, 3) === 'GIF' || str(0, 2) === 'BM') return 'image';
  if (str(0, 4) === 'RIFF' && str(8, 4) === 'WEBP') return 'image';
  if (str(4, 4) === 'ftyp' && /heic|heix|hevc|mif1|msf1|avif/.test(str(8, 4))) return 'image';
  if ((b(0) === 0x49 && b(1) === 0x49 && b(2) === 0x2A) || (b(0) === 0x4D && b(1) === 0x4D && b(3) === 0x2A)) return 'image';
  if (str(0, 4) === '%PDF') return 'pdf';
  return null;
};
AD.readFile = function (name, data) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const sn = AD.sniff(data);
  if (sn === 'image' || (!sn && ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'heic', 'heif', 'bmp', 'tif', 'tiff', 'avif'].includes(ext))) return { type: 'image', sheets: [] };
  if (sn === 'pdf' || (!sn && ext === 'pdf')) return { type: 'pdf', sheets: [] };
  if (['csv', 'txt', 'tsv'].includes(ext) || typeof data === 'string') {
    const text = typeof data === 'string' ? data : decodeText(data);
    return { type: 'table', sheets: [{ name: name, rows: parseCSV(text) }] };
  }
  const X = G.XLSX;
  if (!X) throw new Error('Spreadsheet reader not loaded');
  const wb = X.read(data, { type: 'array', cellDates: true });
  return { type: 'table', sheets: wb.SheetNames.map(n => ({ name: n, rows: X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }) })) };
};
function decodeText(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('windows-1252').decode(u8); }
}
// currency-aware minor units (GBP/USD/EUR/PKR have 2 decimals, JPY 0, KWD/BHD 3)
AD.MINOR = { GBP: 2, USD: 2, EUR: 2, AUD: 2, CAD: 2, PKR: 2, INR: 2, AED: 2, CNY: 2, JPY: 0, KRW: 0, KWD: 3, BHD: 3, OMR: 3 };
AD.minorDigits = c => (AD.MINOR[String(c || 'GBP').toUpperCase()] ?? 2);
AD.toMinor = (v, c) => { const d = AD.minorDigits(c), n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? Math.round(+(n * Math.pow(10, d)).toFixed(6)) : null; };
AD.sha256 = async function (data) { // real file identity (Web Crypto); FNV below stays only as the fast legacy id
  const u8 = typeof data === 'string' ? new TextEncoder().encode(data) : (data instanceof Uint8Array ? data : new Uint8Array(data));
  const subtle = (typeof crypto !== 'undefined' && crypto.subtle) || require('crypto').webcrypto.subtle;
  return Array.from(new Uint8Array(await subtle.digest('SHA-256', u8))).map(b => b.toString(16).padStart(2, '0')).join('');
};
AD.hash = function (data) { // FNV-1a 53-bit over bytes or string
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  const u8 = typeof data === 'string' ? new TextEncoder().encode(data) : (data instanceof Uint8Array ? data : new Uint8Array(data));
  for (let i = 0; i < u8.length; i++) { const c = u8[i]; h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + '-' + u8.length;
};

// ---------- column finder ----------
// syn: list of header names (normalised compare). returns index or -1
function findCol(header, syns, avoid) {
  const H = header.map(h => norm(h));
  for (const s of syns) { const i = H.indexOf(norm(s)); if (i > -1 && !(avoid && avoid.includes(i))) return i; }
  for (const s of syns) { const n = norm(s); if (n.length < 4) continue; const i = H.findIndex((h, k) => h && h.includes(n) && !(avoid && avoid.includes(k))); if (i > -1) return i; }
  return -1;
}
AD.findCol = findCol;
function headerRow(rows, test, maxScan = 40) {
  for (let i = 0; i < Math.min(rows.length, maxScan); i++) if (test(rows[i] || [], i)) return i;
  return -1;
}

// ---------- FORMAT LIBRARY (recognisers) ----------
// Each recogniser: {kind, label, platform, detect(sheet,fileName)->score 0..1, parse(sheet,fileName)->result}
const TXN_COLS = ['Transaction creation date', 'Type', 'Order number', 'Legacy order ID', 'Buyer username', 'Buyer name', 'Post to city', 'Post to province/region/state', 'Post to postcode', 'Post to country', 'Net amount', 'Payout currency', 'Payout date', 'Payout ID', 'Payout method', 'Payout status', 'Reason for hold', 'Item ID', 'Transaction ID', 'Item title', 'Custom label', 'Quantity', 'Item subtotal', 'Postage and packaging', 'Seller collected tax', 'eBay collected tax', 'Seller specified VAT rate', 'Final value fee – fixed', 'Final value fee – variable', 'Regulatory operating fee', "Very high 'item not as described' fee", 'Below standard performance fee', 'International fee', 'Gross transaction amount', 'Transaction currency', 'Exchange rate', 'Reference ID', 'Description'];
const FEES = ['Final value fee – fixed', 'Final value fee – variable', 'Regulatory operating fee', "Very high 'item not as described' fee", 'Below standard performance fee', 'International fee'];
const FEE_KEY = ['fvfFixed', 'fvfVar', 'reg', 'inad', 'below', 'intl'];
const USED_TXN = new Set(['Transaction creation date', 'Type', 'Order number', 'Net amount', 'Payout currency', 'Payout date', 'Payout ID', 'Payout status', 'Reason for hold', 'Item ID', 'Item title', 'Custom label', 'Quantity', 'Item subtotal', 'Postage and packaging', 'eBay collected tax', 'Gross transaction amount', 'Transaction currency', 'Exchange rate', 'Description', 'Post to country', 'Reference ID', 'Transaction ID', ...FEES]);
const KNOWN_TYPES = ['Order', 'Refund', 'Claim', 'Payment dispute', 'Other fee', 'Payout', 'Hold', 'Postage label', 'Shipping label', 'Charge', 'Transfer', 'Adjustment', 'Purchase', 'Secondary payout', 'Withheld tax', 'Reserve'];

const R = [];
AD.FORMATS = R;

R.push({
  kind: 'ebay_txn', label: 'eBay Transaction report', platform: 'eBay',
  detect(sh) { return headerRow(sh.rows, r => norm(r[0]) === 'transactioncreationdate' && r.some(c => norm(c) === 'netamount')) > -1 ? 1 : 0; },
  parse(sh) {
    const rows = sh.rows, hi = headerRow(rows, r => norm(r[0]) === 'transactioncreationdate');
    const meta = {};
    for (let i = 0; i < hi; i++) {
      const k = norm(rows[i][0]);
      if (k === 'seller') meta.seller = String(rows[i][1]).trim();
      if (k === 'startdate') meta.start = parseDate(rows[i][1]);
      if (k === 'enddate') meta.end = parseDate(rows[i][1]);
    }
    const H = rows[hi].map(h => String(h).trim());
    const ix = {}; TXN_COLS.forEach(c => ix[c] = findCol(H, [c]));
    if (ix['Final value fee – fixed'] < 0) ix['Final value fee – fixed'] = findCol(H, ['Final value fee - fixed', 'Final value fee fixed']);
    if (ix['Final value fee – variable'] < 0) ix['Final value fee – variable'] = findCol(H, ['Final value fee - variable', 'Final value fee variable']);
    const unused = H.map((h, i) => ({ h, i })).filter(x => x.h && !TXN_COLS.some(c => ix[c] === x.i && USED_TXN.has(c)));
    const lines = [], aside = [], extra = {};
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.every(c => String(c).trim() === '' )) continue;
      const g = c => { const i = ix[c]; if (i < 0) return null; const v = row[i]; return (v === '--' || v === '' || v == null) ? null : v; };
      const type = String(g('Type') || '').trim();
      const L = {
        r, date: parseDate(g('Transaction creation date')), type, order: g('Order number') ? String(g('Order number')).trim() : null,
        net: P(g('Net amount')), netRaw: g('Net amount') !== null, payCcy: g('Payout currency'), payDate: parseDate(g('Payout date')), payId: g('Payout ID') ? String(g('Payout ID')).trim() : null,
        payStatus: g('Payout status'), hold: g('Reason for hold'), item: g('Item ID') ? String(g('Item ID')).trim() : null, title: g('Item title'), sku: g('Custom label') ? String(g('Custom label')).trim() : null,
        qty: num(g('Quantity')), pc: norm(g('Post to postcode')), buyer: g('Buyer name') || '', sub: P(g('Item subtotal')), post: P(g('Postage and packaging')), tax: P(g('eBay collected tax')),
        gross: P(g('Gross transaction amount')), grossRaw: num(g('Gross transaction amount')), ccy: g('Transaction currency'), rate: num(g('Exchange rate')), desc: String(g('Description') || '').trim(), country: g('Post to country'), ref: g('Reference ID')
      };
      FEES.forEach((c, k) => { L[FEE_KEY[k]] = num(g(c)) || 0; });
      if (!type || !L.date) { aside.push({ row: r + 1, reason: !type ? 'No type' : 'No date', values: row.slice(0, 12) }); continue; }
      if (!KNOWN_TYPES.includes(type)) { L.unknownType = true; aside.push({ row: r + 1, reason: `New line type "${type}" (amount kept in totals)`, values: row.slice(0, 12) }); }
      lines.push(L);
      if (L.order) unused.slice(0, 25).forEach(x => { const v = row[x.i]; if (v === '' || v == null || v === '--') return; const e = extra[x.h] = extra[x.h] || {}; if (e[L.order] === undefined) e[L.order] = v; });
    }
    const month = meta.start ? monthOf(meta.start) : majorityMonth(lines.map(l => l.date));
    return { seller: meta.seller, start: meta.start, end: meta.end, month, lines, unusedCols: unused.map(x => x.h), aside, count: lines.length, extra };
  }
});

R.push({
  kind: 'ebay_orders', label: 'eBay Orders report', platform: 'eBay',
  detect(sh) { return headerRow(sh.rows, r => r.some(c => norm(c) === 'salesrecordnumber') && r.some(c => norm(c) === 'ordernumber')) > -1 ? 1 : 0; },
  parse(sh) {
    const rows = sh.rows, hi = headerRow(rows, r => r.some(c => norm(c) === 'salesrecordnumber'));
    const H = rows[hi].map(h => String(h).trim());
    const c = n => findCol(H, [n]);
    const I = { order: c('Order number'), item: c('Item number'), title: c('Item title'), sku: c('Custom label'), qty: c('Quantity'), sold: c('Sold for'), total: c('Total price'), bp: c('Buyer Protection fee'), tax: c('eBay collected tax'), sale: c('Sale date'), country: c('Post to country'), trk: c('Tracking number'), disp: c('Dispatched on date') };
    let seller = null; const orders = {}, aside = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const t = row.join(' ');
      const sm = t.match(/Seller ID\s*:\s*(\S+)/i); if (sm) { seller = sm[1].trim(); continue; }
      const o = cleanOrder(row[I.order]);
      if (!o) { if (row.some(x => String(x).trim()) && !/record\(s\) downloaded/i.test(t)) aside.push({ row: r + 1, reason: 'No order number', values: row.slice(0, 8) }); continue; }
      const O = orders[o] || (orders[o] = { order: o, items: [], total: 0, ccy: null, bp: 0, tax: 0, sale: null, country: null, trk: null });
      const tp = row[I.total];
      if (tp !== '' && tp != null) { O.total += P(tp); O.ccy = ccyOf(tp); O.bp += P(row[I.bp]); O.tax += P(row[I.tax]); O.sale = parseDate(row[I.sale]); O.country = row[I.country]; }
      if (row[I.trk]) O.trk = String(row[I.trk]);
      if (String(row[I.item] || '').trim()) O.items.push({ item: String(row[I.item]).trim(), title: row[I.title], sku: String(row[I.sku] || '').trim(), qty: num(row[I.qty]) || 0, sold: P(row[I.sold]) });
    }
    const list = Object.values(orders);
    return { seller, month: majorityMonth(list.map(o => o.sale)), orders: list, count: list.length, aside, unusedCols: [] };
  }
});
function ccyOf(s) { s = String(s); if (/US\s*\$/.test(s)) return 'USD'; if (/AU\s*\$/.test(s)) return 'AUD'; if (/C\s*\$/.test(s)) return 'CAD'; if (s.includes('£')) return 'GBP'; if (s.includes('€')) return 'EUR'; if (s.includes('$')) return 'USD'; return 'GBP'; }
function majorityMonth(dates) { const c = {}; dates.filter(Boolean).forEach(d => { const m = monthOf(d); c[m] = (c[m] || 0) + 1; }); const e = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return e ? e[0] : null; }
AD.majorityMonth = majorityMonth;

// VA / dropship sheet: an order-number column + cost column. Headers differ every month, so synonyms.
const VA = {
  order: ['EbayOrder ID', 'Ebay Order ID', 'eBay Order Number', 'Order Id', 'Order ID eBay', 'eBay order', 'Order number', 'Ebay ID', 'Order No', 'Order No.'],
  cost: ['Source Price', 'Net Cost', 'Buying Price', 'Buying Pirce', 'Purchase Price', 'AliExpress Cost', 'AE Cost', 'Cost', 'Total Cost'],
  ae: ['Source Order ID', 'Order #', 'AE Order ID', 'AliExpress Order ID', 'Supplier Order ID', 'ORDER ID', 'Source Id'],
  qty: ['Qty', 'Q', 'Quantity'],
  status: ['Order Status', 'Account Status', 'Status'],
  earn: ['Net sale/Order Earning', 'Payout', 'Net Price', 'Earning', 'Order Earning'],
  trk: ['Tracking ID', 'Tracking', 'Tracking number'],
  sku: ['SKU', 'Custom label'],
  date: ['Date', 'Order date'],
  pay: ['Payment', 'Payment Method', 'Paid by']
};
// the eBay order column: of all columns whose name is an order-number name, the one whose rows hold eBay order numbers
// (a sheet can also have e.g. "Order Number" in a side table of lost orders)
function vaOrderCol(H, rows, hi) {
  const N = new Set(VA.order.map(norm)); const cand = H.map((h, i) => N.has(norm(h)) ? i : -1).filter(i => i > -1); const first = findCol(H, VA.order); if (first > -1 && !cand.includes(first)) cand.push(first);
  let best = -1, bh = 0; cand.forEach(c => { let h = 0; for (let k = hi + 1; k < Math.min(rows.length, hi + 25); k++) if (cleanOrder((rows[k] || [])[c])) h++; if (h > bh) { bh = h; best = c; } });
  return best > -1 ? best : first;
}
function vaHeader(rows) {
  return headerRow(rows, (r, i) => {
    const H = r.map(x => String(x));
    if (findCol(H, VA.order) < 0) return false;
    if (findCol(H, VA.cost) < 0) return false;
    // next rows must contain order numbers in that column
    const oc = vaOrderCol(H, rows, i);
    let hits = 0; for (let k = i + 1; k < Math.min(rows.length, i + 12); k++) if (cleanOrder((rows[k] || [])[oc])) hits++;
    return hits >= 1;
  }, 30);
}
R.push({
  kind: 'va_sheet', label: 'VA order sheet (cost per order)', platform: 'Any',
  detect(sh) { return vaHeader(sh.rows) > -1 ? 0.9 : 0; },
  parse(sh) {
    const refundTab = /return|refund/i.test(sh.name || '');
    const rows = sh.rows, hi = vaHeader(rows); const H = rows[hi].map(x => String(x));
    const oc = vaOrderCol(H, rows, hi);
    // ae column must not be the eBay order column; cost: prefer "Source Price" / "Net Cost" over "Total Cost"
    const ix = { order: oc, cost: findCol(H, VA.cost, [oc]), ae: findCol(H, VA.ae, [oc]), qty: findCol(H, VA.qty), status: findCol(H, VA.status), earn: findCol(H, VA.earn), trk: findCol(H, VA.trk), sku: findCol(H, VA.sku), date: findCol(H, VA.date), pay: findCol(H, VA.pay) };
    // two status columns (Sep-US): take the last one named Order Status
    const st2 = H.map((h, i) => norm(h) === 'orderstatus' ? i : -1).filter(i => i > -1); if (st2.length > 1) ix.status = st2[st2.length - 1];
    const out = [], aside = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const o = cleanOrder(row[oc]);
      if (!o) { if (row.filter(x => String(x).trim()).length >= 3) aside.push({ row: r + 1, reason: 'No eBay order number in this row', values: row.slice(0, 8).map(v => String(v).slice(0, 40)) }); continue; }
      let ae = ix.ae > -1 ? String(row[ix.ae] == null ? '' : (typeof row[ix.ae] === 'number' ? Math.round(row[ix.ae]).toString() : row[ix.ae])).replace(/[^\d]/g, '') : '';
      // an AliExpress order number cut short or spoiled by Excel (e.g. 1.719E+07 or 17190000): not used for matching, shown as spoiled
      if (ae && ix.ae > -1) { const raw = row[ix.ae]; if ((typeof raw === 'number' && ae.length < 15) || /e\+/i.test(String(raw)) || (ae.length < 15 && /000$/.test(ae))) { aside.push({ row: r + 1, reason: `AliExpress order number “${String(raw)}” is cut short or spoiled by Excel, so it is not used to match. Save that column as text.`, values: [] }); ae = ''; } }
      out.push({ row: r + 1, order: o, cost: ix.cost > -1 ? P(row[ix.cost]) : 0, costRaw: ix.cost > -1 ? num(row[ix.cost]) : null, ae: ae.length >= 8 ? ae : '', qty: ix.qty > -1 ? num(row[ix.qty]) : null, status: ix.status > -1 ? String(row[ix.status] || '').trim() : '', earn: ix.earn > -1 ? num(row[ix.earn]) : null, trk: ix.trk > -1 ? String(row[ix.trk] || '').trim() : '', sku: ix.sku > -1 ? String(row[ix.sku] || '').trim() : '', pay: ix.pay > -1 ? String(row[ix.pay] || '').trim() : '', tab: sh.name, row: r + 1 });
    }
    const used = Object.values(ix).filter(i => i > -1);
    const extra = {}; { const un = H.map((h, i) => ({ h: String(h).trim(), i })).filter(x => x.h && !used.includes(x.i)).slice(0, 25); for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; const o = cleanOrder(row[ix.order]); if (!o) continue; un.forEach(x => { const v = row[x.i]; if (v === '' || v == null) return; const e = extra[x.h] = extra[x.h] || {}; if (e[o] === undefined) e[o] = v instanceof Date ? v.toISOString().slice(0, 10) : v; }); } }
    if (refundTab) return { kind: 'ae_refunds', label: 'AliExpress refunds list (from VA)', rows: out.map(x => ({ order: x.order, ae: x.ae, amount: x.cost, status: x.status })), count: out.length, aside, unusedCols: [] };
    return { rows: out, count: out.length, aside, cols: Object.fromEntries(Object.entries(ix).map(([k, i]) => [k, i > -1 ? H[i] : null])), unusedCols: H.filter((h, i) => String(h).trim() && !used.includes(i)), extra };
  }
});

// Marketplace order sheet kept by the VA (OnBuy etc.): Date, Order No, Source Price, Fee, Selling Price, Total Cost, Net Profit per order
R.push({
  kind: 'mkt_orders', label: 'Marketplace order sheet (sale, fee, cost, profit per order)', platform: 'Any',
  _find(sh) { const rows = sh.rows || []; if (/login|password/i.test(sh.name || '')) return null;
    const T = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
    for (let hi = 0; hi < Math.min(12, rows.length); hi++) { const R0 = (rows[hi] || []).map(T), R1 = hi ? (rows[hi - 1] || []).map(T) : []; const n = Math.max(R0.length, R1.length);
      const H = Array.from({ length: n }, (_, i) => R0[i] || ''), H2 = Array.from({ length: n }, (_, i) => R0[i] || R1[i] || '');
      const pick = (syn, ex) => { let i = findCol(H, syn, ex); if (i < 0) i = findCol(H2, syn, ex); return i; };
      const c = { sale: pick(['Selling Price', 'Sale Price', 'Sold for']), cost: pick(['Total Cost']), profit: pick(['Net Profit', 'Profit']) };
      if (c.sale < 0 || (c.cost < 0 && c.profit < 0)) continue;
      const exact = (L, syn) => { for (const s of syn) { const i = L.findIndex(h => AD.norm(h) === AD.norm(s)); if (i > -1) return i; } return -1; };
      c.order = exact(H, ['Order No', 'Order Number', 'Order ID', 'Order No.']); if (c.order < 0) c.order = exact(H2, ['Order No', 'Order Number', 'Order ID', 'Order No.']); if (c.order < 0) continue;
      c.date = exact(H, ['Date', 'Order Date']); if (c.date < 0) c.date = exact(H2, ['Date', 'Order Date']);
      Object.assign(c, { fee: pick(['Onbuy Fee', 'OnBuy Fee', 'Marketplace fee', 'Fees', 'Fee']), src: pick(['Source Price', 'Buying Price', 'Cost Price']), qty: pick(['Qty', 'Quantity']), sku: exact(H, ['SKU']), srcOrder: pick(['Source Order No.', 'Source Order No', 'Source Order']), trk: pick(['Tracking']), status: exact(H2, ['Status']) });
      return { hi, c }; }
    return null; },
  detect(sh) { const f = this._find(sh); if (!f) return 0;
    // eBay order numbers in the order column: it is a VA cost sheet of an eBay shop, read as such
    { const rows = sh.rows || []; let n = 0, eb = 0; for (let r = f.hi + 1; r < Math.min(rows.length, f.hi + 60); r++) { const v = String((rows[r] || [])[f.c.order] == null ? '' : rows[r][f.c.order]).trim(); if (!v) continue; n++; if (cleanOrder(v)) eb++; } if (n >= 3 && eb / n >= 0.6 && vaHeader(rows) > -1) return 0; }
    return f.c.fee > -1 && f.c.cost > -1 && f.c.profit > -1 ? 0.99 : 0.95; },
  parse(sh) {
    const f = this._find(sh), { hi, c } = f, rows = sh.rows, out = [], aside = []; const seen = {}; let errCells = 0;
    const dt = v => { if (v == null || v === '') return null; if (typeof v === 'string') v = v.replace(/(\d{1,2})(st|nd|rd|th)\b/i, '$1'); return AD.parseDate(v); };
    const isErr = v => /^#(REF|VALUE|DIV|N\/A|NAME)/i.test(String(v == null ? '' : v).trim());
    const money = v => { if (v == null || v === '') return null; if (isErr(v)) { errCells++; return null; } const n = num(v); return n == null || isNaN(n) ? null : Math.round(n * 100); };
    const txt = v => String(v == null ? '' : v).trim();
    // totals written by the sheet above the header (e.g. =SUM(...)): kept to compare with the rows
    const totals = {}; ['sale', 'cost', 'profit', 'fee'].forEach(k => { if (c[k] < 0) return; for (let r = 0; r < hi; r++) { const v = (rows[r] || [])[c[k]]; if (isErr(v)) { totals[k] = 'error'; errCells++; break; } const n = num(v); if (v !== '' && v != null && n != null && !isNaN(n)) { totals[k] = Math.round(n * 100); break; } } });
    for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; const o = txt(row[c.order]);
      if (!o || /total/i.test(o)) { if (row.filter(x => txt(x)).length >= 4) aside.push({ row: r + 1, reason: 'No order number in this row', values: row.slice(0, 8).map(v => txt(v).slice(0, 30)) }); continue; }
      const it = { row: r + 1, order: o, date: c.date > -1 ? dt(row[c.date]) : null, sku: c.sku > -1 ? txt(row[c.sku]) : '', qty: c.qty > -1 ? (num(row[c.qty]) || 1) : 1, sale: money(row[c.sale]), fee: c.fee > -1 ? money(row[c.fee]) : null, src: c.src > -1 ? money(row[c.src]) : null, cost: c.cost > -1 ? money(row[c.cost]) : null, profit: c.profit > -1 ? money(row[c.profit]) : null, srcOrder: c.srcOrder > -1 ? txt(row[c.srcOrder]) : '', trk: c.trk > -1 ? txt(row[c.trk]) : '', status: c.status > -1 ? txt(row[c.status]) : '' };
      if (/refund|cancel/i.test(it.trk + ' ' + it.srcOrder)) it.status = it.status ? it.status + ' / ' + (/refund/i.test(it.trk + it.srcOrder) ? 'Refunded' : 'Cancelled') : (/refund/i.test(it.trk + it.srcOrder) ? 'Refunded' : 'Cancelled');
      if (seen[o]) it.dup = true; seen[o] = 1; out.push(it); }
    const cnt = {}; out.map(x => x.date).filter(Boolean).forEach(d => { const m = d.slice(0, 7); cnt[m] = (cnt[m] || 0) + 1; }); const month = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    const shop = String(sh.name || '').replace(/[-–]?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(\s*\+\s*\w+)?(\s*\d{4})?\s*$/i, '').replace(/\s*[-–]\s*$/, '').replace(/\s+/g, ' ').trim();
    return { rows: out, count: out.length, aside, month: month ? month[0] : null, shop: shop && !/^\d{4}$/.test(shop) ? shop : '', totals, errCells, cols: {}, unusedCols: [], extra: {} };
  }
});

// VA order sheet made from the eBay orders list, with the cost typed in a column that has no name (e.g. "farzana sale")
R.push({
  kind: 'va_sheet', label: 'VA order sheet (cost per order)', platform: 'Any',
  _find(sh) {
    const rows = sh.rows || []; for (let hi = 0; hi < Math.min(15, rows.length); hi++) { const H = (rows[hi] || []).map(x => String(x == null ? '' : x)); const oc = findCol(H, VA.order), tc = findCol(H, ['Total price', 'Sold for', 'Total', 'Sale price']); if (oc < 0 || tc < 0) continue;
      const blanks = H.map((h, i) => h.trim() ? -1 : i).filter(i => i > -1 && i > oc); let best = -1, bestScore = 0;
      blanks.forEach(ci => { let n = 0, ok = 0; for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; if (!cleanOrder(row[oc])) continue; const c = num(row[ci]), t = num(row[tc]); if (c == null || isNaN(c)) continue; n++; if (c > 0 && t != null && c <= t * 1.2) ok++; } const sc = n >= 5 ? ok / n : 0; if (sc > bestScore) { bestScore = sc; best = ci; } });
      if (best > -1 && bestScore >= 0.6) return { hi, oc, tc, cc: best, H }; }
    return null;
  },
  detect(sh) { return vaHeader(sh.rows) > -1 ? 0 : (this._find(sh) ? 0.92 : 0); },
  parse(sh) {
    const f = this._find(sh), rows = sh.rows, { hi, oc, cc, H } = f, note = findCol(H, ['My item note', 'Item note', 'Note', 'AliExpress order', 'Source order']), qi = findCol(H, ['Quantity', 'Qty']), si = findCol(H, ['Custom label', 'SKU']), di = findCol(H, ['Sale date', 'Order date', 'Date']);
    const out = [], aside = []; let damaged = 0;
    for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; const o = cleanOrder(row[oc]); if (!o) { if (row.filter(x => String(x).trim()).length >= 3) aside.push({ row: r + 1, reason: 'No eBay order number in this row', values: row.slice(0, 8).map(v => String(v).slice(0, 40)) }); continue; }
      const rawAe = note > -1 ? row[note] : null; let ae = rawAe == null ? '' : (typeof rawAe === 'number' ? Math.round(rawAe).toString() : String(rawAe).trim()); if (/^\d(\.\d+)?E\+\d+$/i.test(ae) || (/^\d{13,}$/.test(ae) && /0{5,}$/.test(ae)) || (/^\d{8,14}$/.test(ae) && /000$/.test(ae))) { damaged++; ae = ''; } else ae = ae.replace(/[^\d]/g, '');
      out.push({ row: r + 1, order: o, cost: P(row[cc]), costRaw: num(row[cc]), ae: ae.length >= 8 ? ae : '', qty: qi > -1 ? num(row[qi]) : null, status: '', earn: null, trk: '', sku: si > -1 ? String(row[si] || '') : '', date: di > -1 ? AD.parseDate(row[di]) : null }); }
    if (damaged) aside.push({ row: 0, reason: `${damaged} AliExpress order numbers were spoiled by Excel (shown like 3.07826E+15), so they cannot be matched. Save the sheet with that column as text.`, values: [] });
    return { rows: out, count: out.length, aside, cols: { order: H[oc], cost: '(column without a name, read as the cost)', ae: note > -1 ? H[note] : null }, unusedCols: [], extra: {}, guessedCost: true };
  }
});

// Own-stock cost list: SKU + a cost column (Total preferred)
R.push({
  kind: 'stock_cost', label: 'Stock cost list (cost per SKU)', platform: 'Any',
  detect(sh) {
    const hi = headerRow(sh.rows, r => { const H = r.map(String); return findCol(H, ['SKU', 'SKUs', 'Custom label', 'Seller SKU']) > -1 && findCol(H, ['Total', 'Total cost', 'Unit cost', 'Cost price', 'Landed cost', 'Cost', 'Buying Price', 'Buying Pirce', 'Purchase Price', 'Source Price']) > -1 && findCol(H, VA.order) < 0 && mkOi(H) < 0; }, 20);
    return hi > -1 ? 0.8 : 0;
  },
  parse(sh) {
    const rows = sh.rows, hi = headerRow(rows, r => { const H = r.map(String); return findCol(H, ['SKU', 'SKUs', 'Custom label', 'Seller SKU']) > -1 && findCol(H, ['Total', 'Total cost', 'Unit cost', 'Cost price', 'Landed cost', 'Cost', 'Buying Price', 'Buying Pirce', 'Purchase Price', 'Source Price']) > -1; }, 20);
    const H = rows[hi].map(String);
    const si = findCol(H, ['SKU', 'SKUs', 'Custom label', 'Seller SKU']); let ci = findCol(H, ['Total', 'Total cost', 'Landed cost', 'Tool Price', 'Unit cost', 'Cost price', 'Unit price', 'Cost', 'Price']); let ui = findCol(H, ['Unit cost', 'Unit price', 'Cost per unit', 'Price per unit']); if (ui < 0 && ci > -1 && /total/i.test(H[ci])) ui = findCol(H, ['Price', 'Cost', 'Buy', 'Buy Price', 'Buying Price', 'Buying Pirce', 'Purchase Price', 'Rate', 'Each'], [ci]); const qi0 = findCol(H, ['Qty', 'Quantity', 'Stock', 'Units']);
    if (ui > -1 && qi0 > -1 && ui !== ci) { let n = 0, line = 0; for (let r = hi + 1; r < Math.min(rows.length, hi + 300); r++) { const q = num((rows[r] || [])[qi0]), u = num((rows[r] || [])[ui]), t = num((rows[r] || [])[ci]); if (q > 1 && u > 0 && t > 0) { n++; if (Math.abs(t - q * u) <= Math.max(0.05, t * 0.02)) line++; } } if (n >= 3 && line / n > 0.6) ci = ui; }
    // a dropship source list (SKU + buying price + sourcing link): the buying price is the cost
    { const bi = findCol(H, ['Buying Price', 'Buying Pirce', 'Purchase Price', 'Source Price', 'Buy Price']), li = findCol(H, ['Sourcing Link', 'Source Link', 'Link', 'AliExpress link', 'Supplier link']); if (bi > -1 && li > -1) ci = bi; else if (ci < 0 && bi > -1) ci = bi; }
    // a listing / pricing sheet (selling price, no buying cost): its prices are not costs
    { const cn = norm(H[ci] || ''); const sellCol = findCol(H, ['Selling Price', 'Sale Price', 'List Price', 'Listing Price', 'Sold for', 'eBay Price', 'Retail Price']) > -1; const costWord = /cost|buy|landed|purchase|source|sourcing|unit/.test(cn);
      if (ci < 0 || (!costWord && (sellCol || /listing|pricing|price\s*list/i.test(sh.name || '')))) return { rows: [], count: 0, aside: [{ row: 0, reason: 'Selling prices, not costs: not used as cost.', values: [] }], unusedCols: [] }; }
    const  qi = qi0, ti = findCol(H, ['Title', 'Product', 'Name', 'Item title']), ai = findCol(H, ['ASIN']);
    const out = [], aside = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; const sku = String(row[si] || '').trim(); const c = num(row[ci]);
      if (!sku) continue;
      if (cleanOrder(sku) || /^\d{4}-\d{2}-\d{2}/.test(sku) || /^[\d.,\s£$-]+$/.test(sku) || /^(pending|actual|total|sku)\b/i.test(sku)) continue; // an order number, date, amount or label in the SKU column is not a SKU
      if (c === null) { aside.push({ row: r + 1, reason: 'SKU without cost', values: row.slice(0, 6) }); continue; }
      out.push({ sku, cost: Math.round(c * 100), qty: qi > -1 ? num(row[qi]) : null, title: ti > -1 ? row[ti] : '', asin: ai > -1 ? row[ai] : '', tab: sh.name, row: r + 1 });
    }
    return { rows: out, count: out.length, aside, unusedCols: [] };
  }
});

// Money statements: Wise / PayPal / Payoneer / UK banks / cards. Date + amount (or in/out) + description.
const ST = {
  date: ['Date', 'Transaction date', 'Completed Date', 'Started Date', 'Booking date', 'Posting date', 'Created on', 'Date Time', 'Value date', 'Txn date'],
  amount: ['Amount', 'Gross', 'Net', 'Value', 'Transaction amount', 'Amount (GBP)', 'Amount GBP', 'Source amount (after fees)'],
  in: ['Paid in', 'Money in', 'Credit', 'Credit amount', 'In'],
  out: ['Paid out', 'Money out', 'Debit', 'Debit amount', 'Out'],
  desc: ['Description', 'Details', 'Merchant', 'Name', 'Payee', 'Narrative', 'Memo', 'Reference', 'Transaction description', 'Payment reference', 'Counterparty', 'Item Title'],
  ccy: ['Currency', 'Ccy', 'Source currency'],
  id: ['TransferWise ID', 'ID', 'Transaction ID', 'Reference ID', 'Receipt ID']
};
function stmtHeader(rows) {
  return headerRow(rows, r => { const H = r.map(String); return findCol(H, ST.date) > -1 && (findCol(H, ST.amount) > -1 || (findCol(H, ST.in) > -1 && findCol(H, ST.out) > -1)) && findCol(H, ST.desc) > -1 && findCol(H, VA.order) < 0 && norm(r[0]) !== 'transactioncreationdate'; }, 25);
}
function stmtSource(H, name) {
  const h = H.map(norm).join('|'), n = norm(name);
  if (h.includes('transferwiseid') || n.includes('wise')) return 'Wise';
  if (h.includes('balanceimpact') || n.includes('paypal') || (h.includes('gross') && h.includes('fee') && h.includes('net'))) return 'PayPal';
  if (n.includes('payoneer')) return 'Payoneer';
  if (h.includes('startedate') || n.includes('revolut')) return 'Revolut';
  if (n.includes('monzo') || h.includes('emoji')) return 'Monzo';
  if (n.includes('starling') || h.includes('counterparty')) return 'Starling';
  if (n.includes('tide')) return 'Tide';
  if (n.includes('barclay')) return 'Barclays';
  if (n.includes('hsbc')) return 'HSBC';
  if (n.includes('lloyds')) return 'Lloyds';
  if (n.includes('natwest')) return 'NatWest';
  return 'Bank / card';
}
R.push({
  kind: 'statement', label: 'Bank / Wise / PayPal / card statement', platform: 'Money',
  detect(sh) { return stmtHeader(sh.rows) > -1 ? 0.7 : 0; },
  parse(sh, fileName) {
    const rows = sh.rows, hi = stmtHeader(rows), H = rows[hi].map(String);
    const di = findCol(H, ST.date), ai = findCol(H, ST.amount), ii = findCol(H, ST.in), oi = findCol(H, ST.out), dsc = findCol(H, ST.desc), ci = findCol(H, ST.ccy), idi = findCol(H, ST.id);
    const extra = findCol(H, ['Payee name', 'Merchant', 'Counterparty', 'Name'], [dsc]);
    // decide date order: if any first part > 12 → dmy ; if any second part > 12 → mdy
    let dmy = true; for (let r = hi + 1; r < Math.min(rows.length, hi + 200); r++) { const m = String((rows[r] || [])[di] || '').match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-]/); if (m) { if (+m[2] > 12) { dmy = false; break; } if (+m[1] > 12) { dmy = true; break; } } }
    const out = [], aside = [];
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; const d = parseDate(row[di], dmy);
      let a = ai > -1 ? num(row[ai]) : null;
      if (a === null && (ii > -1 || oi > -1)) { const i = num(row[ii]) || 0, o = num(row[oi]) || 0; if (i || o) a = i - Math.abs(o); }
      if (!d || a === null) { if (row.some(x => String(x).trim())) aside.push({ row: r + 1, reason: !d ? 'No date' : 'No amount', values: row.slice(0, 6) }); continue; }
      const desc = [row[dsc], extra > -1 ? row[extra] : ''].filter(Boolean).join(' · ');
      out.push({ date: d, amount: Math.round(a * 100), desc: String(desc).trim(), ccy: ci > -1 ? String(row[ci] || '').trim() : '', id: idi > -1 ? String(row[idi] || '') : '', row: r + 1 });
    }
    const dates = out.map(x => x.date).sort();
    return { source: stmtSource(H, fileName || ''), rows: out, count: out.length, start: dates[0], end: dates[dates.length - 1], month: majorityMonth(dates), aside, unusedCols: [] };
  }
});

// AliExpress order export (DSers / AutoDS / extensions): 15-16 digit order id + amount
R.push({
  kind: 'ae_orders', label: 'AliExpress / supplier orders', platform: 'AliExpress',
  detect(sh) {
    const hi = headerRow(sh.rows, r => { const H = r.map(String); return findCol(H, ['Order ID', 'Order Number', 'AliExpress Order ID', 'Supplier Order Number', 'AE Order No']) > -1 && findCol(H, ['Order Amount', 'Total', 'Amount', 'Cost', 'Order total', 'Product cost']) > -1; }, 15);
    if (hi < 0) return 0;
    const H = sh.rows[hi].map(String), oi = findCol(H, ['Order ID', 'Order Number', 'AliExpress Order ID', 'Supplier Order Number', 'AE Order No']);
    let hits = 0; for (let r = hi + 1; r < Math.min(sh.rows.length, hi + 10); r++) if (/^\d{14,17}$/.test(String((sh.rows[r] || [])[oi]).replace(/\D/g, ''))) hits++;
    const strong = findCol(H, ['Store name']) > -1 || findCol(H, ['Buyer account']) > -1 || H.some(h => /aliexpress/i.test(h)) || sh.rows.slice(hi + 1, hi + 6).some(r => (r || []).some(c => /aliexpress\.com/i.test(String(c))));
    return hits ? (strong ? 0.97 : 0.75) : 0;
  },
  parse(sh) {
    const rows = sh.rows, hi = headerRow(rows, r => findCol(r.map(String), ['Order ID', 'Order Number', 'AliExpress Order ID', 'Supplier Order Number', 'AE Order No']) > -1, 15), H = rows[hi].map(String);
    const bi = findCol(H, ['Buyer full name', 'Contact name', 'Receiver name', 'Buyer name']), pi = findCol(H, ['Buyer postcode', 'Postcode', 'Zip', 'Post code', 'Zip code']), ri = findCol(H, ['Refund / dispute status', 'Refund status', 'Dispute status']), ipi = findCol(H, ['Item price']), iqi = findCol(H, ['Item quantity']);
    const oi = findCol(H, ['Order ID', 'Order Number', 'AliExpress Order ID', 'Supplier Order Number', 'AE Order No']), ai = findCol(H, ['Order Amount', 'Total', 'Amount', 'Order total', 'Cost', 'Product cost']), di = findCol(H, ['Order date', 'Order time', 'Date', 'Created']), si = findCol(H, ['Status', 'Order status']), ei = findCol(H, ['eBay order', 'Store order', 'Platform order', 'Store Order Number']);
    const li = findCol(H, ['Buyer account', 'Account', 'Login']); const out = [];
    const by = {};
    for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; const id = String(row[oi] || '').replace(/\D/g, ''); if (id.length < 12) continue; let x = by[id]; if (!x) { x = by[id] = { ae: id, amount: P(row[ai]), items: 0, date: parseDate(row[di]), status: si > -1 ? String(row[si] || '') : '', refund: ri > -1 ? String(row[ri] || '') : '', buyer: bi > -1 ? String(row[bi] || '') : '', pc: pi > -1 ? norm(row[pi]) : '', order: ei > -1 ? cleanOrder(row[ei]) : null, login: li > -1 ? String(row[li] || '').trim().toLowerCase() : '' }; out.push(x); } if (ipi > -1) x.items += Math.round((num(row[ipi]) || 0) * (num(row[iqi]) || 1) * 100); }
    out.forEach(x => { if (!x.amount && x.items) x.amount = x.items; });
    return { rows: out, count: out.length, aside: [], unusedCols: [] };
  }
});

// Stock count (stock take): SKU + counted quantity, no cost column
R.push({
  kind: 'stock_count', label: 'Stock count (what is on the shelf)', platform: 'Any',
  detect(sh, name) {
    const hi = headerRow(sh.rows, r => { const H = r.map(String); return findCol(H, ['SKU', 'Custom label', 'Seller SKU']) > -1 && findCol(H, ['Counted', 'Count', 'Stock count', 'On hand', 'In stock', 'Qty', 'Quantity', 'Stock']) > -1 && findCol(H, ['Total', 'Total cost', 'Unit cost', 'Cost price', 'Landed cost', 'Cost', 'Price', 'Unit price', 'Order number', 'Order ID', 'Sales record number']) < 0; }, 15);
    if (hi < 0) return 0; return /count|stock ?take|inventory|shelf|warehouse/i.test(name + ' ' + sh.name) ? 0.85 : 0.6;
  },
  parse(sh) {
    const rows = sh.rows, hi = headerRow(rows, r => { const H = r.map(String); return findCol(H, ['SKU', 'Custom label', 'Seller SKU']) > -1 && findCol(H, ['Counted', 'Count', 'Stock count', 'On hand', 'In stock', 'Qty', 'Quantity', 'Stock']) > -1; }, 15), H = rows[hi].map(String);
    const si = findCol(H, ['SKU', 'Custom label', 'Seller SKU']), qi = findCol(H, ['Counted', 'Count', 'Stock count', 'On hand', 'In stock', 'Qty', 'Quantity', 'Stock']), di = findCol(H, ['Date', 'Counted on', 'Count date']);
    const out = [], aside = []; let date = null;
    for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; const sku = String(row[si] || '').trim(); if (!sku) continue; const q = num(row[qi]); if (q === null) { aside.push({ row: r + 1, reason: 'SKU without a counted quantity', values: row.slice(0, 6) }); continue; } if (di > -1 && !date) date = parseDate(row[di]); out.push({ sku, qty: q, row: r + 1 }); }
    return { rows: out, count: out.length, date, aside, unusedCols: [] };
  }
});

const mkOi = H => { let i = findCol(H, MK_ORDER); if (i > -1) return i; const n = H.map(norm); return n.findIndex(h => ['order', 'ordername', 'orderreference', 'suborderid'].includes(h)); };
const MK_ORDER = ['Order/adjustment ID', 'Order ID', 'order id', 'Order Number', 'amazon-order-id', 'order-id', 'Order No', 'Related order ID'];
// Other marketplaces: basic sales file (OnBuy, TikTok Shop, Amazon, Temu, Shopify…) — order id + date + amount
const MK = [
  { platform: 'OnBuy', test: h => h.includes('onbuy') || (h.includes('orderid') && h.includes('commission') && h.includes('sitename')) },
  { platform: 'Temu', test: h => h.includes('temu') || h.includes('parentorderid') },
  { platform: 'TikTok Shop', test: h => h.includes('settlementamount') || (h.includes('orderid') && h.includes('tiktok')) || h.includes('skuunitoriginalprice') },
  { platform: 'Amazon', test: h => h.includes('amazonorderid') || h.includes('settlementid') || h.includes('marketplacefacilitatortax') },
  { platform: 'Temu', test: h => h.includes('temu') || h.includes('parentorderid') },
  { platform: 'Shopify', test: h => (h.includes('financialstatus') && h.includes('fulfillmentstatus')) || (h.includes('payoutid') && (h.includes('cardbrand') || h.includes('presentmentamount'))) },
  { platform: 'Etsy', test: h => h.includes('etsy') || (h.includes('saledate') && h.includes('orderid') && h.includes('ordervalue')) || h.includes('feestaxes') }
];
R.push({
  kind: 'market_sales', label: 'Marketplace sales / settlement file', platform: 'Other',
  detect(sh, name) {
    const hi = headerRow(sh.rows, r => { const H = r.map(String); return mkOi(H) > -1 && findCol(H, ['Total', 'Amount', 'Order total', 'Settlement amount', 'Total settlement amount', 'Order value', 'item-price', 'Gross', 'Price']) > -1; }, 15);
    if (hi < 0) return 0; const h = sh.rows[hi].map(norm).join('|') + norm(name);
    return MK.some(m => m.test(h)) ? 0.85 : 0.5;
  },
  parse(sh, name) {
    const rows = sh.rows, hi = headerRow(rows, r => mkOi(r.map(String)) > -1, 15), H = rows[hi].map(String);
    const h = H.map(norm).join('|') + norm(name); const platform = (MK.find(m => m.test(h)) || { platform: 'Other marketplace' }).platform;
    const oi = mkOi(H), ai = findCol(H, ['Total settlement amount', 'Settlement amount', 'Order total', 'Total', 'Order value', 'Amount', 'item-price', 'Gross', 'Price']), di = findCol(H, ['Order date', 'Created time', 'purchase-date', 'Date', 'Sale date', 'Order created time', 'posted-date']), fi = findCol(H, ['Commission', 'Fees', 'Total fees', 'Platform commission', 'Referral fee']), ki = findCol(H, ['SKU', 'Seller SKU', 'sku']), qi = findCol(H, ['Quantity', 'Qty', 'quantity-purchased']);
    const C = n => findCol(H, n), ti = C(['type', 'Transaction type', 'Type']), sales = [C(['product sales', 'Product sales', 'Total revenue', 'Sales Amount', 'Subtotal after seller discounts', 'Item price', 'item-price', 'Sale price', 'Gross sales', 'Product price'])].filter(i => i > -1), post = [C(['postage credits', 'shipping credits', 'Shipping fee paid by buyer', 'Shipping price', 'shipping-price'])].filter(i => i > -1 && !sales.includes(i)), feeC = ['selling fees', 'fba fees', 'other transaction fees', 'Total fees', 'Transaction fee', 'TikTok Shop commission fee', 'Commission', 'Referral fee', 'Platform commission', 'Affiliate commission', 'Fees', 'Fee', 'Fees & Taxes'].map(n => C([n])).filter((i, k, a) => i > -1 && a.indexOf(i) === k && i !== ai && !sales.includes(i)), totC = C(['total', 'Total settlement amount', 'Settlement amount', 'Net', 'Net amount', 'Payout amount']), taxC = [C(['product sales tax', 'marketplace withheld tax', 'VAT'])].filter(i => i > -1);
    const feeList = feeC.filter(i => !['Total fees', 'Fees'].includes(H[i]) || feeC.length === 1);
    const rfC = C(['Refund Amount', 'Refunded amount', 'Refund']), dataRows = rows.slice(hi + 1);
    // fee columns that only hold positive numbers are charges: make them negative
    const flip = {}; feeList.forEach(i => { flip[i] = dataRows.some(r => P((r || [])[i]) < 0) ? 1 : -1; });
    const out = [];
    for (let r = hi + 1; r < rows.length; r++) { const row = rows[r] || []; const id = String(row[oi] || '').trim(); const type = ti > -1 ? String(row[ti] || '').trim() : ''; if (!id && !/transfer|payout|deposit|withdraw|service fee|subscription|adjust|fee/i.test(type) && !(totC > -1 && P(row[totC]))) continue;
      const s = sales.reduce((a, i) => a + P(row[i]), 0) + post.reduce((a, i) => a + P(row[i]), 0), f = feeList.reduce((a, i) => a + (flip[i] < 0 ? -Math.abs(P(row[i])) : P(row[i])), 0), tot = totC > -1 ? P(row[totC]) : null, rf = rfC > -1 ? -Math.abs(P(row[rfC])) : 0;
      out.push({ row: r + 1, order: id, type, refund: rf, sales: s, fees: f, tax: taxC.reduce((a, i) => a + P(row[i]), 0), total: tot, amount: P(row[ai]), fee: fi > -1 ? P(row[fi]) : f, date: parseDate(row[di]), sku: ki > -1 ? String(row[ki]) : '', qty: qi > -1 ? num(row[qi]) : null }); }
    return { platform, rows: out, count: out.length, month: majorityMonth(out.map(x => x.date)), aside: [], unusedCols: [] };
  }
});

// Recognise one sheet: best recogniser or unknown
AD.recognise = function (sheet, fileName) {
  let best = null;
  for (const f of R) { let s = 0; try { s = f.detect(sheet, fileName || ''); } catch (e) { s = 0; } if (s > 0 && (!best || s > best.s)) best = { f, s }; }
  if (!best) return { kind: 'unknown', label: 'Unknown layout', score: 0 };
  let res; try { res = best.f.parse(sheet, fileName || ''); } catch (e) { return { kind: 'unknown', label: 'Could not read: ' + e.message, score: 0 }; }
  return Object.assign({ kind: best.f.kind, label: best.f.label, platform: res.platform || best.f.platform, score: best.s }, res, res.kind ? { kind: res.kind, label: res.label } : {});
};
// Whole file → parts (one per sheet that was recognised) + unknown sheets
AD.ingest = function (name, data) {
  const f = AD.readFile(name, data);
  if (f.type === 'image') { const st = /statement|bank|lloyds?|barclays|hsbc|natwest|santander|monzo|starling|revolut|wise|paypal|payoneer|tide|card/i.test(name); return { name, type: 'image', parts: [st ? { kind: 'stmt_image', label: 'Picture of a bank / card statement (kept as proof)', sheet: name } : { kind: 'screenshot', label: 'Screenshot (Seller Hub)', sheet: name }] }; }
  if (f.type === 'pdf') { const st = /statement|bank|lloyds?|barclays|hsbc|natwest|santander|monzo|starling|revolut|wise|paypal|payoneer|tide|card/i.test(name); return { name, type: 'pdf', parts: [{ kind: st ? 'stmt_image' : 'pdf', label: st ? 'Bank / card statement PDF (kept as proof)' : 'PDF (kept as proof)', sheet: name }] }; }
  const parts = [];
  for (const sh of f.sheets) {
    if (!sh.rows.length || sh.rows.every(r => r.every(c => String(c).trim() === ''))) continue;
    const r = AD.recognise(sh, name); r.sheet = sh.name;
    if (r.kind === 'unknown') { const dv = v => v instanceof Date ? (isNaN(v) ? '' : v.toISOString().slice(0, 10)) : v; r.rowsRaw = sh.rows.map(x => x.map(dv)); r.preview = sh.rows.slice(0, 8).map(x => x.slice(0, 10).map(v => String(dv(v)).slice(0, 40))); r.nrows = sh.rows.length; }
    parts.push(r);
  }
  return { name, type: 'table', parts };
};

// ---------- eBay AUDIT for one account + one month ----------
// input: txn (parsed ebay_txn), orders (parsed ebay_orders or null), costs {byOrder: Map(order->{cost,ae,qty,status,earn,src,conflict}), bySku: Map(sku->cost)}, statements: [parsed], prevHeld: [orders]
AD.auditEbay = function (txn, orders, ctx) {
  ctx = ctx || {};
  const L = txn.lines;
  // blocks: consecutive lines with same order + type
  let blk = 0, prevO, prevT; L.forEach(l => { if (l.order !== prevO || l.type !== prevT) blk++; l.blk = blk; prevO = l.order; prevT = l.type; });
  const B = {}; L.forEach(l => (B[l.blk] = B[l.blk] || []).push(l));
  Object.values(B).forEach(g => {
    const ccy = (g.find(x => x.ccy) || {}).ccy || 'GBP'; let rate = (g.find(x => x.rate) || {}).rate;
    if (ccy === (g.find(x => x.payCcy) || {}).payCcy || ccy === 'GBP' || !rate) rate = 1;
    g.forEach(x => { x.bccy = ccy; x.brate = rate; });
  });
  const S = {}; const add = (k, v) => S[k] = (S[k] || 0) + v;
  const conv = (l, v) => Math.round(v * l.brate * 100); // v in currency units
  let netFail = 0, blocks = 0; const failBlocks = [];
  Object.values(B).forEach(g => {
    if (!['Order', 'Refund', 'Claim', 'Payment dispute'].includes(g[0].type)) return;
    blocks++;
    let gross = 0, fees = 0; g.forEach(x => { gross += x.grossRaw || 0; fees += FEE_KEY.reduce((a, k) => a + (x[k] || 0), 0); });
    const calc = Math.round((gross + fees) * g[0].brate * 100), net = g.reduce((a, x) => a + x.net, 0);
    if (Math.abs(calc - net) > 1) { netFail++; failBlocks.push({ order: g[0].order, type: g[0].type, calc, net }); }
  });
  const sites = {};
  const site = ccy => ccy === 'USD' ? 'US ($)' : ccy === 'EUR' ? 'EU (€)' : ccy === 'AUD' ? 'AU (A$)' : ccy === 'CAD' ? 'CA (C$)' : 'UK (£)';
  const ordersInTxn = new Map(); // order -> {gross, net, fees, ads, refund, qty, sku, date, site, title, items}
  const getO = (o, l) => { let x = ordersInTxn.get(o); if (!x) { x = { order: o, gross: 0, net: 0, fees: 0, ads: 0, refund: 0, claim: 0, qty: 0, skus: [], titles: [], date: null, site: site(l.bccy), sold: false, held: 0, inad: 0, below: 0, postage: 0, dispute: 0, refundDates: [] }; ordersInTxn.set(o, x); } return x; };
  const otherFeeKinds = {}; const unknown = {}; const holdOrd = new Set(), labels = [], holdAmt = {}, holdMax = {};
  L.forEach(l => {
    const t = l.type;
    if (t === 'Payout' || t === 'Secondary payout') { add('payouts', -l.net); add('nPayouts', 1); return; }
    if (t === 'Hold') { add('holds', l.net); if (l.order) { holdOrd.add(l.order); holdAmt[l.order] = (holdAmt[l.order] || 0) + l.net; holdMax[l.order] = Math.max(holdMax[l.order] || 0, Math.abs(l.net)); } return; }
    add('net', l.net);
    if (l.unknownType) { unknown[t] = (unknown[t] || 0) + l.net; add('unknownNet', l.net); }
    const st = site(l.bccy); sites[st] = sites[st] || { net: 0, gross: 0, orders: 0, fees: 0 };
    sites[st].net += l.net;
    if (t === 'Order' || t === 'Refund' || t === 'Claim' || t === 'Payment dispute') {
      const g = conv(l, l.grossRaw || 0);
      const f = FEE_KEY.reduce((a, k) => a + conv(l, l[k] || 0), 0);
      if (t === 'Order') {
        add('gross', g); sites[st].gross += g;
        add('fvf', -(conv(l, l.fvfFixed) + conv(l, l.fvfVar))); add('reg', -conv(l, l.reg)); add('inad', -conv(l, l.inad)); add('below', -conv(l, l.below)); add('intl', -conv(l, l.intl));
        sites[st].fees += -f;
        if (l.item) add('units', l.qty || 0);
        if (l.order) {
          const o = getO(l.order, l); o.net += l.net; o.gross += g; o.fees += -f; o.inad += -conv(l, l.inad); o.below += -conv(l, l.below);
          if (l.item) { o.qty += l.qty || 0; if (l.sku) o.skus.push({ sku: l.sku, qty: l.qty || 0 }); if (l.title) o.titles.push(l.title); }
          if (!o.date) o.date = l.date; if (l.pc && !o.pc) { o.pc = l.pc; o.buyer = l.buyer; } o.sold = true; if (!l.payId && l.netRaw && l.net) o.held += l.net;
          if (l.netRaw) { add('orders', 1); sites[st].orders++; }
        }
      } else {
        add(t === 'Refund' ? 'refunds' : t === 'Claim' ? 'claims' : 'disputes', g);
        add('feeCredits', f);
        if (l.order) { const o = getO(l.order, l); o.net += l.net; o[t === 'Claim' ? 'claim' : 'refund'] += g; if (t === 'Payment dispute') o.dispute += g; o.fees += -f; if (l.date) o.refundDates.push(l.date); }
      }
    } else if (t === 'Other fee') {
      const d = l.desc || 'Other fee'; otherFeeKinds[d] = (otherFeeKinds[d] || 0) + l.net;
      if (/insertion/i.test(d)) add('insertion', -l.net);
      else if (/promoted/i.test(d)) { if (l.net < 0) add('ads', -l.net); else add('adsCredit', l.net); if (l.order) { const o = getO(l.order, l); o.ads += -l.net; o.net += l.net; } }
      else if (/subscription|store/i.test(d)) add('subscription', -l.net);
      else if (/final value fee/i.test(d)) add('fvfCreditStandalone', l.net);
      else add('otherFees', -l.net);
    } else if (t === 'Postage label' || t === 'Shipping label') { add('postage', -l.net); labels.push({ order: l.order || '', amt: Math.round(-l.net) }); if (l.order) { const o = getO(l.order, l); o.postage += -l.net; o.net += l.net; } }
    else add('otherLines', l.net);
  });
  // cash roll-forward
  const payIds = new Set(L.filter(l => l.type === 'Payout').map(l => l.payId).filter(Boolean));
  let inPaid = 0, later = 0, heldNo = 0; const heldOrders = {};
  L.forEach(l => { if (l.type === 'Payout') return; if (l.payId && payIds.has(l.payId)) inPaid += l.net; else if (l.payId) later += l.net; else { heldNo += l.net; if (l.order && l.net) heldOrders[l.order] = (heldOrders[l.order] || 0) + l.net; } });
  S.payouts = S.payouts || 0; S.holds = S.holds || 0; S.net = S.net || 0;
  const opening = S.payouts - inPaid;
  const cashDiff = opening + S.net + S.holds - S.payouts - later - heldNo;
  // P&L identity
  const z = k => S[k] || 0;
  const plCheck = z('gross') + z('refunds') + z('claims') + z('disputes') - z('fvf') - z('reg') - z('inad') - z('below') - z('intl') + z('feeCredits') - z('insertion') - z('ads') + z('adsCredit') - z('subscription') + z('fvfCreditStandalone') - z('otherFees') - z('postage') + z('otherLines') + z('unknownNet') * 0 - S.net;
  // orders report match
  let orMatch = null;
  if (orders) {
    const so = new Set([...ordersInTxn.values()].filter(o => o.sold).map(o => o.order)), sr = new Set(orders.orders.map(o => o.order));
    const onlyTxn = [...so].filter(o => !sr.has(o)), onlyOr = [...sr].filter(o => !so.has(o));
    const tot = {}; orders.orders.forEach(o => { tot[o.ccy] = (tot[o.ccy] || 0) + o.total; });
    orMatch = { inTxn: so.size, inOr: sr.size, onlyTxn, onlyOr, totals: tot, bp: orders.orders.reduce((a, o) => a + o.bp, 0), tax: orders.orders.reduce((a, o) => a + o.tax, 0), qty: orders.orders.reduce((a, o) => a + o.items.reduce((b, i) => b + i.qty, 0), 0), pct: so.size ? Math.round(1000 * (so.size - onlyTxn.length) / so.size) / 10 : 100 };
    const om = new Map(orders.orders.map(o => [o.order, o])); ordersInTxn.forEach(o => { const r = om.get(o.order); if (r) { o.trk = r.trk; o.country = r.country; if (!o.skus.length) o.skus = r.items.map(i => ({ sku: i.sku, qty: i.qty })); } });
  }
  // costs + per-order profit
  const C = ctx.costs || { byOrder: new Map(), bySku: new Map(), hasVA: false };
  let aeExportRef = 0, cogs = 0, costKnown = 0, costMissing = 0, nCostMissing = 0;
  const OL = [];
  ordersInTxn.forEach(o => {
    const fullyRefunded = o.sold && (o.refund + o.claim) <= -o.gross + 1 && o.gross > 0;
    const va = C.byOrder.get(o.order);
    let cost = null, src = '', ae = '', flags = [];
    const man = o.sold ? ((K.prefs.mcost || {})[o.order] || null) : null;
    if (man && man.cost >= 0) { cost = man.cost; src = 'Your choice'; ae = man.ae || ''; if (man.ae && ctx.ae) { const hit = ctx.ae.find(x => String(x.ae) === String(man.ae)); if (hit) { hit._used = true; const rm = String(hit.refund || '').match(/(?:refund completed|full refund issued|refunded)\D{0,12}£\s*([\d,]+(?:\.\d+)?)/i); if (rm) { const rc = Math.round(parseFloat(rm[1].replace(/,/g, '')) * 100); aeExportRef += rc; o.aeRef = rc; } } } }
    else if (va && va.cost > 0) { cost = va.cost; src = 'VA sheet'; ae = va.ae; if (va.conflict) flags.push('Two different costs in VA sheet'); if (ctx.ae && ctx.ae.length && o.pc) { const nm = norm(o.buyer); const c = ctx.ae.filter(x => !x._used && x.pc === o.pc && within(x.date, o.date, -1, 10)); const m = c.find(x => (va.ae && x.ae === va.ae) || (nm && norm(x.buyer) === nm)) || (c.length === 1 ? c[0] : null); if (m) { m._used = true; if (!ae) ae = m.ae; o._aeAmt = m.amount; if (Math.abs(m.amount - cost) > 5) flags.push('VA cost differs from AliExpress'); } } }
    else if (o.skus.length && o.skus.every(s => C.bySku.has(s.sku))) { cost = o.skus.reduce((a, s) => a + C.bySku.get(s.sku).cost * (s.qty || 1), 0); src = 'Stock cost list'; }
    else if (o.sold && ctx.ae && ctx.ae.length && o.pc) { const nm = norm(o.buyer); const c = ctx.ae.filter(x => !x._used && x.pc === o.pc && within(x.date, o.date, -1, 21)); const dd = x => Math.abs((new Date(x.date) - new Date(o.date)) / 864e5); const same = c.filter(x => nm && norm(x.buyer) === nm).sort((x, y) => dd(x) - dd(y))[0]; const c10 = c.filter(x => dd(x) <= 10); const m = same || (c10.length === 1 ? c10[0] : null) || c10.find(x => nm && norm(x.buyer).slice(0, 4) === nm.slice(0, 4)); if (m) { m._used = true; cost = m.amount; src = 'AliExpress export'; ae = m.ae; const rm = String(m.refund || '').match(/(?:refund completed|full refund issued|refunded)\D{0,12}£\s*([\d,]+(?:\.\d+)?)/i); if (rm) { const rc = Math.round(parseFloat(rm[1].replace(/,/g, '')) * 100); aeExportRef += rc; o.aeRef = rc; flags.push('AliExpress refund received'); } else if (/refund|closed/i.test(m.refund + ' ' + m.status) && !/none/i.test(m.refund)) flags.push('AliExpress refund to claim'); } }
    if (o.sold) {
      if (cost !== null) { cogs += cost; costKnown++; }
      else if (!fullyRefunded) { nCostMissing++; flags.push('No cost found'); }
      if (src === 'VA sheet' && !ae && ctx.dropship !== false) flags.push('Cost without AliExpress order ID');
      if (fullyRefunded && cost > 0 && src === 'VA sheet') flags.push('AliExpress refund to claim');
      if (C.hasVA && !va && !fullyRefunded) flags.push('Order missing in VA sheet');
      if (va && va.earn !== null && va.earn !== undefined && fullyRefunded && va.earn > 0.01) flags.push('VA kept earning on refunded order');
      if (va && va.qty && Math.abs(va.qty - o.qty) > 0.01 && o.qty) flags.push('Quantity differs in VA sheet');
      if (o.below) flags.push('Below Standard fee');
      if (o.inad) flags.push('Item Not As Described fee');
      if (o.held) flags.push('Money held by eBay');
    } else if (o.refund || o.claim) { flags.push('Refund for an order from an earlier month'); }
    // what kind of refund this is
    let rtype = '', rpct = 0; const back = -(o.refund + o.claim);
    if (back > 0 || o.refund || o.claim) {
      rpct = o.gross > 0 ? Math.round(1000 * back / o.gross) / 10 : 100;
      if (!o.sold) rtype = 'Refund of an earlier month’s order';
      else if (o.dispute) rtype = 'Payment dispute (bank chargeback)';
      else if (o.claim) rtype = back >= o.gross - 1 ? 'eBay claim · full' : 'eBay claim · part';
      else if (back >= o.gross - 1) rtype = orders && !o.trk && (o.refundDates[0] || '9') <= addDays(o.date, 3) ? 'Cancelled before sending · full refund' : 'Full refund';
      else rtype = `Part refund · ${rpct}%`;
    }
    const profit = o.net - (o.sold && cost ? cost : 0);
    if (o.sold && cost !== null && profit < 0 && !fullyRefunded) flags.push('Loss-making order');
    OL.push({ aeAmt: o._aeAmt != null ? o._aeAmt : null, aeRef: o.aeRef || 0, post: o.postage || 0, pc: o.pc || "", buyer: o.buyer || "", order: o.order, date: o.date, site: o.site, qty: o.qty, sku: o.skus.map(s => s.sku).join(', '), title: o.titles[0] || '', gross: o.gross, fees: o.fees, ads: o.ads, refund: o.refund + o.claim, net: o.net, cost: cost, costSrc: src, ae, profit: cost !== null || !o.sold ? profit : null, held: o.held, trk: o.trk || (va && va.trk) || '', vaStatus: va ? va.status : '', flags, refunded: fullyRefunded, rtype, rpct, back, claim: o.claim, dispute: o.dispute, refundDate: o.refundDates[0] || null });
  });
  // statement matching
  const stm = ctx.statements || []; let payMatch = null, aeMatch = null;
  if (stm.length) {
    const rowsAll = stm.flatMap(s => s.rows.map(r => Object.assign({ src: s.source }, r)));
    const used = new Set();
    const payouts = L.filter(l => l.type === 'Payout');
    // payouts <-> bank lines, and AliExpress costs <-> card lines, both through the one reconcile engine
    const free = () => rowsAll.map((r, k) => ({ r, k })).filter(x => !used.has(x.k));
    const pr = AD.reconcile(payouts.map((p, i) => ({ id: 'p' + i, date: p.date, amount: -p.net })), free().map(x => ({ id: 'r' + x.k, date: x.r.date, amount: x.r.amount })), { tol: 1, from: -1, to: 6 });
    const pHit = new Map(); pr.matches.forEach(m => { if (m.l.length === 1 && m.r.length === 1) pHit.set(m.l[0], +m.r[0].slice(1)); });
    const pm = payouts.map((p, i) => { const k = pHit.get('p' + i); if (k != null) used.add(k); return { id: p.payId, date: p.date, amount: -p.net, found: k != null ? rowsAll[k] : null }; });
    payMatch = { list: pm, found: pm.filter(x => x.found).length, total: pm.length };
    const aeRows = rowsAll.map((r, k) => ({ r, k })).filter(x => x.r.amount < 0 && !used.has(x.k) && /ali\s*express|alipay|aliexpress|alibaba/i.test(x.r.desc));
    let hit = 0, tried = 0, fxDiff = 0, ambiguous = 0;
    const costOrders = OL.map((o, i) => ({ o, i })).filter(x => x.o.costSrc === 'VA sheet' && x.o.cost);
    const cr = AD.reconcile(costOrders.map(x => ({ id: 'o' + x.i, date: x.o.date, amount: x.o.cost })), aeRows.map(x => ({ id: 'c' + x.k, date: x.r.date, amount: -x.r.amount })), { tol: 3, tolPct: 0.03, from: -3, to: 7 });
    const cHit = new Map(); cr.matches.forEach(m => { if (m.l.length === 1 && m.r.length === 1) cHit.set(m.l[0], { k: +m.r[0].slice(1), amb: m.status === 'review' }); });
    costOrders.forEach(({ o, i }) => { tried++; const h = cHit.get('o' + i); if (h) { const row = rowsAll[h.k]; used.add(h.k); hit++; if (h.amb) ambiguous++; o.costProof = row.src + ' ' + row.date; o.cardPaid = -row.amount; fxDiff += -row.amount - o.cost; } else o.flags.push('Cost not found on card / bank statement'); });
    const aeRefunds = rowsAll.filter(r => r.amount > 0 && /ali\s*express|alipay/i.test(r.desc));
    const inM = aeRefunds.filter(r => r.date && txn.month && r.date.slice(0, 7) === txn.month);
    aeMatch = { tried, hit, ambiguous, fxDiff, refunds: aeRefunds.reduce((a, r) => a + r.amount, 0), nRefunds: aeRefunds.length, refundsInMonth: inM.reduce((a, r) => a + r.amount, 0), nRefundsInMonth: inM.length };
  }
  const supplierRefunds = ctx.useSupplierRefunds === false ? 0 : (aeMatch ? aeMatch.refundsInMonth || 0 : aeExportRef);
  const profit = S.net - cogs + supplierRefunds;
  const health = { heldPct: S.gross ? Math.round(1000 * heldNo / S.gross) / 10 : 0, inad: z('inad'), below: z('below'), refundRate: S.gross ? Math.round(-1000 * (z('refunds') + z('claims')) / S.gross) / 10 : 0, adsPct: S.gross ? Math.round(1000 * z('ads') / S.gross) / 10 : 0 };
  return {
    seller: txn.seller, month: txn.month, start: txn.start, end: txn.end, lines: L.length, blocks, netFail, failBlocks, sums: S, otherFeeKinds, unknownTypes: unknown,
    cash: { opening, net: S.net, holds: S.holds, payouts: S.payouts, nPayouts: z('nPayouts'), later, held: heldNo, diff: cashDiff, heldOrders },
    holdOrders: [...holdOrd], holdAmt, holdMax, labels, plCheck, orMatch, sites, orders: OL, cogs, supplierRefunds, costKnown, nCostMissing, profit, health, payMatch, aeMatch
  };
};
function addDays(d, n) { if (!d) return null; const t = new Date(Date.parse(d) + n * 864e5); return t.toISOString().slice(0, 10); }
function within(d, ref, lo, hi) { if (!d || !ref) return false; const a = Date.parse(d), b = Date.parse(ref); const k = (a - b) / 864e5; return k >= lo && k <= hi; }

// Build cost maps from VA rows + stock rows (priority rules from the plan)
// Other marketplaces (Amazon, TikTok Shop, OnBuy, Temu, Etsy, Shopify): settlement lines → orders, fees, refunds, payouts, cost, profit
AD.auditMarket = function (rows, ctx) {
  const by = new Map(), payoutList = []; let payouts = 0, other = 0, otherN = 0; const costs = (ctx && ctx.costs) || { byOrder: new Map(), bySku: new Map() };
  rows.forEach(r => {
    const t = String(r.type || '').toLowerCase(); const net = r.total != null ? r.total : (r.sales || r.fees ? (r.sales || 0) + (r.fees || 0) : (r.amount || 0) - Math.abs(r.fee || 0));
    if (/transfer|payout|deposit|withdraw|disburse/.test(t)) { payouts += -net; payoutList.push({ id: r.order || ('P' + payoutList.length), amount: -net, date: r.date || null, row: r.row || null }); return; }
    if (!r.order) { other += net; otherN++; return; }
    const o = by.get(r.order) || { order: r.order, date: r.date, sku: '', title: r.desc || '', qty: 0, gross: 0, fees: 0, refund: 0, net: 0, types: new Set() };
    const s = r.sales || (!r.sales && !/fee/.test(t) ? r.amount || 0 : 0);
    if (/refund|return|chargeback|a-to-z|claim/.test(t) || s < 0) o.refund += s; else { o.gross += s; o.qty += r.qty || 0; if (!o.sku && r.sku) o.sku = r.sku; if (!o.date) o.date = r.date; }
    if (r.refund) o.refund += r.refund; o.fees += r.fees || (r.total == null ? -Math.abs(r.fee || 0) : 0); o.net += net; if (r.type) o.types.add(r.type); by.set(r.order, o);
  });
  let cogs = 0, known = 0, missing = 0;
  const OL = [...by.values()].map(o => {
    const sold = o.gross > 0; let cost = null, src = '';
    if (sold) { const va = costs.byOrder.get(o.order); const sk = o.sku && costs.bySku.get(o.sku); if (va && va.cost) { cost = va.cost; src = 'VA sheet'; } else if (sk && sk.cost) { cost = sk.cost * Math.max(1, o.qty || 1); src = 'Stock cost list'; } }
    if (sold) { if (cost != null) { cogs += cost; known++; } else missing++; }
    const back = -o.refund; let rtype = ''; if (back > 0) rtype = !sold ? 'Refund of an earlier month’s order' : back >= o.gross - 1 ? 'Full refund' : `Part refund · ${Math.round(1000 * back / o.gross) / 10}%`;
    return { order: o.order, date: o.date, title: o.title, sku: o.sku, qty: o.qty, gross: o.gross, fees: o.fees, ads: 0, net: o.net, cost, costSrc: src, profit: o.net - (cost || 0), flags: sold && cost == null ? ['No cost found'] : [], rtype, back, refunded: sold && back >= o.gross - 1, types: [...o.types].join(', ') };
  });
  const sum = k => OL.reduce((a, o) => a + (o[k] || 0), 0); const net = sum('net') + other;
  return { kind: 'market', orders: OL, payoutList, sums: { gross: sum('gross'), refunds: sum('back'), fees: sum('fees'), net, other, otherN, payouts, orders: OL.filter(o => o.gross > 0).length, units: sum('qty') }, cogs, costKnown: known, nCostMissing: missing, profit: net - cogs, cash: { diff: 0, held: 0, heldOrders: {} }, health: {}, netFail: 0, plCheck: 0, orMatch: null, sites: {}, unknownTypes: {} };
};

// ---------- Marketplace order sheet (OnBuy etc.): every row is checked, the sheet's own totals are compared ----------
// parts: [{ rows, shop, totals, errCells, sheet, month }]. Money in pence. Profit = sale - marketplace fee - source price.
AD.auditSheet = function (parts, month) {
  const OL = [], C = { maths: [], costMaths: [], loss: [], dup: [], noCost: [], noSrc: [], refunded: [], feeOdd: [], noSale: [], otherMonth: [] }, byShop = {}, seen = new Set(), totalsCheck = [];
  let errCells = 0;
  parts.forEach(p => { errCells += p.errCells || 0; const shop = p.shop || (p._file && p._file.name ? String(p._file.name).replace(/\.[a-z0-9]+$/i, '').replace(/\s*order\s*sheet\s*/i, ' ').trim() + ' · ' : '') + (p.sheet || '');
    const sh = byShop[shop] = byShop[shop] || { shop, orders: 0, gross: 0, fees: 0, cogs: 0, profit: 0, sheetProfit: 0, refunds: 0, tabs: [] }; if (!sh.tabs.includes(p.sheet)) sh.tabs.push(p.sheet);
    const sum = { sale: 0, cost: 0, profit: 0, fee: 0 };
    (p.rows || []).forEach(r => {
      sum.sale += r.sale || 0; sum.cost += r.cost || 0; sum.profit += r.profit || 0; sum.fee += r.fee || 0;
      const key = r.order; const dup = seen.has(key); seen.add(key);
      const refunded = /refund|cancel/i.test((r.status || '') + ' ' + (r.trk || ''));
      const sale = r.sale || 0, fee = r.fee || 0; let goods = r.src;
      if (goods == null && r.cost != null) goods = r.cost - fee; // only a total cost: take the fee out
      const profit = sale - fee - (goods || 0); // a cancelled order can still carry the marketplace fee
      const o = { order: r.order, date: r.date, sku: r.sku || '', title: '', qty: r.qty || 1, gross: dup ? 0 : sale, fees: dup ? 0 : -fee, net: dup ? 0 : sale - fee, cost: dup ? 0 : goods, costSrc: goods != null ? 'Order sheet' : '', profit: dup ? 0 : profit, sheetProfit: r.profit, sheetCost: r.cost, src: r.src, fee, sale, srcOrder: r.srcOrder, trk: r.trk, status: r.status, shop, tab: p.sheet, row: r.row, refunded, back: 0, rtype: refunded ? 'Refunded / cancelled' : '', flags: [], dup };
      if (dup) { C.dup.push(o); o.flags.push('Same order number twice – counted once'); OL.push(o); return; }
      if (r.cost != null && r.src != null && Math.abs(r.cost - (r.src + fee)) > 1) { C.costMaths.push(o); o.flags.push('Total Cost is not Source Price + Fee'); }
      if (r.profit != null && Math.abs(r.profit - (sale - (r.cost != null ? r.cost : fee + (r.src || 0)))) > 1) { C.maths.push(o); o.flags.push('Net Profit does not add up'); }
      if (sale > 0 && goods == null) { C.noCost.push(o); o.flags.push('No source price'); }
      if (!refunded && sale > 0 && profit < 0) { C.loss.push(o); o.flags.push('Sold at a loss'); }
      if (!refunded && sale > 0 && (!r.srcOrder || /pending/i.test(r.srcOrder))) { C.noSrc.push(o); o.flags.push('No supplier order number'); }
      if (refunded) { C.refunded.push(o); if (sale > 0) o.flags.push('Refunded but the sale is still counted'); else if (fee > 0 || goods) { (C.cancelCost = C.cancelCost || []).push(o); o.flags.push('Cancelled but still costs money'); } }
      if (!refunded && !sale && (r.src || r.fee)) { C.noSale.push(o); o.flags.push('No selling price'); }
      if (sale > 0 && (fee <= 0 || fee > sale * 0.3)) { C.feeOdd.push(o); o.flags.push(fee <= 0 ? 'No marketplace fee' : 'Fee is more than 30% of the sale'); }
      if (month && r.date && r.date.slice(0, 7) !== month) C.otherMonth.push(o);
      OL.push(o); sh.orders += sale > 0 ? 1 : 0; sh.gross += sale; sh.fees += fee; sh.cogs += goods || 0; sh.profit += profit; sh.sheetProfit += r.profit || 0; if (refunded) sh.refunds += sale;
    });
    const T = p.totals || {}; ['sale', 'cost', 'profit'].forEach(k => { if (T[k] === 'error') totalsCheck.push({ tab: p.sheet, k, s: 'bad', t: `“${p.sheet}”: the ${k === 'sale' ? 'Selling Price' : k === 'cost' ? 'Total Cost' : 'Net Profit'} total at the top shows an error (#REF! / #VALUE!). The rows were added up instead.` });
      else if (T[k] != null && Math.abs(T[k] - sum[k]) > 1) totalsCheck.push({ tab: p.sheet, k, s: 'warn', t: `“${p.sheet}”: the ${k === 'sale' ? 'Selling Price' : k === 'cost' ? 'Total Cost' : 'Net Profit'} total at the top is £${(T[k] / 100).toFixed(2)}, the rows add up to £${(sum[k] / 100).toFixed(2)} (difference £${((T[k] - sum[k]) / 100).toFixed(2)}). The SUM range may miss rows.` }); });
  });
  const live = OL.filter(o => !o.dup), sum = k => live.reduce((a, o) => a + (o[k] || 0), 0);
  const gross = sum('gross'), fees = sum('fees'), cogs = live.reduce((a, o) => a + (o.cost || 0), 0), profit = sum('profit'), sheetProfit = live.reduce((a, o) => a + (o.sheetProfit || 0), 0);
  const L = (arr, n) => arr.slice(0, n || 6).map(o => o.order).join(', ') + (arr.length > (n || 6) ? ` and ${arr.length - (n || 6)} more` : '');
  const checks = [];
  totalsCheck.forEach(x => checks.push(x));
  if (C.dup.length) checks.push({ s: 'bad', kind: 'dup', t: `${C.dup.length} order number${C.dup.length > 1 ? 's are' : ' is'} written twice (${L(C.dup)}). Counted once here – the sheet counts ${C.dup.length > 1 ? 'them' : 'it'} twice.`, list: C.dup });
  if (C.maths.length) checks.push({ s: 'bad', kind: 'maths', t: `${C.maths.length} row${C.maths.length > 1 ? 's' : ''} where Net Profit is not Selling Price − Total Cost (${L(C.maths)}).`, list: C.maths });
  if (C.costMaths.length) checks.push({ s: 'bad', kind: 'costMaths', t: `${C.costMaths.length} row${C.costMaths.length > 1 ? 's' : ''} where Total Cost is not Source Price + Fee (${L(C.costMaths)}).`, list: C.costMaths });
  if (C.refunded.some(o => o.sale > 0)) { const R2 = C.refunded.filter(o => o.sale > 0); checks.push({ s: 'warn', kind: 'refund', t: `${R2.length} refunded / cancelled order${R2.length > 1 ? 's still have' : ' still has'} a selling price (${L(R2)}). Check the money really came in.`, list: R2 }); }
  if ((C.cancelCost || []).length) { const X = C.cancelCost; checks.push({ s: 'warn', kind: 'cancelCost', t: `${X.length} cancelled / refunded order${X.length > 1 ? 's still cost' : ' still costs'} £${(X.reduce((a, o) => a + (o.fee || 0) + (o.src || 0), 0) / 100).toFixed(2)} in fees or goods (${L(X)}). Ask ${'the marketplace'} for the fee back if it should be refunded.`, list: X }); }
  if (C.loss.length) checks.push({ s: 'warn', kind: 'loss', t: `${C.loss.length} order${C.loss.length > 1 ? 's were' : ' was'} sold at a loss: £${(-C.loss.reduce((a, o) => a + o.profit, 0) / 100).toFixed(2)} lost (${L(C.loss)}).`, list: C.loss });
  if (C.noCost.length) checks.push({ s: 'warn', kind: 'noCost', t: `${C.noCost.length} sold order${C.noCost.length > 1 ? 's have' : ' has'} no source price (${L(C.noCost)}). Profit is too high until it is filled in.`, list: C.noCost });
  if (C.noSrc.length) checks.push({ s: 'warn', kind: 'noSrc', t: `${C.noSrc.length} sold order${C.noSrc.length > 1 ? 's have' : ' has'} no supplier order number (${L(C.noSrc)}). Without it the cost cannot be proved.`, list: C.noSrc });
  if (C.feeOdd.length) checks.push({ s: 'warn', kind: 'fee', t: `${C.feeOdd.length} order${C.feeOdd.length > 1 ? 's have' : ' has'} no fee or a very high fee (${L(C.feeOdd)}).`, list: C.feeOdd });
  if (C.noSale.length) checks.push({ s: 'warn', kind: 'noSale', t: `${C.noSale.length} row${C.noSale.length > 1 ? 's have' : ' has'} a cost but no selling price (${L(C.noSale)}).`, list: C.noSale });
  if (C.otherMonth.length) checks.push({ s: 'info', kind: 'month', t: `${C.otherMonth.length} order${C.otherMonth.length > 1 ? 's are' : ' is'} dated in another month but written on this month's tab.`, list: C.otherMonth });
  if (Math.abs(profit - sheetProfit) > 100 && !C.maths.length) checks.push({ s: 'warn', kind: 'profitDiff', t: `Profit worked out by the tool £${(profit / 100).toFixed(2)}, the sheet's Net Profit adds up to £${(sheetProfit / 100).toFixed(2)}.` });
  if (errCells) checks.push({ s: 'warn', kind: 'err', t: `${errCells} cell${errCells > 1 ? 's show' : ' shows'} #REF! / #VALUE! in the sheet. The tool used the numbers in the rows.` });
  const nOrders = live.filter(o => o.gross > 0).length;
  return { kind: 'market', sheet: true, orders: OL, payoutList: [], checks, byShop: Object.values(byShop), sums: { gross, refunds: C.refunded.reduce((a, o) => a + (o.sale || 0), 0), fees, net: gross + fees, other: 0, otherN: 0, payouts: 0, orders: nOrders, units: live.filter(o => o.gross > 0).reduce((a, o) => a + (o.qty || 1), 0) }, cogs, costKnown: live.filter(o => o.gross > 0 && o.cost != null).length, nCostMissing: C.noCost.length, profit, sheetProfit, cash: { diff: 0, held: 0, heldOrders: {} }, health: {}, netFail: C.maths.length, plCheck: 0, orMatch: null, sites: {}, unknownTypes: {}, C };
};

// ---------- Reconciliation: match two lists of money movements (payouts vs bank, supplier cost vs card, ...) ----------
// left/right items: { id, amount (minor units, same sign convention on both sides), date 'YYYY-MM-DD', ref?, desc? }
// Never forces an uncertain match: certain ones are "matched", unsure ones are "review", guesses are only "suggestions".
AD.RECON_VERSION = '1.0';
AD.RULES_VERSION = '2026.11.1'; // bump when any audit formula, sign rule or policy changes
// The rules and file readers as plain data: what the tool decides on, in one readable, versioned list.
AD.READER_VERSION = '1.2';
AD.rulesData = function () {
  return {
    format: 'audit-desk-rules/1', engine: AD.VERSION, rules: AD.RULES_VERSION, reconcile: AD.RECON_VERSION, readers: AD.READER_VERSION,
    money: { unit: 'integer minor units (pence / cents)', roundingRule: 'round half away from zero at the moment of reading a file; nothing is rounded afterwards' },
    readers: R.map(f => ({ id: f.kind, label: f.label, platform: f.platform, version: AD.READER_VERSION })),
    issues: Object.entries(AD.ISSUES).map(([name, v]) => ({ name, severity: v.sev, next: v.next, role: v.role })),
    matching: { stages: ['manual', 'same reference', 'same amount inside date window', 'several items to one line', 'suggestion only'], defaults: { tol: 1, from: -1, to: 6, groupMax: 4, fuzzyPct: 0.01 }, aliExpressCost: { tol: 3, tolPct: 0.03, from: -3, to: 7 } }
  };
};
AD.reconcile = function (left, right, o) {
  o = Object.assign({ tol: 1, tolPct: 0, from: -1, to: 6, groupMax: 4, fuzzyPct: 0.01 }, o || {});
  const tolOf = l => Math.max(o.tol, Math.round(Math.abs(l.amount) * o.tolPct));
  const dayN = d => d ? Math.round(Date.parse(d + 'T00:00:00Z') / 864e5) : null;
  const L = (left || []).map((x, i) => Object.assign({ _k: 'L' + i }, x)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
  const R = (right || []).map((x, i) => Object.assign({ _k: 'R' + i }, x)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
  const usedL = new Set(), usedR = new Set(), M = [], norm = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, '');
  const inWin = (l, r) => { const a = dayN(l.date), b = dayN(r.date); return a == null || b == null || (b - a >= o.from && b - a <= o.to); };
  const gap = (l, r) => { const a = dayN(l.date), b = dayN(r.date); return a == null || b == null ? 99 : Math.abs(b - a); };
  const take = (ls, rs, method, conf, status) => { ls.forEach(x => usedL.add(x._k)); rs.forEach(x => usedR.add(x._k)); const dl = ls.reduce((a, x) => a + x.amount, 0), dr = rs.reduce((a, x) => a + x.amount, 0); M.push({ l: ls.map(x => x.id), r: rs.map(x => x.id), method, confidence: conf, status, diff: dr - dl, lAmount: dl, rAmount: dr }); };
  const idOf = (arr, id) => arr.find(x => x.id === id && !(arr === L ? usedL : usedR).has(x._k));
  // 1. matches a person made (and pairs a person said are NOT a match)
  const forbid = new Set((o.forbid || []).map(p => p.l + '||' + p.r));
  (o.manual || []).forEach(p => { const l = idOf(L, p.l), r = idOf(R, p.r); if (l && r) take([l], [r], 'Manual', 'person', 'matched'); });
  // 2. same reference on both sides and the amount agrees
  const byRef = new Map(); R.forEach(r => { const k = norm(r.ref); if (k) (byRef.get(k) || byRef.set(k, []).get(k)).push(r); });
  L.forEach(l => { if (usedL.has(l._k) || !norm(l.ref)) return; const c = (byRef.get(norm(l.ref)) || []).filter(r => !usedR.has(r._k) && Math.abs(r.amount - l.amount) <= tolOf(l) && !forbid.has(l.id + '||' + r.id)); if (c.length === 1) take([l], c, 'Same reference', 'exact', 'matched'); });
  // 3. same amount inside the date window (ambiguity is judged BEFORE anything is taken, so repeated equal amounts all stay "review")
  const byAmt = new Map(); R.forEach(r => { if (!usedR.has(r._k)) (byAmt.get(r.amount) || byAmt.set(r.amount, []).get(r.amount)).push(r); });
  const candOf = new Map(); const rCount = new Map();
  L.forEach(l => { if (usedL.has(l._k)) return; const c = []; const tl = tolOf(l); for (let a = l.amount - tl; a <= l.amount + tl; a++) (byAmt.get(a) || []).forEach(r => { if (!usedR.has(r._k) && inWin(l, r) && !forbid.has(l.id + '||' + r.id)) c.push(r); }); if (c.length) { candOf.set(l._k, c); c.forEach(r => rCount.set(r._k, (rCount.get(r._k) || 0) + 1)); } });
  L.forEach(l => {
    if (usedL.has(l._k)) return; const all = candOf.get(l._k); if (!all) return;
    const amb = all.length > 1 || all.some(r => rCount.get(r._k) > 1);
    const c = all.filter(r => !usedR.has(r._k)); if (!c.length) return;
    c.sort((a, b) => gap(l, a) - gap(l, b) || String(a.id).localeCompare(String(b.id)));
    take([l], [c[0]], 'Amount and date', amb ? 'ambiguous' : 'exact', amb ? 'review' : 'matched');
  });
  // 4. one bank line for several items, or one item for several bank lines
  const subsetSum = (items, target, max) => { const n = items.length; let best = null; const go = (i, pick, sum) => { if (best) return; if (pick.length && Math.abs(sum - target) <= o.tol) { best = pick.slice(); return; } if (pick.length >= max || i >= n) return; for (let j = i; j < n && !best; j++) { pick.push(items[j]); go(j + 1, pick, sum + items[j].amount); pick.pop(); } }; go(0, [], 0); return best; };
  R.forEach(r => { if (usedR.has(r._k)) return; const pool = L.filter(l => !usedL.has(l._k) && inWin(l, r) && !forbid.has(l.id + '||' + r.id) && Math.abs(l.amount) <= Math.abs(r.amount) + o.tol).slice(0, 14); if (pool.length < 2) return; const hit = subsetSum(pool, r.amount, o.groupMax); if (hit && hit.length > 1) take(hit, [r], 'Several items, one bank line', 'grouped', 'review'); });
  L.forEach(l => { if (usedL.has(l._k)) return; const pool = R.filter(r => !usedR.has(r._k) && inWin(l, r) && !forbid.has(l.id + '||' + r.id) && Math.abs(r.amount) <= Math.abs(l.amount) + o.tol).slice(0, 14); if (pool.length < 2) return; const hit = subsetSum(pool, l.amount, o.groupMax); if (hit && hit.length > 1) take([l], hit, 'One item, several bank lines', 'grouped', 'review'); });
  // 5. guesses only: close amount, close date. Never counted as matched.
  const suggestions = [];
  L.forEach(l => { if (usedL.has(l._k)) return; const c = R.filter(r => !usedR.has(r._k) && inWin(l, r) && !forbid.has(l.id + '||' + r.id) && Math.abs(r.amount - l.amount) <= Math.max(o.tol, Math.abs(l.amount) * o.fuzzyPct)).sort((a, b) => Math.abs(a.amount - l.amount) - Math.abs(b.amount - l.amount) || gap(l, a) - gap(l, b)); if (c.length) suggestions.push({ l: l.id, r: c[0].id, diff: c[0].amount - l.amount }); });
  const leftOnly = L.filter(x => !usedL.has(x._k)).map(x => x.id), rightOnly = R.filter(x => !usedR.has(x._k)).map(x => x.id);
  const m = M.filter(x => x.status === 'matched').length, rv = M.filter(x => x.status === 'review').length;
  return { version: AD.RECON_VERSION, matches: M, suggestions, leftOnly, rightOnly, summary: { left: L.length, right: R.length, matched: m, review: rv, leftOnly: leftOnly.length, rightOnly: rightOnly.length, complete: !leftOnly.length && !rv } };
};
AD.buildCosts = function (vaRows, stockRows) {
  const byOrder = new Map();
  (vaRows || []).forEach(r => {
    const x = byOrder.get(r.order);
    if (!x) { byOrder.set(r.order, Object.assign({}, r, { aes: r.ae ? [r.ae] : [], parts: 1 })); return; }
    // one eBay order bought as two or more supplier orders (different AliExpress order IDs, or different items): add the costs up
    const otherBuy = (r.ae && x.aes.length && !x.aes.includes(r.ae)) || (r.sku && x.sku && r.sku !== x.sku && r.src === x.src);
    if (!x.cost && r.cost) { Object.assign(x, r, { conflict: x.conflict, aes: x.aes.concat(r.ae && !x.aes.includes(r.ae) ? [r.ae] : []), parts: x.parts }); }
    else if (x.cost && r.cost && otherBuy) { x.cost += r.cost; x.parts++; if (r.ae && !x.aes.includes(r.ae)) x.aes.push(r.ae); x.ae = x.aes.join(' + '); if (r.qty && x.qty) x.qty += r.qty; x.summed = true; }
    else if (x.cost && r.cost && x.cost !== r.cost) x.conflict = true;
    if (!x.ae && r.ae) x.ae = r.ae; if (!x.trk && r.trk) x.trk = r.trk;
  });
  const PRI = t => /confirm/i.test(t) ? 0 : /inventory\s*done/i.test(t) ? 1 : 2;
  const bySku = new Map(); const conflicts = [];
  (stockRows || []).forEach(r => {
    const x = bySku.get(r.sku);
    if (!x) { bySku.set(r.sku, r); return; }
    if (x.cost !== r.cost) { if (!conflicts.includes(r.sku)) conflicts.push(r.sku); }
    if (PRI(r.tab) < PRI(x.tab)) bySku.set(r.sku, r);
  });
  return { byOrder, bySku, hasVA: (vaRows || []).length > 0, skuConflicts: conflicts };
};

// ---------- ISSUES ----------
AD.ISSUES = {
  'AliExpress refund to claim': { sev: 'bad', next: 'Open a dispute or refund request on AliExpress. It stays open until the refund shows on the card statement.', role: 'VA' },
  'No cost found': { sev: 'bad', next: 'Add the cost: VA sheet for dropship orders, or the stock cost list for own stock. If it was never ordered, refund the buyer.', role: 'VA' },
  'Cost without AliExpress order ID': { sev: 'warn', next: 'Ask the VA to add the AliExpress order ID in the VA sheet.', role: 'VA' },
  'VA kept earning on refunded order': { sev: 'warn', next: 'Tell the VA to set earning to 0. The audit already uses the real eBay figure.', role: 'VA' },
  'Refund for an order from an earlier month': { sev: 'grey', next: 'Nothing to do. It is counted in this month, as eBay paid it out this month.', role: 'Owner' },
  'Loss-making order': { sev: 'warn', next: 'Check the listing price, the fees or the supplier cost.', role: 'Owner' },
  'Quantity differs in VA sheet': { sev: 'grey', next: 'Ask the VA to fix the quantity.', role: 'VA' },
  'Order missing in VA sheet': { sev: 'warn', next: 'Ask the VA to add this order with its cost and AliExpress order ID.', role: 'VA' },
  'VA cost differs from AliExpress': { sev: 'warn', next: 'The VA sheet cost is not the same as the AliExpress order. Check which one is right; the tool uses the VA sheet until it is fixed.', role: 'VA' },
  'Two different costs in VA sheet': { sev: 'warn', next: 'The same order has two costs in different tabs. Keep the right one.', role: 'VA' },
  'Money held by eBay': { sev: 'warn', next: 'eBay releases it after delivery. Next month the tool checks that it was paid.', role: 'Owner' },
  'Below Standard fee': { sev: 'bad', next: 'Fix late dispatch, tracking upload and cancellations to get back to Above Standard.', role: 'VA' },
  'Item Not As Described fee': { sev: 'bad', next: 'Check the listing and the product. Too many "not as described" returns cost extra fees.', role: 'VA' },
  'Cost not found on card / bank statement': { sev: 'warn', next: 'Check the cost against the card or Wise statement. It may be paid together with other orders.', role: 'Owner' },
  'Payout not found in bank': { sev: 'bad', next: 'Check the bank / Wise statement for this payout. If it is missing, contact eBay.', role: 'Owner' },
  'eBay maths does not add up': { sev: 'bad', next: 'Copy the error for Claude. eBay\'s own lines do not add up for this order.', role: 'Owner' },
  'Cash does not balance': { sev: 'bad', next: 'Copy the error for Claude. Check that the full month report was downloaded.', role: 'Owner' },
  'Order only in one report': { sev: 'warn', next: 'Download both reports for the same dates, then upload again.', role: 'VA' },
  'Missing file': { sev: 'warn', next: 'Ask the VA to upload it to the month folder.', role: 'VA' },
  'New line type from eBay': { sev: 'warn', next: 'eBay added a new kind of line. Its amount is kept in totals; check its meaning in Set aside.', role: 'Owner' },
  'Screenshot for a different period': { sev: 'warn', next: 'Take the screenshot for the same dates as the report, or enter the numbers by hand.', role: 'VA' },
  'Screenshot does not match': { sev: 'warn', next: 'Compare the numbers in the screenshot card. Small credit differences are normal on Seller Hub.', role: 'Owner' },
  'Negative stock': { sev: 'bad', next: 'More units were sold than came in. Add the missing stock-in entry or check the SKU.', role: 'Owner' },
  'Same SKU with two costs': { sev: 'warn', next: 'The cost list has two different costs for this SKU. The tool uses the confirmed one.', role: 'Owner' },
  'Unknown file': { sev: 'grey', next: 'Open Set aside and choose what this file is, or ignore it.', role: 'Owner' },
  'Wrong folder': { sev: 'warn', next: 'The file belongs to another account or month. The tool placed it by what is inside the file.', role: 'VA' },
  'Duplicate file': { sev: 'grey', next: 'Nothing to do. The same file was uploaded twice and counted once.', role: 'VA' },
  'Numbers changed after lock': { sev: 'bad', next: 'A file for this month changed after it was locked. The locked numbers are kept; open the month, check the new file, then unlock and lock again if the new numbers are right.', role: 'Owner' },
  'Part of the month missing': { sev: 'bad', next: 'The report does not cover the full month. Download it again for the 1st to the last day.', role: 'VA' }
};
AD.issuesFor = function (acctName, month, A, extra) {
  const L = [], add = (kind, ref, amt, detail, orders) => L.push({ id: orders ? `${acctName}|${month}|${kind}|orders` : `${acctName}|${month}|${kind}|${ref}`, kind, acct: acctName, month, ref, amt: amt == null ? null : amt, detail: detail || '', orders: orders || null, n: orders ? orders.length : 1, sev: (AD.ISSUES[kind] || {}).sev || 'grey' });
  if (A) {
    const grp = {};
    A.orders.forEach(o => o.flags.forEach(f => { if (f === 'Money held by eBay' || f === 'Below Standard fee' || f === 'Item Not As Described fee' || f === 'Refund for an order from an earlier month') return; const g = grp[f] = grp[f] || { n: 0, amt: 0, ids: [] }; g.n++; g.amt += (f === 'AliExpress refund to claim' || f.startsWith('Cost') ? o.cost : o.gross) || 0; g.ids.push(o.order); }));
    Object.entries(grp).forEach(([f, g]) => add(f, g.n === 1 ? g.ids[0] : `${g.n} orders`, g.amt, g.ids.slice(0, 8).join(', ') + (g.n > 8 ? ' …' : ''), g.ids));
    const ho = Object.keys(A.cash.heldOrders); if (A.cash.held) add('Money held by eBay', `${ho.length} orders`, A.cash.held);
    if (A.sums.below) add('Below Standard fee', 'This month', A.sums.below);
    if (A.sums.inad) add('Item Not As Described fee', 'This month', A.sums.inad);
    if (A.netFail) add('eBay maths does not add up', `${A.netFail} orders`, null, A.failBlocks.slice(0, 5).map(b => b.order).join(', '));
    if (Math.abs(A.cash.diff) > 1) add('Cash does not balance', 'Cash check', A.cash.diff);
    if (A.orMatch && (A.orMatch.onlyTxn.length || A.orMatch.onlyOr.length)) add('Order only in one report', `${A.orMatch.onlyTxn.length + A.orMatch.onlyOr.length} orders`, null, [...A.orMatch.onlyTxn, ...A.orMatch.onlyOr].slice(0, 6).join(', '));
    Object.keys(A.unknownTypes).forEach(t => add('New line type from eBay', t, A.unknownTypes[t]));
    if (A.payMatch) A.payMatch.list.filter(p => !p.found).forEach(p => add('Payout not found in bank', p.id || p.date, p.amount));
  }
  (extra || []).forEach(x => add(x.kind, x.ref, x.amt, x.detail));
  return L;
};

// ---------- STOCK (FIFO) ----------
AD.stock = function (stockIn, salesBySkuMonth) { // stockIn [{sku,qty,cost(p),date}] ; salesBySkuMonth {sku:{'YYYY-MM':qty}}
  const res = {};
  const skus = new Set([...stockIn.map(s => s.sku), ...Object.keys(salesBySkuMonth)]);
  skus.forEach(sku => {
    const lots = stockIn.filter(s => s.sku === sku).sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(s => ({ qty: s.qty, cost: s.cost }));
    const inQty = lots.reduce((a, l) => a + l.qty, 0);
    const sold = salesBySkuMonth[sku] || {}; let soldQty = 0, cogs = 0; const months = {};
    Object.keys(sold).sort().forEach(m => { let q = sold[m], c0 = cogs, q0 = q; soldQty += q; while (q > 0 && lots.length) { const l = lots[0]; const t = Math.min(q, l.qty); cogs += t * l.cost; l.qty -= t; q -= t; if (!l.qty) lots.shift(); } months[m] = { qty: q0 - q, cogs: cogs - c0 }; });
    const left = lots.reduce((a, l) => a + l.qty, 0), value = lots.reduce((a, l) => a + l.qty * l.cost, 0);
    res[sku] = { sku, inQty, soldQty, left: inQty - soldQty, value, cogs, months, negative: inQty - soldQty < 0 };
  });
  return res;
};

// ---------- fuzzy search ----------
function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
function subseq(n, t) { let i = 0; for (const ch of t) { if (ch === n[i]) i++; if (i === n.length) return true; } return false; }
AD.fuzzy = function (q, text) { const n = norm(q), t = norm(text); if (!n) return 0; if (t.includes(n)) return 3; const w = String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(norm); if (n.length >= 3 && w.some(x => lev(n, x) <= 1 || lev(n, x.slice(0, n.length)) <= 1)) return 2; if (n.length >= 3 && w.some(x => subseq(n, x))) return 1; if (n.length >= 5 && /\d/.test(n) && subseq(n, t)) return 1; return 0; };

AD.SYN = { VA, ST };
G.AD = AD;
if (typeof module !== 'undefined') module.exports = AD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
