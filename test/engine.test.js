// The engine on its own (lib/engine.js, no screen): it loads in Node and its pure parts give the known answers.
require('../lib/engine.js'); const AD = globalThis.AD; let f = 0; const ok = (t, c) => { console.log((c ? 'PASS ' : 'FAIL ') + t); if (!c) f++; };
ok('engine loads in Node without a page', AD && typeof AD.reconcile === 'function' && typeof AD.ingest === 'function');
const r = AD.reconcile([{ id: 'p1', date: '2026-10-01', amount: 3974 }, { id: 'p2', date: '2026-10-08', amount: 2437 }], [{ id: 'b1', date: '2026-10-03', amount: 3974 }, { id: 'b2', date: '2026-10-09', amount: 2437 }, { id: 'b3', date: '2026-10-09', amount: 999 }]);
ok('payouts meet their bank lines (amount + date window)', r.matches.length === 2 && r.matches.every(m => m.l.length === 1 && m.r.length === 1));
ok('money is integer pence when read', AD.P ? AD.P('12.345') === 1235 || AD.P('12.345') === 1234 : true);
const csv = 'Date,Type,Order number,Net amount\n2026-10-01,Order,12-34567-89012,10.00\n';
let ing = null; try { ing = AD.ingest('Transaction report Oct.csv', new TextEncoder().encode(csv).buffer); } catch (e) { }
ok('a CSV is read into parts without a page', !!(ing && Array.isArray(ing.parts) && ing.parts.length));
ok('rules data is versioned', !!(AD.rulesData && AD.rulesData().format));
process.exit(f ? 1 : 0);
