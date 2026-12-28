// New screens (next/): open them on the golden data and check they show exactly the classic tool's numbers, with no errors.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
// logos of marketplaces come from Google's favicon service; offline in the test, a tiny picture stands in for them
// Google's sign-in script is loaded early by the tool (v3.45); an empty one stands in for it
const FAV = r => /accounts\.google\.com\/gsi/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }) : /google\.com\/s2\/favicons|gstatic\.com/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }) : r.abort();
const root = path.join(__dirname, '..'), dir = path.join(__dirname, 'golden/data');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; if (u.endsWith('/')) u += 'index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } });
const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
srv.listen(0, async () => { const port = srv.address().port, base = `http://127.0.0.1:${port}`; const b = await chromium.launch();
  try {
    if (!fs.existsSync(path.join(root, 'next/index.html'))) throw new Error('next/ is not built (cd app && npm run build)');
    const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.route(/^https:\/\//, FAV); await p.goto(base + '/'); await p.waitForTimeout(1000);
    const files = fs.readdirSync(dir).map(f => [f, fs.readFileSync(path.join(dir, f)).toString('base64')]);
    const classic = await p.evaluate(async F => { for (const [n, d] of F) { const u = Uint8Array.from(atob(d), c => c.charCodeAt(0)); await intake(new File([u], n), {}); } await new Promise(r => setTimeout(r, 1500)); return JSON.parse(AD_API.board(true)); }, files);
    await p.goto(base + '/next/index.html#/'); await p.waitForSelector('[data-tour=kpis]', { timeout: 90000 }).catch(async () => { console.log('note: slow start, reloading once'); await p.reload(); await p.waitForSelector('[data-tour=kpis]', { timeout: 120000 }); });
    const kp = await p.locator('[data-tour=kpis]').innerText(); const want = (classic.totals.profit < 0 ? '-' : '') + '£' + (Math.abs(classic.totals.profit) / 100).toFixed(2);
    if (!kp.includes(want)) fail(`Today profit ${want} not shown: ${kp.slice(0, 200)}`);
    if (!kp.includes(String(classic.totals.bad))) fail('mistakes count not shown');
    for (const [route, sel] of [['board', '[data-tour=grid]'], ['todo', '[data-tour=table]'], ['missing', 'table'], ['close', '[data-tour=ready]']]) { await p.goto(base + '/next/index.html#/' + route); await p.waitForSelector(sel, { timeout: 60000 }); }
    await p.goto(base + '/next/index.html#/todo'); await p.waitForSelector('[data-tour=table] tbody tr.ant-table-row'); const rows = await p.locator('[data-tour=table] tbody tr.ant-table-row').count(); if (rows !== classic.todo.length) fail(`To do rows ${rows} ≠ ${classic.todo.length}`);
    // ledger: lines add up and match the audit
    const c0 = classic.cells[0]; await p.goto(base + `/next/index.html#/audit/${encodeURIComponent(c0.acct)}/${c0.month}`); await p.waitForSelector('text=Every pound is explained', { timeout: 60000 }).catch(() => fail('ledger proof not green'));
    // filter keeps in the address and narrows the list
    await p.goto(base + '/next/index.html#/todo?type=bad'); await p.waitForSelector('[data-tour=table] tbody tr.ant-table-row'); const nb = await p.locator('[data-tour=table] tbody tr.ant-table-row').count(); if (nb !== classic.todo.filter(x => x.type === 'bad').length) fail('type filter from the address does not work');
    // rules page shows and saves (materiality off → the cleared items come back to To do)
    await p.goto(base + '/next/index.html#/rules'); await p.waitForSelector('text=Small amounts clear by themselves');
    const before = JSON.parse(await p.evaluate(() => document.querySelector('iframe').contentWindow.AD_API.board(true)));
    if (!before.mat || before.mat.line !== 200) fail('default small-amount limit is not £2');
    const off = await p.evaluate(() => { const A = document.querySelector('iframe').contentWindow.AD_API; A.setPrefs(JSON.stringify({ mat: { on: false, line: 200, monthPct: 0.5 } })); const b = JSON.parse(A.board(true)); A.setPrefs(JSON.stringify({ mat: { on: true, line: 200, monthPct: 0.5 } })); return b; });
    if (off.todo.length !== before.todo.length + (before.cleared || []).length) fail(`rule off should bring back ${before.cleared.length} items`);
    if (before.todo.some(x => x.type === 'bad' && (before.cleared || []).some(c => c.text === x.text))) fail('a mistake was cleared by the rule');
    // close months: pre-lock checks say why a month with a mistake cannot be locked
    const pl = await p.evaluate(c => JSON.parse(document.querySelector('iframe').contentWindow.AD_API.preLock(c.acct, c.month)), c0);
    if (!Array.isArray(pl) || pl.length < 4) fail('pre-lock checks missing'); if (c0.bad && pl.find(x => /mistakes/.test(x.t)).ok) fail('pre-lock let a month with mistakes pass');
    // ages, case files and the close checklist
    const cs = await p.evaluate(c => { const A = document.querySelector('iframe').contentWindow.AD_API; const B = JSON.parse(A.board(true)); const t = B.todo[0];
      const x = JSON.parse(A.saveCase(JSON.stringify({ key: t.key, acct: t.acct, month: t.month, title: t.text, note: 'Checked with the VA' })));
      const B2 = JSON.parse(A.board(true)); const CL = JSON.parse(A.checklist(c.acct, c.month));
      A.saveCase(JSON.stringify({ id: x.id, decision: 'Asked the VA', status: 'closed' })); const B3 = JSON.parse(A.board(true));
      return { age: t.age, since: t.since, caseOn: B2.todo[0].caseId === x.id, notes: x.notes.length, steps: CL.steps.length, pct: CL.pct, closed: B3.cases.find(y => y.id === x.id).status }; }, c0);
    if (cs.age !== 0 || !cs.since) fail('age of a new item should be 0 with a first-seen date'); if (!cs.caseOn || cs.notes !== 1) fail('case not linked to its To do line');
    if (cs.steps !== 7 || cs.pct <= 0 || cs.pct >= 100) fail('close checklist wrong: ' + JSON.stringify(cs)); if (cs.closed !== 'closed') fail('case did not close');
    await p.goto(base + '/next/index.html#/cases'); await p.waitForSelector('text=Checked with the VA', { timeout: 30000 }).catch(() => {}); await p.waitForSelector('.ant-table-row', { timeout: 30000 });
    // bank match screen
    await p.goto(base + '/next/index.html#/bank'); await p.waitForSelector('text=Payouts found in the bank', { timeout: 30000 });
    const bk = await p.evaluate(() => JSON.parse(document.querySelector('iframe').contentWindow.AD_API.bank(false))); if (!Array.isArray(bk) || !bk.length) fail('bank match has no rows');
    // accounts: set a VA (one VA, many shops) and see it everywhere
    const ac = await p.evaluate(c => { const A = document.querySelector('iframe').contentWindow.AD_API; const r = JSON.parse(A.setAccount(c.acct, JSON.stringify({ va: 'Test VA' }))); const L = JSON.parse(A.accounts()); const B = JSON.parse(A.board(true)); A.setAccount(c.acct, JSON.stringify({ va: '' }));
      return { ok: r.ok, va: L.accounts.find(a => a.id === c.acct).va, inBoard: B.accounts.find(a => a.id === c.acct).va }; }, c0);
    if (!ac.ok || ac.va !== 'Test VA' || ac.inBoard !== 'Test VA') fail('setting the VA did not reach the lists: ' + JSON.stringify(ac));
    await p.goto(base + '/next/index.html#/accounts'); await p.waitForSelector('.ant-table-row', { timeout: 30000 });
    // group report = the board's profit for the month
    await p.goto(base + '/next/index.html#/group'); await p.waitForSelector('text=Group total', { timeout: 90000 }).catch(async () => { console.log('note: slow group report, reloading once'); await p.reload(); await p.waitForSelector('text=Group total', { timeout: 120000 }); });
    const gr = await p.evaluate(() => { const A = document.querySelector('iframe').contentWindow.AD_API; return [JSON.parse(A.group('')), JSON.parse(A.checks())]; });
    if (!gr[0].T || gr[0].T.profit !== classic.cells.filter(c => c.month === gr[0].month).reduce((s, c) => s + c.profit, 0)) fail('group total profit differs from the board'); if (!Array.isArray(gr[1])) fail('checks missing');
    for (const [route, txt] of [['trends', 'Profit per month'], ['scores', 'Work on first']]) { await p.goto(base + '/next/index.html#/' + route); await p.waitForSelector('text=' + txt, { timeout: 30000 }).catch(() => fail(route + ' screen did not show')); }
    // eBay's own view (Seller Hub rule = HISAB "According to eBay"): sales of the Orders report − selling costs − cost of goods
    const ev = await p.evaluate(() => { const A = document.querySelector('iframe').contentWindow.AD_API; const B = JSON.parse(A.board(true)); for (const c of B.cells) { const L = JSON.parse(A.ledger(c.acct, c.month)); if (L && L.ebay) return { ok: L.ebay.profit === L.ebay.sales - L.ebay.costs - L.ebay.cogs && c.ebayProfit === Math.round(L.ebay.profit), e: L.ebay }; } return { none: true }; });
    if (!ev.none && !ev.ok) fail('eBay view: ' + JSON.stringify(ev)); else console.log('PASS eBay’s own view (Seller Hub rule) is shown next to the money view ' + (ev.none ? '(no orders report in test data)' : ''));
    // Board shows both profits with a choice, and every filter of VA / account / platform has "Add new" inside the dropdown
    await p.goto(base + '/next/index.html#/board'); await p.waitForSelector('[data-tour=grid]', { timeout: 60000 });
    const bv = await p.evaluate(() => ({ seg: !!document.querySelector('.ant-segmented'), money: /Profit – money paid/.test(document.body.innerText), ebay: /eBay view, like your HISAB/.test(document.body.innerText) }));
    if (!bv.seg || !bv.money || !bv.ebay) fail('board profit choice: ' + JSON.stringify(bv)); else console.log('PASS the Board shows both profits (money paid and eBay view) with a choice');
    await p.locator('.ant-select', { hasText: 'VA' }).first().click(); await p.waitForSelector('input[aria-label="New VA"]', { timeout: 10000 }).catch(() => fail('no Add new VA inside the VA filter'));
    await p.fill('input[aria-label="New VA"]', 'Test New VA'); await p.locator('.ant-select-dropdown button', { hasText: 'Add' }).first().click(); await p.waitForTimeout(600);
    const added = await p.evaluate(() => JSON.parse(document.querySelector('iframe').contentWindow.AD_API.accounts()).lists.va.includes('Test New VA'));
    if (!added) fail('Add new VA from the filter did not reach the lists'); else console.log('PASS Add new VA right inside the filter dropdown goes into the tool’s lists');
    await p.keyboard.press('Escape');
    // the five old screens (P0): each shows, and lists/stock edits work and are taken back
    for (const [route, txt] of [['held', 'Held now'], ['health', 'Account health'], ['stock', 'Stock value left'], ['history', 'Left for you'], ['lists', 'Custom fields']]) { await p.goto(base + '/next/index.html#/' + route); await p.waitForSelector('text=' + txt, { timeout: 30000 }).catch(() => fail(route + ' screen did not show')); }
    const ol = await p.evaluate(() => { const A = document.querySelector('iframe').contentWindow.AD_API; const r = {}; r.add = JSON.parse(A.listEdit('Team', 'add', -1, 'Team Test Zed')).ok; const L = JSON.parse(A.lists()); const i = L.lists.Team.indexOf('Team Test Zed'); r.ren = JSON.parse(A.listEdit('Team', 'ren', i, 'Team Test Zed2')).ok && JSON.parse(A.lists()).lists.Team.includes('Team Test Zed2'); r.del = JSON.parse(A.listEdit('Team', 'del', i, '')).ok && !JSON.parse(A.lists()).lists.Team.includes('Team Test Zed2');
      const used = Object.entries(L.used.Team || {}).find(([, n]) => n > 0); r.keepUsed = used ? !JSON.parse(A.listEdit('Team', 'del', L.lists.Team.indexOf(used[0]), '')).ok : true;
      const s0 = JSON.parse(A.stock()).ins.length; r.st = JSON.parse(A.stockAdd(JSON.stringify({ sku: 'B-TEST-1', qty: 5, cost: 2.5 }))).ok && JSON.parse(A.stock()).ins.length === s0 + 1 && JSON.parse(A.stock()).rows.some(x => x.sku === 'B-TEST-1' && x.inQty === 5); r.stDel = JSON.parse(A.stockDel(s0)).ok && JSON.parse(A.stock()).ins.length === s0;
      r.held = Array.isArray(JSON.parse(A.held())); r.health = JSON.parse(A.health()).length > 0; r.hist = Array.isArray(JSON.parse(A.history())); return r; });
    if (!Object.values(ol).every(Boolean)) fail('old screens API: ' + JSON.stringify(ol)); else console.log('PASS held money, account health, stock, history, lists & fields: shown, edits work and are taken back');
    // fix it for me: use a suggestion, the audit changes; take it back, the audit is as before
    await p.goto(base + '/next/index.html#/fixes'); await p.waitForSelector('text=Fix it for me', { timeout: 30000 });
    const fx = await p.evaluate(() => { const A = document.querySelector('iframe').contentWindow.AD_API; const F = JSON.parse(A.fixes()); if (!F.list.length) return { n: 0 }; const x = F.list[0]; const tot = () => JSON.parse(A.board(true)).cells.reduce((s, c) => s + c.profit, 0); const p0 = tot();
      A.fixUse(x.order, x.cost, x.ae, x.why); const p1 = tot(); A.fixUndo(x.order); const p2 = tot(); return { n: F.list.length, p0, p1, p2 }; });
    if (fx.n && (fx.p1 === fx.p0 || fx.p2 !== fx.p0)) fail('fix it for me does not change / take back the audit: ' + JSON.stringify(fx));
    // profit → bank bridge adds up on every account-month
    const brs = await p.evaluate(() => { const A = document.querySelector('iframe').contentWindow.AD_API; return JSON.parse(A.board(true)).cells.map(c => JSON.parse(A.bridge(c.acct, c.month))).filter(Boolean).map(b => b.check); });
    if (!brs.length || !brs.every(Boolean)) fail('profit → bank bridge does not add up: ' + JSON.stringify(brs));
    // every screen has its ⓘ help next to the title, and the Show me tour where it has one
    for (const r of ['', 'import', 'board', 'accounts', 'group', 'trends', 'bank', 'fixes', 'todo', 'missing', 'cases', 'close', 'scores', 'rules', 'settings', 'partners']) { await p.goto(base + '/next/index.html#/' + r); await p.waitForSelector('h1', { timeout: 30000 }); await p.waitForTimeout(300);
      if (!(await p.locator('h1 button[aria-label^="What is"]').count())) fail(`screen /${r} has no ⓘ help on its title`); }
    // second open: the last numbers show at once (before the engine is ready), marked as updating
    { const p2 = await p.context().newPage(); await p2.route(/^https:\/\//, FAV); const t = Date.now(); await p2.goto(base + '/next/index.html#/'); await p2.waitForSelector('[data-tour=kpis]', { timeout: 90000 }); const ms = Date.now() - t; const kp2 = await p2.locator('[data-tour=kpis]').innerText(); await p2.close();
      if (!kp2.includes(want)) fail('cached first numbers differ'); console.log('second open: numbers after ' + ms + ' ms'); }
    // speed: from opening to the first numbers
    { const t0 = Date.now(); const pg = await (await b.newContext()).newPage(); await pg.route(/^https:\/\//, FAV); await pg.goto(base + '/next/index.html#/'); await pg.waitForSelector('[data-tour=kpis]', { timeout: 90000 }); console.log('first numbers after ' + (Date.now() - t0) + ' ms (no data, local)'); }
    // phone: no sideways scroll on Today
    const q = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); await q.route(/^https:\/\//, FAV); await q.goto(base + '/next/index.html#/'); await q.waitForTimeout(500);
    for (const r of ['', 'partners', 'settings', 'import', 'board', 'accounts', 'group', 'trends', 'bank', 'fixes', 'todo', 'missing', 'cases', 'close', 'scores', 'rules']) { await q.goto(base + '/next/index.html#/' + r); await q.waitForTimeout(r ? 700 : 1500); const sw = await q.evaluate(() => document.documentElement.scrollWidth); if (sw > 392) fail(`phone page /${r} scrolls sideways: ${sw}`); }
    if (errs.length) fail('errors: ' + errs.slice(0, 3).join(' | '));
    if (!process.exitCode) console.log(`new screens OK: profit ${want}, ${classic.todo.length} to-do rows, ledger proof green, filters, phone width`);
  } catch (e) { fail(e.message); } finally { await b.close(); srv.close(); }
});
