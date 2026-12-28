// Engine bridge: the new screens use the classic tool's own, tested engine (readers, audit, ledger, checks).
// It runs in a hidden frame of ../index.html on the same address, so it shares the same saved data and Google sign-in.
// Numbers are therefore exactly the classic tool's numbers (to the penny). The engine moves to its own package step by step,
// and every moved part is compared with this one on all account-months before it is used.

export type Pence = number;
export interface Account { id: string; name: string; platform: string; va: string }
export interface Cell { acct: string; month: string; status: 'lock' | 'red' | 'amber' | 'green'; profit: Pence; bad: number; warn: number; missing: string[]; locked: boolean; noCost?: number; sold?: number; ebayProfit?: number | null }
export interface Todo { key?: string; since?: string; age?: number; caseId?: string; n: number; type: 'cannot' | 'bad' | 'warn'; acct: string; acctName: string; month: string; text: string; how: string; money: Pence; va: string }
export interface Missing { acct: string; acctName: string; month: string; need: string[]; va: string; due?: string; lateDays?: number }
export interface Cleared { acct: string; acctName: string; month: string; text: string; money: Pence; rule: string }
export interface Mat { on: boolean; line: Pence; monthPct: number }
export interface Cal { files: number; review: number; lock: number }
export interface Check { t: string; ok: boolean }
export interface Case { id: string; key?: string; acct: string; month: string; title: string; money?: Pence; decision?: string; status?: 'open' | 'closed'; owner?: string; created: string; by: string; updated?: string; notes: { at: string; by: string; t: string }[] }
export interface BankRow { acct: string; acctName: string; va: string; month: string; kind: string; hasStatement: boolean; payouts: { id: string; date: string; amount: Pence; found: { date: string; amount: Pence; src: string; desc: string } | null }[]; card: { tried: number; hit: number; ambiguous: number; fxDiff: Pence; refunds: Pence; nRefunds: number } | null }
export interface AccountFull { id: string; name: string; seller: string; platform: string; va: string; team: string; company: string; type: string; vat: string; months: number; last: string; profit: Pence }
export interface AccountsData { lists: { Team: string[]; Company: string[]; type: string[]; vat: string[]; va: string[]; platform?: string[] }; accounts: AccountFull[] }
export interface ImportResult { name: string; added: string[]; dup: boolean; msgs: { t: string; m: string }[] }
export interface FilePart { i: number; raw?: boolean; kind: string; label: string; sheet: string; acct: string; month: string; count: number; placedBy: string; state: 'used' | 'aside' | 'ignored' | 'not_needed' | 'replaced' | 'waiting' | 'check'; notes: string[] }
export interface FileRec { id: string; name: string; path: string; added: string; size: number; status: string; parts: FilePart[] }
export interface FilesData { kinds: { k: string; l: string }[]; accounts: { id: string; name: string }[]; files: FileRec[] }
export interface MapInfo { name: string; sheet: string; total: number; rows: string[][]; hrow: number; kinds: { k: string; l: string; fields: { k: string; l: string; req: boolean }[]; guess: Record<string, number> }[] }
export interface GRow { key: string; acct: string; name: string; company: string; sales: Pence; fees: Pence; cost: Pence; profit: Pence; shares: Pence; left: Pence; bad: number; warn: number; lock: boolean | number }
export interface Group { months: string[]; month: string; companies: { name: string; rows: GRow[]; t: GRow }[]; T: GRow | null; n: number }
export interface XCheck { n: number; s: string; t: string; id: string; why: string; money: Pence; list: string[] }
export interface Fix { acct: string; acctName: string; va: string; month: string; order: string; date: string; title: string; sale: Pence; kind: 'ae' | 'same'; ae: string; cost: Pence; sure: number; why: string }
export interface Fixes { list: Fix[]; mine: { order: string; cost: Pence; ae: string; why: string; by: string; at: string }[] }
export interface Status { version: string; viewAs: string; google: { on: boolean; email: string; web: boolean }; drive: { folders: number; busy: boolean; msg: string; files: number }; server: { up: boolean | null; last: { at: string; version: number } | null; err: string }; helper: { on: boolean }; locks: number; cutoffDay: number; errors: { at: string; m: string }[] }
export interface Bridge { steps: { t: string; v: Pence; k: 'total' | 'step' }[]; check: boolean; nPayouts: number }
export interface PLine { who: string; role: string; acct: string; acctName: string; month: string; amt: Pence; how: string; v: number; profit: Pence; locked: boolean }
export interface Partners { lines: PLine[]; agree: Record<string, { at: string; by: string; how: string; note: string }> }
export interface Checklist { steps: { k: string; t: string; ok: boolean; how: string }[]; pct: number }
export interface Board { older?: Todo[]; accounts: Account[]; months: string[]; cells: Cell[]; todo: Todo[]; missing: Missing[]; ready: { acct: string; month: string; due?: string; lateDays?: number }[]; cleared?: Cleared[]; cases?: Case[]; mat?: Mat; cal?: Cal; today?: string; blocked: { acct: string; month: string }[]; locked: { acct: string; month: string }[]; totals: { profit: Pence; bad: number; warn: number; missing: number; cells: number; locked: number; open: number }; version: string; at: string }
export interface LedgerLine { n: number; t: string; amt: Pence; file: string; tab: string; row: number | null; order: string; date: string; what: string }
export interface EbayView { sales: Pence; costs: Pence; cogs: Pence; profit: Pence; diff: Pence; refunds: Pence; claims: Pence; holds: Pence; cashGross: Pence }
export interface Ledger { key: string; lines: LedgerLine[]; ok: boolean; ebay?: EbayView | null; checks: { name: string; ok: boolean; want?: Pence; got?: Pence }[] }
export interface Guide { pages: Record<string, { what: string; steps: string[] } | null>; sections: Record<string, string[]>; buttons: Record<string, string[]>; fields: Record<string, string>; viewNames: Record<string, string> }

