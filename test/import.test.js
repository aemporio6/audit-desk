// Importer on the new screens: anything goes in (Excel, CSV, zip, Word, picture, unknown binary), nothing errors,
// and the audit from the importer equals the audit of the same files read directly (to the penny).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http'); const os = require('os'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), dir = path.join(__dirname, 'golden/data');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } });
const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
srv.listen(0, async () => { const base = `http://127.0.0.1:${srv.address().port}`; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-')); const b = await chromium.launch();
  try {
    // extra files: a zip of all golden files, a Word file with a table, a picture, an unknown binary
    execFileSync('python3', ['-c', `import zipfile,sys,os
z=zipfile.ZipFile(sys.argv[1]+'/golden.zip','w')
[z.write(os.path.join(sys.argv[2],f),'month/'+f) for f in os.listdir(sys.argv[2])]
z.close()
d=zipfile.ZipFile(sys.argv[1]+'/notes.docx','w')
d.writestr('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
d.writestr('word/document.xml','<w:document xmlns:w="x"><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Order</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Cost</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2.50</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>')
d.close()
open(sys.argv[1]+'/random.bin','wb').write(os.urandom(5000))`, tmp, dir]);
    fs.copyFileSync(path.join(root, 'icons/icon-192.png'), path.join(tmp, 'photo.png'));
    // A: classic, files read directly
    const pa = await (await b.newContext()).newPage(); await pa.route('https://**', r => r.abort()); await pa.goto(base + '/'); await pa.waitForTimeout(1000);
    const files = fs.readdirSync(dir).map(f => [f, fs.readFileSync(path.join(dir, f)).toString('base64')]);
    const want = await pa.evaluate(async F => { for (const [n, d] of F) { const u = Uint8Array.from(atob(d), c => c.charCodeAt(0)); await intake(new File([u], n), {}); } return JSON.parse(AD_API.board(false)).totals; }, files);
    // pictures are read once: text kept by fingerprint is used for the same picture on another device / the night audit
    const oc = await pa.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const r = await intake(new File([u], 'statement photo.png'), {}); const f = FILES.find(x => x.name === 'statement photo.png');
      f.ocr = null; ocrCachePut(f, 'Barclays statement 03 Oct 2026 EBAY PAYOUT 39.74'); const keep = JSON.stringify(K.prefs.ocrc); f.ocr = null; const n = ocrFromCache(); return { n, has: !!f.ocr, cached: keep.length > 20 }; }, fs.readFileSync(path.join(root, 'icons/icon-512.png')).toString('base64'));
    if (!oc.n || !oc.has) fail('a picture read before is not taken from the kept text: ' + JSON.stringify(oc)); else console.log('PASS a picture read once is not read again (kept text used)');
    // private data stays out: a login file is not read; card numbers are not kept
    const pv = await pa.evaluate(async () => { const enc = t => new TextEncoder().encode(t); await intake(new File([enc('Site,User Name,Password\nebay,shop1,abc123\n')], 'Account Login Details.csv'), {});
      await intake(new File([enc('Date,Description,Amount,Card Number\n2026-10-03,ALIEXPRESS,-12.50,4111111111111111\n')], 'bank oct.csv'), {}); return { login: FILES.some(x => /Login/.test(x.name)), card: JSON.stringify(FILES.map(f => f.parts.map(p => [p.rowsRaw || null, p.rows || null, p.lines || null]))).includes('4111111111111111') }; });
    if (pv.login || pv.card) fail('private data was kept: ' + JSON.stringify(pv)); else console.log('PASS private data (logins, card numbers) left out');
    // accounts fixed from the original folder: month / "orders" tabs never make accounts; a file goes to the account named in its folder
    const fx = await pa.evaluate(() => { const tabs = ['June-orders', 'AUG ORDERS SHEET', 'ORDDERS', 'Nov-Orders', 'Sept-orders'].every(notShopTab) && !notShopTab('Brit Choice');
      const n0 = K.acc.length; K.acc.push({ id: 'bfx1', name: 'Fxshop', seller: 'fx-seller', aliases: ['BAY-901', 'Fxshop'], code: 'BAY-901', Team: 'T' }); K.prefs.fixedAcc = true;
      const rec = { name: 'orders.xlsx', path: 'MASTER/Team T/BAY-901 Fxshop', hint: {}, parts: [{ kind: 'mkt_orders', shop: 'Trendz-Orders', sheet: 'Trendz-Orders', rows: [] }, { kind: 'ebay_orders', seller: 'other-seller', rows: [] }] };
      place(rec); const r2 = { name: 'x.xlsx', path: 'MASTER/misc', hint: {}, parts: [{ kind: 'mkt_orders', shop: 'Brit Choice', sheet: 'Brit Choice', rows: [] }] }; place(r2);
      const out = { tabs, a: rec.parts.map(p => p.acct), n: K.acc.length - n0, w: r2.parts[0].waiting }; K.acc = K.acc.filter(a => a.id !== 'bfx1' && a.id !== 'aothersell'); delete K.prefs.fixedAcc; return out; });
    if (!fx.tabs || fx.a[0] !== 'bfx1' || fx.a[1] !== 'bfx1' || fx.n !== 1 || !fx.w) fail('accounts fixed from the folder: ' + JSON.stringify(fx)); else console.log('PASS accounts from the original folder: no accounts made from tab names, files go by folder');
    // an eBay VA cost sheet laid out like a marketplace sheet (Order No, Selling Price, Total Cost, Net Profit) is read as a VA cost sheet
    const vs = await pa.evaluate(() => { const csv = 'Date,Order No,Selling Price,Total Cost,Net Profit\n2026-08-01,12-34567-89012,20,10,8\n2026-08-02,12-34567-89013,15,7,6\n2026-08-03,12-34567-89014,30,12,15\n'; const r = AD.ingest('dan-seller-uk ORDER SHEET.csv', new TextEncoder().encode(csv).buffer); const p = r.parts[0]; return { kind: p.kind, n: p.count, cost: p.rows && p.rows[0] && p.rows[0].cost };
      });
    if (vs.kind !== 'va_sheet' || vs.n !== 3 || vs.cost !== 1000) fail('eBay VA sheet read as: ' + JSON.stringify(vs)); else console.log('PASS an eBay VA sheet with “Order No / Total Cost” is read as the VA cost sheet');
    // the same sheet with a side table that also has an "Order Number" column (lost orders): the eBay order column is still found
    const vs2 = await pa.evaluate(() => { const csv = 'Date,Order No,SKU,Source Order No.,Source Price,Qty,eBay Fee,Selling Price,Total Cost,Net Profit,,deemed VAT,Order Number,Lost\n2026-10-01,23-15215-72723,A1,3076828527016032,7.07,1,2.71,13.99,9.78,4.21,,,,\n2026-10-03,10-15246-70182,A2,3076924835706032,14.21,1,4.42,17.99,18.63,-0.64,,,,\n2026-10-06,09-15263-79811,A3,3076978521946032,31.49,1,7.16,41.99,38.65,3.34,,,,\n'; const p = AD.ingest('Vkool_Orders_SpreadSheet.csv', new TextEncoder().encode(csv).buffer).parts[0]; return { kind: p.kind, n: p.count, cost: p.rows && p.rows[0] && p.rows[0].cost }; });
    if (vs2.kind !== 'va_sheet' || vs2.n !== 3 || vs2.cost !== 707) fail('VA sheet with a side "Order Number" column read as: ' + JSON.stringify(vs2)); else console.log('PASS a VA sheet with a second “Order Number” column (lost orders) is read by its eBay order column');
    // a spoiled (cut short) AliExpress order number is not used to match and is shown as spoiled
    const sp = await pa.evaluate(() => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['eBay Order Number', 'AE Order ID', 'Source Price'], ['11-14790-59906', 17190000, 5], ['14-14782-59709', '1848000000', 6], ['05-14777-28442', 3076828527016032, 7]]), 'Jun'); const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      const p = AD.ingest('va.xlsx', buf).parts[0]; return { kind: p.kind, ae: p.rows.map(r => r.ae), spoiled: (p.aside || []).filter(a => /spoiled/.test(a.reason)).length }; });
    if (sp.kind !== 'va_sheet' || sp.ae[0] !== '' || sp.ae[1] !== '' || sp.ae[2] !== '3076828527016032' || sp.spoiled !== 2) fail('spoiled AliExpress number: ' + JSON.stringify(sp)); else console.log('PASS a spoiled AliExpress order number is not matched and is shown as spoiled');
    // a dropship source list (SKU, Buying Pirce, Sourcing Link) gives the cost per SKU
    const ds = await pa.evaluate(() => { const csv = 'SR#,Title,SKU,Buying Pirce,Sourcing Link,ebay Link\n1,Dog bed,ALX-102C-DOG-1,7.99,https://www.aliexpress.com/item/1.html,https://www.ebay.co.uk/itm/1\n2,Pump,ALX-101B-10001,1.74,https://www.aliexpress.com/item/2.html,https://www.ebay.co.uk/itm/2\n3,Seat,DGO-PET-73092,17.17,https://www.godropship.co.uk/x,https://www.ebay.co.uk/itm/3\n'; const p = AD.ingest('Dropshiping Sheet.csv', new TextEncoder().encode(csv).buffer).parts[0]; return { kind: p.kind, n: p.count, c: p.rows.map(r => r.cost) }; });
    if (ds.kind !== 'stock_cost' || ds.n !== 3 || ds.c.join() !== '799,174,1717') fail('dropship source list read as: ' + JSON.stringify(ds)); else console.log('PASS a dropship source list (SKU + buying price + link) gives the cost per SKU');
    // an "Inventory Done" list with a "SKUs" column and a Total cost per unit is a stock cost list
    const inv = await pa.evaluate(() => { const csv = 'PARENT SKU,SKUs,Product Name,Unit price,VAT,Shipping,Packaging,Warehouse Fee,Total\n,B197-DIGITAL-FOD-MTR,Thermometer,0.61,,1.49,0.3,0.2,2.6\n,B205-TOE-NAIL,Clipper,0.85,,1.49,0.3,0.2,2.84\n,B13-CARTRIM-4,Trim,1.2,,1.49,0.3,0.2,3.19\n'; const p = AD.ingest('Inventory Done.csv', new TextEncoder().encode(csv).buffer).parts[0]; return { kind: p.kind, n: p.count, c: p.rows && p.rows.map(r => r.cost).join() }; });
    if (inv.kind !== 'stock_cost' || inv.n !== 3 || inv.c !== '260,284,319') fail('Inventory Done list read as: ' + JSON.stringify(inv)); else console.log('PASS an inventory list with a “SKUs” column gives the landed cost per SKU');
    // the owner adds an account, a team and a VA himself; a folder account's change is kept by the old-copy guard
    const ad = await pa.evaluate(() => { const keep = K.acc.slice(), reg = JSON.stringify(K.reg); K.prefs.fixedAcc = true; K.prefs.fixedDefs = [{ code: 'BAY-903', shop: 'Hshop', client: 'H', team: 'Team H' }]; K.acc = [{ id: 'bbay903', name: 'Hshop', Team: 'Team H', code: 'BAY-903' }];
      const t = JSON.parse(AD_API.addListItem('Team', 'Team New')), r = JSON.parse(AD_API.addAccount(JSON.stringify({ name: 'Brit Choice', code: 'BAY-135', team: 'Team New', va: 'Ali', platform: 'OnBuy' })));
      const dupe = JSON.parse(AD_API.addAccount(JSON.stringify({ name: 'brit choice' }))); AD_API.setAccount('bbay903', JSON.stringify({ team: 'Team New' })); fixedGuard();
      const out = { t: t.ok, r: r.ok, dupe: dupe.ok, has: K.acc.some(a => a.name === 'Brit Choice' && a.Platform === 'OnBuy'), team: K.acc.find(a => a.id === 'bbay903').Team, inReg: K.reg.Team.includes('Team New') && (K.reg.VA || []).includes('Ali'), lists: JSON.parse(AD_API.accounts()).lists.va.includes('Ali') };
      K.acc = keep; K.reg = JSON.parse(reg); delete K.prefs.fixedAcc; delete K.prefs.fixedDefs; try { localStorage.removeItem('ad-fixed'); } catch (e) { } return out; });
    if (!ad.t || !ad.r || ad.dupe || !ad.has || ad.team !== 'Team New' || !ad.inReg || !ad.lists) fail('adding accounts / teams: ' + JSON.stringify(ad)); else console.log('PASS the owner adds accounts, teams and VAs; changes to folder accounts are kept');
    // a stock list whose Total is quantity × price: the cost per unit is the price, not the total
    const lq = await pa.evaluate(() => { const csv = 'SKU,Qty,Price,Total\nK140-INFLATOR,12,22.13,265.56\nK110-BRUSH,15,12.55,188.25\nK139-INFLATOR-S,10,16.13,161.30\n'; const p = AD.ingest('LIQ-Stock.csv', new TextEncoder().encode(csv).buffer).parts[0]; return { kind: p.kind, c: p.rows && p.rows.map(r => r.cost).join() }; });
    if (lq.kind !== 'stock_cost' || lq.c !== '2213,1255,1613') fail('stock list total vs price: ' + JSON.stringify(lq)); else console.log('PASS a stock list with Qty × Price = Total uses the price per unit');
    // a store listing / pricing tab gives selling prices, never costs
    const sl = await pa.evaluate(() => { const csv = 'SKU,Title,Price,Total\nB240-WINDOW-HAND-WHITE-1,Window handle,58,58\nB241-X,Thing,12,12\nB242-Y,Other,9,9\n'; const r = AD.ingest('Store listing.csv', new TextEncoder().encode(csv).buffer); const p = r.parts[0]; return { kind: p.kind, n: p.count || 0 }; });
    if (sl.n) fail('store listing read as costs: ' + JSON.stringify(sl)); else console.log('PASS a store listing (selling prices) is not used as cost');
    // an order sheet of another shop/site (e.g. “Oct-US”) inside an eBay account's VA sheet is not counted on that eBay account
    const us = await pa.evaluate(() => { const rec = { name: 'Shop Uk.xlsx', path: '', hint: { acct: 'com365' }, parts: [{ kind: 'va_sheet', sheet: 'AUG', rows: [{ order: '12-12345-67890', cost: 500 }] }, { kind: 'mkt_orders', sheet: 'Oct-US', month: '2026-10', rows: [{ order: 'X1', sale: 1000 }] }] }; place(rec); const m = rec.parts[1]; return { waiting: !!m.waiting, acct: m.acct, va: rec.parts[0].acct }; });
    if (!us.waiting || us.acct || us.va !== 'com365') fail('US tab in an eBay VA sheet: ' + JSON.stringify(us)); else console.log('PASS an order sheet of another shop inside an eBay VA sheet is kept aside, not counted on the eBay account');
    // a month with no cost at all is a mistake (the VA sheet of the account is missing)
    const nv = await pa.evaluate(() => { const L = allAudits().filter(x => x.A && x.A.kind === 'ebay'); if (!L.length) return { skip: true }; const x = L[0]; const keep = costsFor; costsFor = () => AD.buildCosts([], []); const ga = getAudit; let out; try { invalidate(); const an = anomalies(x.a); out = { got: Object.values(an).flat().some(t => t.kind === 'noVaSheet'), sold: (getAudit(x.a.id, x.m).nCostMissing || 0) }; } finally { costsFor = keep; invalidate(); } return out; });
    if (!nv.skip && nv.sold >= 10 && !nv.got) fail('no cost at all not flagged: ' + JSON.stringify(nv)); else console.log('PASS a month with no cost at all is flagged as a mistake ' + JSON.stringify(nv));
    // the owner's choice for a tab is remembered when the same file is read again (new copy, new hash)
    const pk = await pa.evaluate(async () => { const csv = n => 'Date,Order No,Selling Price,Onbuy Fee,Total Cost,Net Profit\n2026-08-01,T8K2-77AB,20,2,10,8\n2026-08-02,T8K2-77AC,15,1.5,7,' + n + '\n'; const id = JSON.parse(AD_API.addAccount(JSON.stringify({ name: 'Pick Test Shop', platform: 'OnBuy' }))).id;
      const r1 = await intake(new File([csv(6)], 'Pick Order Sheet.csv'), {}); await AD_API.setPart(r1.rec.id, 0, JSON.stringify({ acct: id }));
      const keep = FILES.indexOf(r1.rec); FILES.splice(keep, 1); const r2 = await intake(new File([csv(7)], 'Pick Order Sheet.csv'), {}); const got = r2.rec.parts[0].acct;
      FILES.splice(FILES.indexOf(r2.rec), 1); K.acc = K.acc.filter(a => a.id !== id); delete K.prefs.picks; return { got, id }; });
    const pw = await pa.evaluate(async () => { const id = JSON.parse(AD_API.addAccount(JSON.stringify({ name: 'Pick Wait Shop', platform: 'OnBuy' }))).id; const rec = { id: 'pw1', name: 'PW Order Sheet.xlsx', parts: [{ kind: 'mkt_orders', sheet: 'June 2026', month: '2026-06', waiting: true, acct: null, rows: [] }], status: 'ok' }; FILES.push(rec); K.picks = K.picks || {}; K.picks[pickKey(rec, rec.parts[0])] = { acct: id, use: true, at: new Date().toISOString() }; replaceWaiting(); const got = rec.parts[0].acct; FILES.splice(FILES.indexOf(rec), 1); K.acc = K.acc.filter(a => a.id !== id); K.picks = {}; return { got, id }; });
    if (pw.got !== pw.id) fail('saved choice not put back on a waiting tab: ' + JSON.stringify(pw)); else console.log('PASS a tab still waiting gets the owner’s saved choice back by itself');
    if (pk.got !== pk.id) fail('choice not remembered on a new read: ' + JSON.stringify(pk)); else console.log('PASS the owner’s choice for a tab is kept when the file is read again');
    // a big file is read in the background worker: the same result as reading it on the page, and the page keeps working meanwhile
    const wk = await pa.evaluate(async () => { const head = 'Transaction creation date,Type,Order number,Gross transaction amount,Net amount\n'; let body = ''; for (let i = 0; i < 6000; i++) body += `2026-08-${String(1 + i % 28).padStart(2, '0')},Order,${String(10 + i % 80).padStart(2, '0')}-1${String(i).padStart(4, '0')}-${String(10000 + i)},${(i % 50) + 1}.99,${(i % 50)}.50\n`; const buf = new TextEncoder().encode(head + body).buffer;
      let ticks = 0; const t = setInterval(() => ticks++, 20); const a = await ingestAsync('big.csv', buf); clearInterval(t); const b = AD.ingest('big.csv', buf); return { same: JSON.stringify(a) === JSON.stringify(b), size: buf.byteLength, ticks, worker: !!INGW.w && !INGW.off }; });
    if (!wk.same || !wk.worker) fail('background reader: ' + JSON.stringify(wk)); else console.log('PASS a big file is read in the background with the same result ' + JSON.stringify(wk));
    // an OnBuy sheet stays a marketplace sheet
    const ob = await pa.evaluate(() => { const csv = 'Date,Order No,Selling Price,Onbuy Fee,Total Cost,Net Profit\n2026-08-01,T8K2-77AB,20,2,10,8\n2026-08-02,T8K2-77AC,15,1.5,7,6\n2026-08-03,T8K2-77AD,30,3,12,15\n'; return AD.ingest('WAL ONBUY.csv', new TextEncoder().encode(csv).buffer).parts[0].kind; });
    if (ob !== 'mkt_orders') fail('OnBuy sheet read as ' + ob); else console.log('PASS an OnBuy sheet stays a marketplace order sheet');
    // a file that was set aside with the old data comes in again when read from the original folder
    const asd = await pa.evaluate(async () => { const enc = t => new TextEncoder().encode(t); const csv = 'Date,Description,Amount\n2026-10-03,EBAY PAYOUT,39.74\n'; const f = new File([enc(csv)], 'aside test.csv');
      const r1 = await intake(f, {}); const rec = r1.rec; FILES.splice(FILES.indexOf(rec), 1); await DB.del('files', rec.id); await DB.put('archive', rec.id, Object.assign({}, rec, { asideAt: 'x' }));
      const r2 = await intake(new File([enc(csv)], 'aside test.csv'), {}); const back = FILES.some(x => x.name === 'aside test.csv'); const i = FILES.findIndex(x => x.name === 'aside test.csv'); if (i > -1) FILES.splice(i, 1); return { back, dup: !!r2.dup }; });
    if (!asd.back || asd.dup) fail('file set aside did not come back: ' + JSON.stringify(asd)); else console.log('PASS a file set aside with the old data comes back when read again');
    const asd2 = await pa.evaluate(async () => { const enc = t => new TextEncoder().encode(t); const csv = 'Date,Description,Amount\n2026-10-04,EBAY PAYOUT,41.10\n';
      const r1 = await intake(new File([enc(csv)], 'hist test.csv'), {}); const rec = r1.rec; FILES.splice(FILES.indexOf(rec), 1); await DB.del('files', rec.id); const h = Object.assign({}, rec, { asideAt: 'x', _hist: true }); FILES.push(h);
      const r2 = await intake(new File([enc(csv)], 'hist test.csv'), {}); const live = FILES.filter(x => x.name === 'hist test.csv'); const res = { dup: !!r2.dup, live: live.length, hist: live.filter(x => x._hist).length }; live.forEach(x => FILES.splice(FILES.indexOf(x), 1)); await DB.del('files', rec.id); return res; });
    if (asd2.dup || asd2.live !== 1 || asd2.hist !== 0) fail('old copy shown for history blocked the file: ' + JSON.stringify(asd2)); else console.log('PASS an old set-aside copy kept for history does not stop the file coming in');
    // an old device's copy cannot bring back accounts set aside, nor drop a folder account
    const gd = await pa.evaluate(async () => { const keep = K.acc.slice(); K.prefs.fixedAcc = true; K.prefs.fixedDefs = [{ code: 'BAY-902', shop: 'Gshop', client: 'G', team: 'Team G', seller: 'g-seller' }]; K.prefs.accGone = ['aoldone'];
      K.acc = [{ id: 'aoldone', name: 'old one' }, { id: 'bbay902', name: 'wrong name', Team: 'x', code: 'BAY-902' }]; const ch = fixedGuard(); const out = { ch, ids: K.acc.map(a => a.id + ':' + a.name + ':' + a.Team) };
      K.acc = keep; delete K.prefs.fixedAcc; delete K.prefs.fixedDefs; delete K.prefs.accGone; return out; });
    if (!gd.ch || gd.ids.join() !== 'bbay902:Gshop:Team G') fail('folder accounts guard: ' + JSON.stringify(gd)); else console.log('PASS an old copy from another device cannot change the folder accounts');
    // B: new screens, empty data, everything dropped in the importer
    const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route('https://**', r => r.abort()); await p.goto(base + '/next/index.html#/import'); await p.waitForSelector('[data-tour=drop] input[type=file]', { state: 'attached', timeout: 90000 });
    await p.waitForFunction(() => { const f = document.querySelector('iframe'); return f && f.contentWindow.AD_API && f.contentWindow.AD_API.ready(); }, null, { timeout: 90000 });
    const all = [path.join(tmp, 'golden.zip'), path.join(tmp, 'notes.docx'), path.join(tmp, 'photo.png'), path.join(tmp, 'random.bin')];
    await p.setInputFiles('[data-tour=drop] input[type=file]', all);
    await p.waitForSelector('text=Reading 4 of 4', { timeout: 120000 });
    const got = await p.evaluate(() => JSON.parse(document.querySelector('iframe').contentWindow.AD_API.board(false)).totals);
    if (got.profit !== want.profit) fail(`profit from the importer ${got.profit} ≠ direct ${want.profit}`); else console.log('PASS importer audit = direct audit to the penny (' + got.profit + ')');
    const F = await p.evaluate(() => JSON.parse(document.querySelector('iframe').contentWindow.AD_API.files()));
    const nm = F.files.map(f => f.name); for (const n of ['notes (tables).csv', 'photo.png', 'random.bin']) if (!nm.some(x => x === n || x.startsWith(n.split('.')[0]))) fail('not kept: ' + n);
    if (!F.files.some(f => /Transaction/i.test(f.name) && /golden\.zip/.test(f.path))) fail('zip contents not read with their path');
    console.log('PASS kept every file: ' + nm.length + ' files (zip opened, Word tables, picture, unknown binary)');
    // a decision: switch one part off and on; account/month change
    const B0 = await p.evaluate(() => JSON.parse(document.querySelector('iframe').contentWindow.AD_API.board(false))); const tf = F.files.find(f => f.parts.some(q => q.kind === 'ebay_txn' && q.month === B0.months[B0.months.length - 1])); const fid = tf.id, pi = tf.parts.find(q => q.kind === 'ebay_txn' && q.month === B0.months[B0.months.length - 1]).i;
    const off = await p.evaluate(async ([id, i]) => { const A = document.querySelector('iframe').contentWindow.AD_API; await A.setPart(id, i, JSON.stringify({ use: false })); const t1 = JSON.parse(A.board(false)).totals.profit; await A.setPart(id, i, JSON.stringify({ use: true })); const t2 = JSON.parse(A.board(false)).totals.profit; return [t1, t2]; }, [fid, pi]);
    if (off[0] === want.profit || off[1] !== want.profit) fail('Use off/on does not change the audit: ' + off); else console.log('PASS Use off leaves it out, Use on brings it back');
    // a new layout: kept aside, mapped once from the new screen, then read
    const csv = 'Some bank export\nWhen,Money moved,What happened\n2026-10-03,39.74,EBAY PAYOUT\n2026-10-05,-12.50,ALIEXPRESS\n';
    const mp = await p.evaluate(async c => { const A = document.querySelector('iframe').contentWindow.AD_API; const r = JSON.parse(await A.importFile('odd bank.csv', new TextEncoder().encode(c).buffer, ''));
      const F = JSON.parse(A.files()); const f = F.files.find(x => x.name === 'odd bank.csv'); const pt = f.parts[0]; const info = JSON.parse(A.mapInfo(f.id, 0)); if (!info) return { state: pt.state, info: null };
      const g = JSON.parse(A.guessMap(f.id, 0, 'statement', info.hrow)); const a = JSON.parse(await A.applyMapping(f.id, 0, 'statement', info.hrow, JSON.stringify(g)));
      const F2 = JSON.parse(A.files()); return { state: pt.state, hrow: info.hrow, guess: g, applied: a, after: F2.files.find(x => x.name === 'odd bank.csv').parts[0] }; }, csv);
    if (!mp.applied || !mp.applied.ok || mp.applied.count !== 2 || mp.after.kind !== 'statement') fail('mapping a new layout failed: ' + JSON.stringify(mp).slice(0, 400)); else console.log('PASS new layout kept aside, mapped (guessed columns), read: ' + mp.applied.count + ' rows');
    await p.click('text=All files in the tool'); await p.waitForSelector('.ant-table-row');
    if (errs.length) fail('page errors: ' + errs.slice(0, 3).join(' | '));
  } catch (e) { fail(e.message); } finally { await b.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (!process.exitCode) console.log('ALL IMPORTER TESTS PASS');
});
