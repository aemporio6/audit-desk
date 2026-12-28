// The night audit (server, Node, no screen) must give the same numbers as the tool in the browser – to the penny.
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = path.join(__dirname, '..'); let F = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) F++; };
if (!fs.existsSync(path.join(root, 'server/night/node_modules/jsdom'))) execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(root, 'server/night'), stdio: 'inherit' });
const sets = [[path.join(root, 'test/golden/data'), path.join(root, 'test/golden/expected.json')]].concat((process.env.AD_PRIVATE || '').split(':').filter(Boolean).map(d => [d, path.join(d, 'expected.json')]));
for (const [dir, expF] of sets) {
  const out = path.join(os.tmpdir(), 'night-' + process.pid + '.json');
  try { execFileSync('node', [path.join(root, 'server/night/night.js'), '--fake-drive', dir, '--out', out], { stdio: 'pipe', timeout: 300000, env: Object.assign({}, process.env, { AD_NIGHT_CONFIG: '' }) }); } catch (e) { ok(false, `${dir}: night run failed ${String(e.stderr || e).slice(0, 300)}`); continue; }
  const R = JSON.parse(fs.readFileSync(out, 'utf8')), E = JSON.parse(fs.readFileSync(expF, 'utf8'));
  const bad = Object.entries(E.months).filter(([m, x]) => { const r = R.rows.find(y => y.month === m); return !r || r.profit !== x.profit || (x.gross != null && r.sales !== x.gross); }).map(([m, x]) => `${m}: ${(R.rows.find(y => y.month === m) || {}).profit} ≠ ${x.profit}`);
  ok(!bad.length, `${path.basename(dir)}: night audit profit and sales to the penny for ${Object.keys(E.months).length} months ${bad.join('; ')}`);
  ok(R.ledgerAllOk && !R.pageErrors.length && !R.toolErrors.length, `${path.basename(dir)}: ledger proven, no errors ${R.toolErrors.concat(R.pageErrors).join(' | ')}`);
  ok((R.sheets || []).length === R.rows.length && R.sheets.every(s => { const r = R.rows.find(y => y.k === s.acct + '|' + s.month); return r && r.profit === s.profit && s.fp; }) && Array.isArray(R.runText), `${path.basename(dir)}: the server’s own sheet of every month for the hisab book (${(R.sheets || []).length}) ${(R.runText || [])[0] || ''}`);
  fs.rmSync(out, { force: true });
}
// a file picked one by one (not in a watched folder) is read from the tool's list, and a hand choice of account is kept
{ const dir = path.join(root, 'test/golden/data'), name = 'AliExpress orders export.xlsx', out = path.join(os.tmpdir(), 'night-x-' + process.pid + '.json'), st = path.join(os.tmpdir(), 'night-s-' + process.pid + '.json');
  fs.writeFileSync(st, JSON.stringify({ prefs: { data: { nightFiles: [{ id: 'F_' + Buffer.from(name).toString('hex'), name, path: '', hint: {}, pick: [] }] }, at: 't' } }));
  execFileSync('node', [path.join(root, 'server/night/night.js'), '--fake-drive', dir, '--state', st, '--out', out], { stdio: 'pipe', timeout: 300000, env: Object.assign({}, process.env, { AD_NIGHT_CONFIG: '', AD_FAKE_HIDE: name }) });
  const R = JSON.parse(fs.readFileSync(out, 'utf8')); const oct = R.rows.find(r => r.month === '2026-10');
  ok(R.picked && R.picked.extra === 1 && oct && oct.profit === 7625, 'a Drive file picked one by one is read from the tool\'s list (profit still to the penny) ' + JSON.stringify(R.picked) + ' ' + (oct && oct.profit));
  fs.rmSync(out, { force: true }); fs.rmSync(st, { force: true }); }
// files read once are remembered: the second night reads nothing again and says the same; a short night goes on where it stopped; a changed or removed file is noticed
for (const [src0, expF] of sets) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nd-')); fs.readdirSync(src0).forEach(n => fs.copyFileSync(path.join(src0, n), path.join(dir, n))); const keep = path.join(dir, '..', 'keep-' + process.pid + '.gz'), out = path.join(os.tmpdir(), 'nk-' + process.pid + '.json');
  const go = (env = {}) => { const t = Date.now(); const log = String(execFileSync('node', [path.join(root, 'server/night/night.js'), '--fake-drive', dir, '--state', st, '--out', out], { stdio: 'pipe', timeout: 300000, env: Object.assign({}, process.env, { AD_NIGHT_CONFIG: '', AD_NIGHT_KEEP: keep }, env) })); return Object.assign(JSON.parse(fs.readFileSync(out, 'utf8')), { log, ms: Date.now() - t }); }; const num = R => JSON.stringify(R.rows.map(r => [r.month, r.sales, r.profit, r.bad, r.warn, r.ledgerOk]).sort());
  const st = path.join(os.tmpdir(), 'nacc-' + process.pid + '.json'); fs.writeFileSync(st, '{}'); fs.rmSync(keep, { force: true });
  const E = JSON.parse(fs.readFileSync(expF, 'utf8')); const c1 = go({ AD_NIGHT_READ_MS: '1' }); ok(c1.cut === true && c1.n - 1 < c1.total, `${path.basename(src0)}: no time left: stops cleanly (${c1.n - 1} of ${c1.total} read)`); const c2 = go(); ok(!c2.cut && Object.entries(E.months).every(([m, x]) => (c2.rows.find(y => y.month === m) || {}).profit === x.profit), 'the next run goes on and ends with the right numbers');
  fs.writeFileSync(st, JSON.stringify({ acc: { data: c2.accList, at: 't' } })); const cx = go(); ok(num(cx) === num(c2), 'the tool knows the accounts now: same numbers'); fs.writeFileSync(st, JSON.stringify({ acc: { data: c2.accList.map(a => Object.assign({}, a, { aliases: ['NEW NAME'] })), at: 't' } })); const cy = go(); ok(cy.known === 0 && num(cy) === num(c2), 'an account got another name: everything is read again, same numbers');
  const c3 = go(); ok(num(c3) === num(c2) && c3.files === c2.files && !c3.toolErrors.length, `remembered files give the same numbers to the penny (${c3.known} known)`); ok(c3.known === c3.files, 'and nothing was downloaded again');
  const gone = fs.readdirSync(dir).find(n => /order.*report.*csv/i.test(n)); if (gone) { fs.unlinkSync(path.join(dir, gone)); const c4 = go(); ok(c4.files === c3.files - 1, 'a file that left the Drive leaves the night audit too'); }
  fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(keep, { force: true }); fs.rmSync(out, { force: true }); }
// read only: a night run can never write to Google Drive
const src = fs.readFileSync(path.join(root, 'server/night/night.js'), 'utf8');
ok(/m === 'GET' && \/\^https:\\\/\\\/www\\.googleapis\\.com\\\/drive\\\/v3\\\/files\//.test(src) && /night audit is read only/.test(src), 'night audit only reads Google Drive (all other requests are blocked)');
console.log(F ? F + ' FAILED' : 'ALL NIGHT TESTS PASS'); process.exitCode = F ? 1 : 0;