interface Api { ready: () => boolean; stamp?: () => number; version: () => string; board: (all: boolean) => string; ledger: (a: string, m: string) => string; guide: () => string; preLock: (a: string, m: string) => string; lock: (a: string, m: string, note: string) => Promise<string>; setPrefs: (o: string) => string; checklist?: (a: string, m: string) => string; bank?: (all: boolean) => string; accounts?: () => string; importFile?: (n: string, b: ArrayBuffer, path: string) => Promise<string>; importLinks?: (t: string) => Promise<string>; files?: () => string; setPart?: (f: string, i: number, o: string) => Promise<string>; removeFile?: (f: string) => Promise<string>; mapInfo?: (f: string, i: number) => string; group?: (m: string) => string; status?: () => string; bridge?: (a: string, m: string) => string; partners?: () => string; setAgree?: (w: string, m: string, how: string, note: string) => string; fixes?: () => string; fixUse?: (o: string, c: number, ae: string, w: string) => string; fixNo?: (o: string, ae: string) => string; fixUndo?: (o: string) => string; checks?: () => string; guessMap?: (f: string, i: number, k: string, h: number) => string; applyMapping?: (f: string, i: number, k: string, h: number, c: string) => Promise<string>; setAccount?: (id: string, o: string) => string; addAccount?: (o: string) => string; addListItem?: (l: string, v: string) => string; saveCase?: (o: string) => string }
declare const __BUILD__: string;
type W = Window & { AD_API?: Api };
let frame: HTMLIFrameElement | null = null;
let waitP: Promise<Api> | null = null;

