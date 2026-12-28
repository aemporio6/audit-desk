// Every new screen on a phone (412 px wide, like a Samsung S25 Ultra): no sideways page scroll, menu reachable, nothing cut off.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
// logos of marketplaces come from Google's favicon service; offline in the test, a tiny picture stands in for them
// Google's sign-in script is loaded early by the tool (v3.45); an empty one stands in for it
const FAV = r => /accounts\.google\.com\/gsi/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }) : /google\.com\/s2\/favicons|gstatic\.com/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }) : r.abort();
const root = path.join(__dirname, '..'), dir = path.join(__dirname, 'golden/data');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; if (u.endsWith('/')) u += 'index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } });
let fails = 0; const fail = m => { fails++; console.log('FAIL', m); };
const ROUTES = ['', 'board', 'todo', 'missing', 'close', 'rules', 'cases', 'bank', 'accounts', 'import', 'group', 'trends', 'scores', 'fixes', 'settings', 'partners', 'held', 'health', 'stock', 'history', 'lists', 'drive', 'start', 'hisab', 'run'];
srv.listen(0, async () => { const base = `http://127.0.0.1:${srv.address().port}`; const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route(/^https:\/\//, FAV); await p.goto(base + '/'); await p.waitForTimeout(1000);
    const files = fs.readdirSync(dir).map(f => [f, fs.readFileSync(path.join(dir, f)).toString('base64')]);
    await p.evaluate(async F => { for (const [n, d] of F) { const u = Uint8Array.from(atob(d), c => c.charCodeAt(0)); await intake(new File([u], n), {}); } await new Promise(r => setTimeout(r, 1500)); }, files);
    const c0 = await p.evaluate(() => JSON.parse(AD_API.board(true)).cells[0]); if (c0) ROUTES.push(`audit/${encodeURIComponent(c0.acct)}/${c0.month}`, ...['', '?step=money', '?step=shares', '?step=dates', '?step=proofs', '?step=lines', '?step=files'].map(q => `hisab/${encodeURIComponent(c0.acct)}${q}`));
    const rows = [];
    for (const r of ROUTES) {
      await p.goto(base + '/next/index.html#/' + r); await p.waitForSelector('h1', { timeout: 90000 }).catch(() => fail(r + ': no title'));
      await p.waitForTimeout(700);
      const m = await p.evaluate(() => { const W = innerWidth; const over = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); if (!b.width || e.closest('.ant-table-content, .ant-table-body, .ant-tabs-nav, [style*="overflow"], .ant-select-dropdown, .ant-segmented')) return false; return b.right > W + 2 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map(e => (e.className && String(e.className).slice(0, 40)) + ':' + Math.round(e.getBoundingClientRect().right));
        return { sw: document.documentElement.scrollWidth, W, over, menu: !!document.querySelector('button[aria-label="Menu"]'), h1: (document.querySelector('h1') || {}).innerText }; });
      rows.push(`${r || 'today'}: ${m.sw <= m.W + 1 ? 'ok' : 'SCROLLS ' + m.sw}`);
      if (m.sw > m.W + 1) fail(`${r || 'today'} scrolls sideways on a phone (${m.sw} > ${m.W}): ${m.over.join(' | ')}`);
      if (!m.menu) fail(`${r || 'today'}: no menu button on a phone`);
    }
    console.log(rows.join('\n'));
    if (errs.length) fail('page errors: ' + errs.slice(0, 3).join(' | '));
  } catch (e) { fail(e.message); }
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PHONE CHECKS PASS'); process.exitCode = fails ? 1 : 0;
});
