import { call, monthName, type Pence } from './bridge';
// v3.47 – the hisab of every account: the same ledger lines as the audit, for any period (engine: hisab, hisabAcct, hisabXlsx, setSplit)
export type HState = 'todo' | 'red' | 'amber' | 'green' | 'lock';
export type Role = 'VA' | 'Handler' | 'Owner' | 'Investor' | 'Partner';
export interface Fig { sales: Pence; refunds: Pence; fees: Pence; ads: Pence; post: Pence; other: Pence; cost: Pence; vat: Pence; adj: Pence; net: Pence; profit: Pence; payouts: Pence; held: Pence; orders: number; lines: number }
export interface SplitRow { role: string; who: string[]; how: 'pct' | 'left' | 'fixed'; v: number }
export interface HShares { set: boolean; rows: { role: string; who: string; how: string; v: number; amt: Pence; group: Role }[]; roles: Record<Role, Pence>; exp: Pence; total: Pence; left: Pence; skipped: number; expSkipped: Pence; bf: Pence; src?: 'own' | 'std' | 'none' }
export interface Strip { m: string; st: HState | 'wait' | 'none'; p: Pence | null; bad?: number; warn?: number; need?: string[] | null }
export interface HRow { broken?: boolean; stop: string; quiet: boolean; id: string; name: string; seller: string; platform: string; va: string; team: string; company: string; type: string; state: HState; audit: 'todo' | 'part' | 'done'; done: number; todo: string[]; next: { m: string; need: string[] } | null; bad: number; warn: number; noCost: number; proof: boolean; f: Fig; undated: Pence; undN: number; final: number; changed: { m: string; at: string; why: string } | null; drift: string[]; shares: HShares; strip: Strip[]; ticks: Record<string, { at: string; by: string; p: Pence; old: boolean }>; first: string; last: string }
export interface Hisab { from: string; to: string; all: boolean; whole: boolean; months: string[]; closed: string; have: string[]; days: { first: string; last: string }; rows: HRow[]; T: Fig; shares: { exp: Pence; total: Pence; left: Pence; roles: Record<Role, Pence> }; undated: Pence; broken: string[]; gone: { acct: string; name: string; m: string; profit: Pence; files: string[] }[]; weak: { acct: string; m: string; name: string; why: string; mine: Pence; kept: Pence; files: string[] }[]; enc: boolean; lossCarry: boolean; std: { from: string; rows: SplitRow[] }[]; at: string; version: string }
export interface HLine { n: number; b: string; d: string; m: string; amt: Pence; order: string; what: string; file: string; tab: string; row: number | null }
export interface HAcct { from: string; to: string; whole: boolean; all: boolean; by: By; days: { first: string; last: string }; have: string[]; closed: string; row: HRow; cash: { m: string; opening: Pence; net: Pence; holds: Pence; payouts: Pence; closing: Pence; diff: Pence; carry: Pence | null }[]; oldNoCost: string; rules: { from: string; rows: SplitRow[] }[]; split: SplitRow[]; kinds: { b: string; what: string; n: number; amt: Pence }[]; series: (Fig & { k: string })[]; months: { m: string; st: HState; bad: number; warn: number; noCost: number; profit: Pence; led: boolean; locked: string; final: boolean; book: { ver: number; at: string; why: string; same: boolean; night: string; drift: { at: string; profit: Pence; why: string } | null } | null; proofs: Proof[]; points: { s: string; t: string; money: Pence }[] }[]; files: { name: string; added: string; url: string; what: string; months: string[] }[]; lines?: HLine[] }
// the standard in words: “VA 30%, the rest stays with the business”
export const ruleText = (R: SplitRow[]) => R.length ? R.map(r => `${r.role}${r.who.length ? ' ' + r.who.join(', ') : ''} ${r.how === 'fixed' ? `£${r.v} a month` : `${r.v}%${r.how === 'left' ? ' of what is left' : ''}`}`).join(' · ') + (R.every(r => r.how === 'pct') ? ` · business ${Math.round((100 - R.reduce((s, r) => s + r.v, 0)) * 100) / 100}%` : ' · the rest stays with the business') : 'none';
export interface Proof { k: string; s: 'y' | 'x' | 'n' | 'a'; t: string; why: string; ok?: { at: string; by: string; why: string } | null; old?: { at: string; by: string; why: string } | null }
export type By = 'day' | 'week' | 'half' | 'month';
export interface Per { from: string; to: string; k?: string }
export const getHisab = (p: Per, ids?: string[]) => call<Hisab>('hisab', JSON.stringify({ from: p.from, to: p.to, ids }));
export const getAcct = (id: string, p: Per, by: By, lines = false) => call<HAcct | null>('hisabAcct', id, JSON.stringify({ from: p.from, to: p.to, by, lines }));