// the engine of this moment: when the frame reloads itself (another tab let go of the saving right), the new one is used – never the old, dead one
const live = (): Api | null => { try { const w = frame?.contentWindow as W | null; return w && w.AD_API && w.AD_API.ready() ? w.AD_API : null; } catch { return null; } };
export function engine(): Promise<Api> {
  const a = live(); if (a) return Promise.resolve(a); if (waitP) return waitP;
  waitP = new Promise<Api>((resolve, reject) => {
    if (!frame) {
      frame = document.createElement('iframe');
      frame.title = 'Audit engine';
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;width:1200px;height:800px;left:-99999px;top:0;border:0;visibility:hidden';
      frame.src = '../index.html?engine=1&b=' + __BUILD__ + '#v=home'; // b= makes the browser fetch the engine that belongs to this build
      document.body.appendChild(frame);
    }
    let tries = 0;
    const check = () => { const x = live(); if (x) return resolve(x); if (++tries > 900) return reject(new Error('The audit engine did not start in 90 seconds. Press Try again.')); setTimeout(check, 100); };
    setTimeout(check, 50);
  }).finally(() => { waitP = null; });
  return waitP;
}

const parse = <T,>(s: string): T => JSON.parse(s) as T;
export const getStamp = async () => { const a = await engine(); return a.stamp ? a.stamp() : 0; };
export const getBoard = async (all = false) => parse<Board>((await engine()).board(all));
export const getLedger = async (acct: string, month: string) => parse<Ledger | null>((await engine()).ledger(acct, month));
export const getGuide = async () => parse<Guide>((await engine()).guide());
export const preLock = async (a: string, m: string) => parse<Check[]>((await engine()).preLock(a, m));
export const lockMonth = async (a: string, m: string, note: string) => parse<{ ok: boolean; why?: string[] }>(await (await engine()).lock(a, m, note));
export const getChecklist = async (a: string, m: string) => { const e = await engine(); return e.checklist ? parse<Checklist>(e.checklist(a, m)) : null; };
export const saveCase = async (c: Partial<Case> & { note?: string }) => { const e = await engine(); if (!e.saveCase) throw new Error('Update the classic tool first'); return parse<Case>(e.saveCase(JSON.stringify(c))); };
export const getBank = async (all = false) => { const e = await engine(); return e.bank ? parse<BankRow[]>(e.bank(all)) : []; };
export const getAccounts = async () => { const e = await engine(); return e.accounts ? parse<AccountsData>(e.accounts()) : null; };
export const addAccount = async (o: Partial<AccountFull> & { code?: string }) => { const e = await engine(); if (!e.addAccount) throw new Error('Update the classic tool first'); return parse<{ ok: boolean; why?: string[]; id?: string; placed?: number }>(e.addAccount(JSON.stringify(o))); };
export const addListItem = async (l: string, v: string) => { const e = await engine(); if (!e.addListItem) throw new Error('Update the classic tool first'); return parse<{ ok: boolean; why?: string[] }>(e.addListItem(l, v)); };
export const setAccount = async (id: string, o: Partial<AccountFull>) => { const e = await engine(); if (!e.setAccount) throw new Error('Update the classic tool first'); return parse<{ ok: boolean; why?: string[] }>(e.setAccount(id, JSON.stringify(o))); };
const need = <T,>(f: T | undefined): T => { if (!f) throw new Error('Update the classic tool first (open it once).'); return f; };
export const importFile = async (f: File, path = '') => { const e = await engine(); return parse<ImportResult>(await need(e.importFile)(f.name, await f.arrayBuffer(), path)); };
export const importLinks = async (t: string) => { const e = await engine(); return parse<{ needSignIn?: boolean; out: { what: string; err?: string; msg?: string }[] }>(await need(e.importLinks)(t)); };
export const getFiles = async () => { const e = await engine(); return e.files ? parse<FilesData>(e.files()) : null; };
export const setPart = async (fid: string, i: number, o: { acct?: string; month?: string; use?: boolean; ok?: boolean }) => { const e = await engine(); return parse<{ ok: boolean; why?: string[] }>(await need(e.setPart)(fid, i, JSON.stringify(o))); };
export const removeFile = async (fid: string) => { const e = await engine(); return parse<{ ok: boolean }>(await need(e.removeFile)(fid)); };
export const getMapInfo = async (fid: string, i: number) => { const e = await engine(); return parse<MapInfo | null>(need(e.mapInfo)(fid, i)); };
export const guessMap = async (fid: string, i: number, k: string, h: number) => { const e = await engine(); return parse<Record<string, number>>(need(e.guessMap)(fid, i, k, h)); };
export const applyMapping = async (fid: string, i: number, k: string, h: number, cols: Record<string, number>) => { const e = await engine(); return parse<{ ok: boolean; why?: string[]; count?: number; label?: string }>(await need(e.applyMapping)(fid, i, k, h, JSON.stringify(cols))); };
export const getGroup = async (m = '') => { const e = await engine(); return parse<Group>(need(e.group)(m)); };
export const getChecks = async () => { const e = await engine(); return e.checks ? parse<XCheck[]>(e.checks()) : []; };
export const getFixes = async () => { const e = await engine(); return e.fixes ? parse<Fixes>(e.fixes()) : { list: [], mine: [] }; };
export const fixUse = async (x: Fix) => { const e = await engine(); return parse<{ ok: boolean }>(need(e.fixUse)(x.order, x.cost, x.ae, x.why)); };
export const fixNo = async (x: Fix) => { const e = await engine(); return parse<{ ok: boolean }>(need(e.fixNo)(x.order, x.ae)); };
export const fixUndo = async (order: string) => { const e = await engine(); return parse<{ ok: boolean }>(need(e.fixUndo)(order)); };
export const getStatus = async () => { const e = await engine(); return e.status ? parse<Status>(e.status()) : null; };
export const getBridge = async (a: string, m: string) => { const e = await engine(); return e.bridge ? parse<Bridge | null>(e.bridge(a, m)) : null; };
export const getPartners = async () => { const e = await engine(); return e.partners ? parse<Partners>(e.partners()) : { lines: [], agree: {} }; };
export const setAgree = async (w: string, m: string, how: string, note = '') => { const e = await engine(); return parse<{ ok: boolean; why?: string[] }>(need(e.setAgree)(w, m, how, note)); };
export const setRules = async (o: { mat?: Mat; cal?: Cal }) => parse<{ ok: boolean; why?: string[] }>((await engine()).setPrefs(JSON.stringify(o)));

// opens a screen of the classic tool (for jobs not yet moved to the new screens)
export const classicUrl = (hash: string) => '../index.html?classic=1#' + hash; /* on your own address the bare page opens the new screens, so the classic page needs ?classic=1 */

export const money = (p: Pence) => (p < 0 ? '-' : '') + '£' + (Math.abs(p || 0) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const monthName = (m: string) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 15).toLocaleString('en-GB', { month: 'short', year: 'numeric' }); };

// v3.40 — the five old screens (held money, account health, stock, history, lists) through one generic call
export async function call<T>(name: string, ...args: unknown[]): Promise<T> { const e0 = await engine(); await new Promise(r => setTimeout(r, 0)); /* the page may breathe between two long answers */ const e = e0 as unknown as Record<string, ((...a: unknown[]) => string | Promise<string>) | undefined>; const f = e[name]; if (!f) throw new Error('Update the classic tool first (open it once).'); return JSON.parse(await f(...args)) as T; }
export interface HeldRow { acct: string; acctName: string; va: string; month: string; held: Pence; orders: number; list: { order: string; amt: Pence }[] }
export interface HealthRow { acct: string; acctName: string; va: string; platform: string; month: string; heldPct: number; refundRate: number; adsPct: number; inad: Pence; below: Pence }
export interface StockData { rows: { sku: string; inQty: number; soldQty: number; left: number; value: Pence; cogs: Pence; negative: boolean }[]; ins: { i: number; sku: string; qty: number; cost: Pence; date: string; supplier: string; inv: string }[]; suppliers: string[]; skus: string[] }
export interface HistRow { k: string; acct: string; acctName: string; va: string; month: string; gross: Pence; net: Pence; cogs: Pence; profit: Pence; share: Pence; left: Pence; lockedAt: string; files: number; folder: string }
export interface ListsData { lists: Record<string, string[]>; used: Record<string, Record<string, number>>; fields: { i: number; name: string; type: string; on: string; options: string[] }[] }
export interface Res { ok: boolean; why?: string[] }