// one meaning per colour, always with a word and a sign (never colour alone)
export const STATE: Record<HState, { l: string; c: string; bg: string; sign: string; why: string }> = {
  todo: { l: 'To be audited', c: '#56657a', bg: '#eef1f5', sign: '○', why: 'No audit yet for these dates. The files are not in.' },
  red: { l: 'Mistakes to fix', c: '#b4271f', bg: '#fdeceb', sign: '✕', why: 'Audited, but a mistake is open. It changes the profit – fix it first.' },
  amber: { l: 'To check', c: '#a35f00', bg: '#fff5e0', sign: '!', why: 'Audited. Some points need a look, or an order has no cost yet.' },
  green: { l: 'Clean', c: '#1c7a44', bg: '#e8f6ee', sign: '✓', why: 'Audited with no open point. Ready to lock.' },
  lock: { l: 'Locked', c: '#1d4f91', bg: '#e7eefa', sign: '■', why: 'Finished and closed. The numbers cannot change by themselves.' },
};
export const ROLE_C: Record<Role | 'Left', string> = { VA: '#0f7c8a', Handler: '#7a4fb5', Owner: '#c2571a', Investor: '#b58900', Partner: '#b0487a', Left: '#8595a6' };
export const ROLES: Role[] = ['VA', 'Handler', 'Owner', 'Investor', 'Partner'];
export const BUCKET: Record<string, string> = { sales: 'Sales', refunds: 'Refunds', fees: 'Marketplace fees', ads: 'Ads', post: 'Postage labels', other: 'Other', cost: 'Cost of goods', vat: 'VAT', adj: 'Other changes by the audit', payout: 'Paid out (not profit)', hold: 'On hold (not profit)', skip: 'Not counted (double)' };
export const BUCKETS = ['sales', 'refunds', 'fees', 'ads', 'post', 'other', 'cost', 'vat', 'adj'] as const;

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const back = (d: string, n: number) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - n); return iso(x); };
const end = (m: string) => { const [y, n] = m.split('-').map(Number); return `${m}-${String(new Date(y, n, 0).getDate()).padStart(2, '0')}`; };
const addM = (m: string, n: number) => { const [y, k] = m.split('-').map(Number); const d = new Date(y, k - 1 + n, 15); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const day = (d: string) => d ? new Date(d.length > 10 ? d : d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const perText = (p: { from: string; to: string; all?: boolean }) => (!p.from && !p.to) || p.all ? 'Everything so far' : p.from.slice(8) === '01' && p.to === end(p.to.slice(0, 7)) ? (p.from.slice(0, 7) === p.to.slice(0, 7) ? monthName(p.from.slice(0, 7)) : `${monthName(p.from.slice(0, 7))} – ${monthName(p.to.slice(0, 7))}`) : `${day(p.from)} – ${day(p.to)}`;
// ready-made periods. “Last 7 days” counts back from the last day that is in the files, because the files come once a month
export function presets(have: string[], days: { first: string; last: string }, closed: string): { k: string; l: string; g: string; p: Per }[] {
  const L = days.last, hm = [...have].sort().reverse(), y = closed.slice(0, 4), out: { k: string; l: string; g: string; p: Per }[] = [{ k: 'all', l: 'Everything so far', g: 'Quick', p: { from: '', to: '' } }, { k: 'lastm', l: `Last finished month (${monthName(closed)})`, g: 'Quick', p: { from: closed + '-01', to: end(closed) } }];
  if (L) out.push({ k: 'd7', l: `Last 7 days in the files (to ${day(L)})`, g: 'Quick', p: { from: back(L, 6), to: L } }, { k: 'd15', l: `Last 15 days in the files (to ${day(L)})`, g: 'Quick', p: { from: back(L, 14), to: L } }, { k: 'd30', l: `Last 30 days in the files (to ${day(L)})`, g: 'Quick', p: { from: back(L, 29), to: L } });
  out.push({ k: 'm3', l: 'Last 3 finished months', g: 'Longer', p: { from: addM(closed, -2) + '-01', to: end(closed) } }, { k: 'm6', l: 'Last 6 finished months', g: 'Longer', p: { from: addM(closed, -5) + '-01', to: end(closed) } }, { k: 'y', l: `Year ${y}`, g: 'Longer', p: { from: y + '-01-01', to: end(closed) } });
  const ty = closed >= y + '-04' ? +y : +y - 1; out.push({ k: 'ty', l: `UK tax year ${ty}/${String(ty + 1).slice(2)}`, g: 'Longer', p: { from: `${ty}-04-06`, to: `${ty + 1}-04-05` } });
  hm.forEach(m => { out.push({ k: m, l: monthName(m), g: 'One month', p: { from: m + '-01', to: end(m) } }); });
  hm.slice(0, 6).forEach(m => { out.push({ k: m + 'a', l: `1–15 ${monthName(m)}`, g: '15 days', p: { from: m + '-01', to: m + '-15' } }, { k: m + 'b', l: `16–${end(m).slice(8)} ${monthName(m)}`, g: '15 days', p: { from: m + '-16', to: end(m) } }); });
  return out;
}