// v3.45 — Google Drive, the connection and "Start audit"
export interface Conn { version: string; web: boolean; viewAs: string; google: { on: boolean; email: string; until: number; keep: boolean; canKeep: boolean; mine: string }; ro: boolean; roWhy: string; drive: { busy: boolean; msg: string; n: number; total: number; err: string; last: string; lastNew: string; folders: number; bad: number; files: number; ok: boolean | null }; server: { at: string; version: number; up: boolean | null } }
export interface Ans { items?: DItem[]; done?: string[]; skip?: string[]; n?: number; root?: unknown; ok: boolean; why?: string | string[]; code?: string; keep?: boolean; email?: string; id?: string }
export const whyOf = (r: { why?: string | string[] }) => Array.isArray(r.why) ? r.why.join(' ') : r.why || '';
export interface DItem { id: string; title: string; folder: boolean }
export interface DRow extends DItem { mime: string; modified: string; size: number; owner: string; ownerMail: string; url: string; shortcut: boolean; drive: string; parent: string; aud?: '' | 'yes' | 'in' | 'never'; state: '' | 'new' | 'read' | 'changed' | 'private' | 'skip'; use: string }
export interface DList { ok: boolean; why?: string; code?: string; rows?: DRow[]; own?: string; out?: number; next?: string; part?: boolean }
export interface Crumb { id: string; title: string }
export interface Place { id: string; title: string; kind: 'folder' | 'drive' | 'file'; path: Crumb[]; pin: boolean; last: string; n: number; root: { on: boolean; lastRead: string; count: number; bad: boolean; lastNew: string; newTotal: number } | null }
export interface RunLine { name: string; st: 'wait' | 'run' | 'done' | 'bad' | 'skip'; msg: string }
export interface Live { id: string; st: string; err?: string; msg?: string; n?: number; total?: number; log?: RunLine[]; items?: DItem[]; acct?: string; month?: string }
export interface RunRow { acct: string; name: string; platform: string; month: string; status: string; profit: Pence | null; ebay: Pence | null; sales: Pence | null; orders: number; noCost: number; bad: number; warn: number; missing: string[]; mine: boolean }
export interface Run { id: string; at: string; acct: string; month: string; items: DItem[]; st: string; err: string; ms: number; files: number; log: RunLine[]; rows: RunRow[]; ask: { fid: string; i: number; file: string; sheet: string; label: string; month: string }[]; nAsk: number }
export interface PastRun { id: string; at: string; acct: string; acctName: string; month: string; items: DItem[]; nItems?: number; files: number; keys: string[]; nKeys?: number; st: string; ms: number }
export interface Need { k: string; t: string; need: boolean; done: boolean; skipped: boolean; why: string; how: string[]; files: string[] }
export interface Plan { need: Need[]; src: DItem[]; sug: { id: string; title: string; path: string; n: number; last: string }[]; months: string[] }
export interface Auto { helper: null | { down?: boolean; connected?: boolean; server?: boolean; lastRun?: { at: string; ok: boolean; why?: string; folders?: number; fresh?: number } | null; lastMail?: { at: string; ok: boolean; subject?: string } | null; bk?: { at: string; error: string; inServer: number } | null }; night: null | { at?: string; ok?: boolean; why?: string; files?: number; rows?: number; mistakes?: number; none?: boolean; down?: boolean }; backups: null | { n?: number; newest?: string; down?: boolean } }
