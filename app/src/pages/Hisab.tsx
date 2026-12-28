import { useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Card, Checkbox, Empty, Grid, Popover, Select, Skeleton, Space, Switch, Tooltip } from 'antd';
import { DownloadOutlined, EyeOutlined, TeamOutlined, RightOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { call, money, monthName, whyOf, type Res } from '../engine/bridge';
import { ROLE_C, ROLES, STATE, getHisab, perText, ruleText, type HRow, type HState, type Hisab, type Strip } from '../engine/hisab';
import { BrandIcon } from '../ui/Brand';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';
import { Period, usePeriod } from '../ui/Period';
import { SplitEditor } from '../ui/SplitEditor';
import { ExportBox } from '../ui/Export';
import { Page } from './common';
import '../ui/hisab.css';

const AUD: Record<string, string> = { done: 'All months audited', part: 'Some months still to do', todo: 'Not audited yet' };
const RES: Record<string, string> = { profit: 'Profit', loss: 'Loss', zero: 'No figures' };
const resOf = (r: HRow) => !r.done ? 'zero' : r.f.profit < 0 ? 'loss' : 'profit';
const SHOW = [['sales', 'Sales and orders'], ['costs', 'Fees and cost of goods'], ['shares', 'Who gets what'], ['months', 'The small month boxes'], ['missing', 'Which file is missing'], ['who', 'VA and team']] as const;
type ShowK = typeof SHOW[number][0];
const SORTS = [{ value: 'state', label: 'What needs work first' }, { value: 'high', label: 'Highest profit first' }, { value: 'low', label: 'Biggest loss first' }, { value: 'sales', label: 'Highest sales first' }, { value: 'name', label: 'Name A–Z' }];
const RANK: Record<HState, number> = { red: 0, amber: 1, green: 2, lock: 3, todo: 4 };
const keep = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* fine */ } };

export const StateBadge = ({ s, big }: { s: HState; big?: boolean }) => <span className={`hb-badge${big ? ' big' : ''}`} style={{ background: STATE[s].c }}><i aria-hidden>{STATE[s].sign}</i>{STATE[s].l}</span>;
export function Months({ L }: { L: Strip[] }) {
  return <div className="hb-months">{L.filter(x => x.st !== 'none').slice(-13).map(x => { const s = x.st === 'wait' ? 'todo' : x.st as HState; return <Tooltip key={x.m} title={`${monthName(x.m)}: ${x.p == null ? (x.st === 'wait' ? 'some files are in, still missing: ' : 'to be audited, needs: ') + (x.need || []).join(', ') : `${STATE[s].l}, ${x.p < 0 ? 'loss' : 'profit'} ${money(x.p)}`}`}>
    <span className={x.p == null ? 'todo' : ''} style={{ color: STATE[s].c, background: STATE[s].bg, borderColor: STATE[s].c }}>{monthName(x.m).slice(0, 3)}{x.m.slice(0, 4) !== String(new Date().getFullYear()) ? ` ${x.m.slice(2, 4)}` : ''}<i aria-hidden>{STATE[s].sign}</i></span></Tooltip>; })}</div>;
}
export function ShareBar({ r }: { r: Pick<HRow, 'shares' | 'f'> }) {
  const L = [...ROLES.map(k => ({ k: k as string, v: r.shares.roles[k], c: ROLE_C[k] })), { k: 'Business', v: r.shares.left, c: ROLE_C.Left }].filter(x => x.v), pos = L.filter(x => x.v > 0), t = pos.reduce((s, x) => s + x.v, 0) || 1;
  return <div><div className="hb-bar" role="img" aria-label={L.map(x => `${x.k} ${money(x.v)}`).join(', ')}>{pos.map(x => <i key={x.k} style={{ background: x.c, width: `${100 * x.v / t}%` }} />)}</div>
    <div className="hb-shares">{L.map(x => <span key={x.k}><i style={{ background: x.c }} />{x.k}<b>{money(x.v)}</b></span>)}</div></div>;
}

function Tile({ r, show, on, onTick, onOpen, onSplit, onStop }: { r: HRow; show: Record<ShowK, boolean>; on: boolean; onTick: (b: boolean) => void; onOpen: () => void; onSplit: () => void; onStop: () => void }) {
  const S = STATE[r.state], loss = r.f.profit < 0, nT = Object.keys(r.ticks).length;
  return <article className={`hb-tile${on ? ' on' : ''}`} style={{ borderColor: S.c, background: `linear-gradient(${S.bg}, var(--hb-card) 150px)` }} data-acct={r.id} data-state={r.state}>
    <header style={{ background: S.c }}><Checkbox checked={on} onChange={e => onTick(e.target.checked)} aria-label={`Tick ${r.name}`} /><b><i aria-hidden>{S.sign}</i> {S.l}</b>{r.stop && <small>stopped selling after {monthName(r.stop)}</small>}{!r.stop && r.done > 0 && <small>{r.final ? `${r.final} of ${r.done} final` : `${r.done} month${r.done === 1 ? '' : 's'} audited`}</small>}</header>
    <button type="button" className="hb-open" onClick={onOpen} aria-label={`Open the accounts of ${r.name}`}>
      <span className="hb-name"><BrandIcon name={r.platform} size={30} /><span>{r.name}{show.who && <small>{[r.platform, r.va ? 'VA ' + r.va : 'no VA', r.team].filter(Boolean).join(' · ')}</small>}</span></span>
      {r.done ? <span className={`hb-profit ${loss ? 'loss' : 'gain'}`}><small>{loss ? '▼ Loss' : '▲ Profit'}</small>{money(r.f.profit)}</span> : <span className="hb-profit none"><small>No figures yet</small>–</span>}
      {r.done > 0 && show.sales && <span className="hb-two"><span><small>Sales</small>{money(r.f.sales)}</span><span><small>Orders</small>{r.f.orders.toLocaleString('en-GB')}</span></span>}
      {r.done > 0 && show.costs && <span className="hb-two"><span><small>Fees, ads, refunds</small>{money(r.f.net - r.f.sales)}</span><span><small>Cost of goods</small>{money(r.f.cost)}</span></span>}
    </button>
    {r.done > 0 && show.shares && (r.shares.set ? <><ShareBar r={r} />{r.shares.src === 'own' && <small className="hb-note">A rule of its own</small>}</> : <Button icon={<TeamOutlined />} onClick={onSplit}>Set who gets what</Button>)}
    {show.months && r.strip.some(x => x.st !== 'none') && <Months L={r.strip} />}
    {r.noCost > 0 && <p className="hb-miss" style={{ color: STATE.red.c }}><b>{r.noCost.toLocaleString('en-GB')} order{r.noCost === 1 ? ' has' : 's have'} no cost:</b> the real profit is lower than shown.</p>}
    {r.quiet && <p className="hb-miss"><b>No files since {monthName(r.last)}.</b> <Button size="small" onClick={onStop}>It stopped selling</Button></p>}
    {show.missing && !r.quiet && r.next && <p className="hb-miss"><b>{monthName(r.next.m)} needs:</b> {r.next.need.join(', ')}{r.todo.length > 1 ? ` (+ ${r.todo.length - 1} more month${r.todo.length > 2 ? 's' : ''})` : ''}</p>}
    {r.drift.length > 0 && <p className="hb-miss" style={{ color: STATE.red.c }}><b>Locked, but a file changed later:</b> {r.drift.map(monthName).join(', ')}</p>}
    <footer>{r.bad > 0 && <span style={{ color: STATE.red.c }}>✕ {r.bad} mistake{r.bad === 1 ? '' : 's'}</span>}{r.warn > 0 && <span style={{ color: STATE.amber.c }}>! {r.warn} to check</span>}{nT > 0 && <span style={{ color: STATE.green.c }}>✓ {nT} of 7 pages ticked</span>}<Button type="link" onClick={onOpen}>Full accounts <RightOutlined /></Button></footer>
  </article>;
}

// One page with every account as a tile (owner 28-12): the lump sum on top, colours with one meaning, filters, any period.
// Press a tile and the full accounts of that account open, one step on each page.
export default function HisabPage() {
  const { board } = useData(); const { message } = App.useApp(); const nav = useNavigate(); const phone = Grid.useBreakpoint().md === false; const [per, setPer] = usePeriod(); const f = useFilters(['state', 'audit', 'acct', 'platform', 'va', 'team', 'company', 'result', 'split']);
  const [H, setH] = useState<Hisab | null>(() => { try { const x = JSON.parse(localStorage.getItem('ad4-hisab') || 'null'); return x && x.k === per.from + '|' + per.to && x.h?.gone && x.h.weak && x.h.std && x.h.rows?.every((r: HRow) => r.shares && r.ticks && r.drift) ? x.h : null; } catch { return null; } }); /* the last figures at once, fresh ones a few seconds later */ const [old, setOld] = useState(() => !!H); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [n, setN] = useState(0);
  const [sort, setSort] = useState(() => keep('ad4-hb-sort', 'state')); const [show, setShow] = useState<Record<ShowK, boolean>>(() => ({ sales: true, costs: false, shares: true, months: true, missing: true, who: true, ...keep('ad4-hb-show', {}) })); const [empty, setEmpty] = useState(() => keep('ad4-hb-empty', true));
  const [sel, setSel] = useState<string[]>([]); const [split, setSplit] = useState<string[] | null>(null); const [exp, setExp] = useState(false); const [stdOpen, setStdOpen] = useState(false);
  useEffect(() => { let v = -1; const t = setInterval(() => { call<{ v: number }>('hisabBook').then(b => { if (v >= 0 && b.v !== v || v < 0 && b.v > 0) setN(k => k + 1); v = b.v; }).catch(() => { }); }, 12000); return () => clearInterval(t); }, []); // the server's copy came or changed: warnings are shown without a new load
  useEffect(() => { let on = true; setBusy(true); getHisab(per).then(x => { if (on) { setH(x); setOld(false); setErr(''); try { if (x.enc) localStorage.removeItem('ad4-hisab'); /* data locked with a passphrase never lies open on the device */ else localStorage.setItem('ad4-hisab', JSON.stringify({ k: per.from + '|' + per.to, h: x })); } catch { /* fine */ } } }).catch(e => on && setErr(String(e.message || e))).finally(() => on && setBusy(false)); return () => { on = false; }; }, [per.from, per.to, board?.at, n]);
  const rows = H?.rows ?? [];
  const get = { state: (r: HRow) => r.state, audit: (r: HRow) => r.audit, acct: (r: HRow) => r.id, platform: (r: HRow) => r.platform || '(none)', va: (r: HRow) => r.va || '(no VA)', team: (r: HRow) => r.team || '(no team)', company: (r: HRow) => r.company || '(no company)', result: resOf, split: (r: HRow) => r.shares.src || 'none' };
  const text = (r: HRow) => [r.name, r.seller, r.va, r.team, r.company, r.platform, ...r.shares.rows.map(s => s.who)].join(' ');
  const base = rows.filter(r => empty || r.done > 0); const shown = useMemo(() => match(base, f.state, get, text).sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'high' ? Number(b.done > 0) - Number(a.done > 0) || b.f.profit - a.f.profit : sort === 'low' ? Number(b.done > 0) - Number(a.done > 0) || a.f.profit - b.f.profit : sort === 'sales' ? b.f.sales - a.f.sales : RANK[a.state] - RANK[b.state] || b.bad - a.bad || b.f.profit - a.f.profit), [H, f.state, sort, empty]);
  const T = { sales: 0, profit: 0, gain: 0, loss: 0, left: 0, orders: 0, noCost: 0 }, RT = Object.fromEntries(ROLES.map(k => [k, 0])) as Record<string, number>; shown.forEach(r => { T.sales += r.f.sales; T.profit += r.f.profit; T.orders += r.f.orders; T.noCost += r.noCost; T.left += r.shares.left; if (r.f.profit < 0) T.loss += r.f.profit; else T.gain += r.f.profit; ROLES.forEach(k => { RT[k] += r.shares.roles[k]; }); });
  const noName = shown.filter(r => !r.va && r.shares.src === 'std' && r.shares.roles.VA > 0);
  const noSplit = shown.filter(r => r.done && !r.shares.set), selRows = shown.filter(r => sel.includes(r.id)), hidden = sel.length - selRows.length, count = (s: HState) => base.filter(r => r.state === s).length; const st = f.state.state || [];
  const stopAt = async (r: HRow, m: string) => { const x = await call<Res & { was?: string }>('acctStop', r.id, m); if (!x.ok) { message.warning(whyOf(x)); return; } setN(k => k + 1); message.open({ type: 'success', duration: 8, content: <span>{m ? `${r.name}: last month ${monthName(m)}. No more files are asked for.` : `${r.name} is selling again.`} <Button type="link" onClick={() => { message.destroy(); stopAt(r, x.was || ''); }}>Undo</Button></span> }); };
  const toggleShow = (k: ShowK, v: boolean) => { const x = { ...show, [k]: v }; setShow(x); put('ad4-hb-show', x); };
  return <Page title="All accounts" help="All accounts" sub={<>Every account on one page. Press a tile to open its full accounts.</>}
    extra={<><Popover trigger="click" placement="bottomRight" title="Show on the tiles" content={<div style={{ display: 'grid', gap: 12, minWidth: 250 }}>{SHOW.map(([k, l]) => <label key={k} className="hb-switch"><span>{l}</span><Switch checked={show[k]} onChange={v => toggleShow(k, v)} aria-label={l} /></label>)}<label className="hb-switch"><span>Accounts without figures</span><Switch checked={empty} onChange={v => { setEmpty(v); put('ad4-hb-empty', v); }} aria-label="Accounts without figures" /></label></div>}><Button size="large" icon={<EyeOutlined />}>On / off</Button></Popover>
      <Button size="large" type="primary" icon={<DownloadOutlined />} disabled={!rows.some(r => r.done)} onClick={() => setExp(true)}>Excel / PDF</Button></>}>
    <div className="hb">
      {H && <Period value={per} onChange={p => { setPer(p); setSel([]); }} have={H.have} days={H.days} closed={H.closed} phone={phone} />}
      {err && <Alert type="error" showIcon message={err} style={{ marginTop: 14 }} />}
      {!H ? !err && <Card style={{ marginTop: 16 }}><Skeleton active paragraph={{ rows: 8 }} /></Card> : <div style={{ opacity: busy ? .6 : 1, transition: 'opacity .15s' }}>
        <section className="hb-top" data-tour="hbtotal" aria-label="Total of the accounts shown">
          <div className={`hb-lump ${T.profit < 0 ? 'loss' : 'gain'}`}><small>{T.profit < 0 ? '▼ Loss' : '▲ Profit'} · {perText(H)} · {shown.filter(r => r.done).length} account{shown.filter(r => r.done).length === 1 ? '' : 's'}</small><b data-total={T.profit}>{money(T.profit)}</b>{T.loss < 0 && <span>Profit {money(T.gain)} · loss {money(T.loss)}</span>}{T.noCost > 0 && <span style={{ color: STATE.red.c }}>{T.noCost.toLocaleString('en-GB')} orders have no cost: the real profit is lower</span>}</div>
          <div className="hb-lump"><small>Sales</small><b>{money(T.sales)}</b><span>{T.orders.toLocaleString('en-GB')} orders</span></div>
          <div className="hb-lump wide"><small>Who gets what</small>{ROLES.some(k => RT[k]) ? <ShareBar r={{ f: H.T, shares: { ...H.shares, set: true, rows: [], skipped: 0, expSkipped: 0, bf: 0, roles: RT as never, left: T.left } }} /> : <span className="hb-none">No shares are set yet.</span>}<p className="hb-note" style={{ margin: '10px 0 6px' }}><b>Standard:</b> {ruleText((H.std[H.std.length - 1] || { rows: [] }).rows)}</p><Space wrap><Button icon={<TeamOutlined />} type={H.std.length ? 'default' : 'primary'} onClick={() => setStdOpen(true)}>{H.std.length ? 'Change the standard' : 'Set one standard for all'}</Button></Space>{noName.length > 0 && <p className="hb-note" style={{ color: '#a35f00', margin: '10px 0 0' }}><b>{money(noName.reduce((s, r) => s + r.shares.roles.VA, 0))} of the VA share has no name</b>, because no VA is set on: {noName.map(r => r.name).join(', ')}. <Button type="link" size="small" onClick={() => nav('/accounts')}>Set the VA</Button></p>}{H.std.length > 0 && noSplit.length > 0 && <Button onClick={() => setSplit(noSplit.map(r => r.id))} icon={<TeamOutlined />}>Set for {noSplit.length} account{noSplit.length === 1 ? '' : 's'} without shares</Button>}</div>
        </section>
        <div className="hb-legend" data-tour="hblegend">{(Object.keys(RANK) as HState[]).map(s => <Tooltip key={s} title={STATE[s].why}><button type="button" aria-pressed={st.includes(s)} onClick={() => f.set('state', st.includes(s) ? st.filter(x => x !== s) : [...st, s])} style={{ borderColor: STATE[s].c, background: st.includes(s) ? STATE[s].c : STATE[s].bg, color: st.includes(s) ? '#fff' : STATE[s].c }}><i aria-hidden>{STATE[s].sign}</i>{STATE[s].l}<b>{count(s)}</b></button></Tooltip>)}</div>
        {H.gone.length > 0 && <Alert type="error" showIcon style={{ marginBottom: 14, fontSize: 17 }} message={<b>{H.gone.length} month{H.gone.length === 1 ? ' was' : 's were'} audited before, but the files are no longer in the tool. The total above is without them ({money(H.gone.reduce((s, g) => s + g.profit, 0))}).</b>} description={<details><summary style={{ cursor: 'pointer' }}>Which ones</summary>{H.gone.map(g => <div key={g.acct + g.m}><b>{g.name} {monthName(g.m)}</b> {money(g.profit)} · {g.files.join(', ')}</div>)}</details>} />}
        {H.weak.length > 0 && <Alert type="warning" showIcon style={{ marginBottom: 14, fontSize: 17 }} message={<b>{H.weak.length} month{H.weak.length === 1 ? ' is' : 's are'} fuller on the server than on this device. The fuller copy was kept.</b>} description={<><details><summary style={{ cursor: 'pointer' }}>Which ones</summary>{H.weak.map(g => <div key={g.acct + g.m}><b>{g.name} {monthName(g.m)}</b> server {money(g.kept)}, here {money(g.mine)}{g.files.length ? ` · not here: ${g.files.join(', ')}` : ` · ${g.why}`}</div>)}</details><p style={{ margin: '8px 0' }}>If you took these files out on purpose, use the figures of this device. The old copy stays as an older version.</p><Button onClick={async () => { const r = await call<Res>('hisabBookNow', true); if (r && r.ok === false) message.warning(whyOf(r)); else message.success('The figures of this device are kept now.'); setN(k => k + 1); }}>Use the figures of this device</Button></>} />}
        {H.broken.length > 0 && <Alert type="error" showIcon style={{ marginBottom: 14 }} message={`Could not be shown, so not in the total: ${H.broken.join(', ')}`} />}
        {old && <p className="hb-note" role="status">These are the last figures. Fresh ones are being worked out…</p>}
        {!H.whole && <Alert type="info" showIcon style={{ marginBottom: 14 }} message={<>These dates are not whole months, so each line counts on its own day. This is provisional.{H.undated ? ` Lines without a day (${money(H.undated)}) are not in it.` : ''}</>} />}
        <FilterBar screen="hisab" f={f} total={base.length} shown={shown.length} defs={[
          { key: 'audit', label: 'Audit done?', options: optionsOf(base, get.audit, v => AUD[v]), width: 210 }, { key: 'state', label: 'Colour', options: optionsOf(base, get.state, v => STATE[v as HState].l) }, { key: 'acct', label: 'Account', options: optionsOf(base, get.acct, v => rows.find(r => r.id === v)?.name || v), width: 220 }, { key: 'result', label: 'Profit or loss', options: optionsOf(base, get.result, v => RES[v]) },
          { key: 'platform', label: 'Marketplace', options: optionsOf(base, get.platform) }, { key: 'va', label: 'VA', options: optionsOf(base, get.va) }, { key: 'team', label: 'Team', options: optionsOf(base, get.team) }, { key: 'company', label: 'Company', options: optionsOf(base, get.company) }, { key: 'split', label: 'Shares', options: optionsOf(base, get.split, v => v === 'std' ? 'The standard' : v === 'own' ? 'A rule of its own' : 'No shares') }]} />
        <div className="hb-act"><Checkbox checked={sel.length > 0 && shown.every(r => sel.includes(r.id))} indeterminate={sel.length > 0 && !shown.every(r => sel.includes(r.id))} onChange={e => setSel(e.target.checked ? shown.map(r => r.id) : [])}>Tick all</Checkbox>
          {sel.length > 0 && <Space wrap><b>{selRows.length} ticked{hidden > 0 ? ` (${hidden} more ticked but hidden by the filter – not touched)` : ''}</b><Button icon={<TeamOutlined />} disabled={!selRows.length} onClick={() => setSplit(selRows.map(r => r.id))}>Set who gets what</Button><Button icon={<DownloadOutlined />} onClick={() => setExp(true)}>Excel / PDF</Button></Space>}
          <Select value={sort} onChange={v => { setSort(v); put('ad4-hb-sort', v); }} options={SORTS} aria-label="Order of the tiles" style={{ marginLeft: phone ? 0 : 'auto', width: 240 }} /></div>
        {shown.length ? <div className="hb-grid" data-tour="hbtiles">{shown.map(r => <Tile key={r.id} r={r} show={show} on={sel.includes(r.id)} onTick={b => setSel(b ? [...sel, r.id] : sel.filter(x => x !== r.id))} onOpen={() => nav('/hisab/' + encodeURIComponent(r.id))} onSplit={() => setSplit([r.id])} onStop={() => stopAt(r, r.last)} />)}</div> : <Empty description="No account fits these filters" style={{ padding: 50 }} />}
      </div>}
    </div>
    {stdOpen && H && <SplitEditor std open ids={[]} names={[]} start={(H.std[H.std.length - 1] || { rows: [] }).rows} onClose={() => setStdOpen(false)} onSaved={() => setN(k => k + 1)} />}
    {split && <SplitEditor open ids={split} names={split.map(i => rows.find(r => r.id === i)?.name || i)} start={[]} own={split.some(i => rows.find(r => r.id === i)?.shares.src === 'own')} va={split.length === 1 ? rows.find(r => r.id === split[0])?.va : undefined} profit={split.length === 1 ? rows.find(r => r.id === split[0])?.f.profit : undefined} onClose={() => setSplit(null)} onSaved={() => { setSel([]); setN(n + 1); }} />}
    <ExportBox open={exp} onClose={() => setExp(false)} per={per} sets={[...(selRows.length ? [{ k: 'sel', l: 'The ticked accounts', ids: selRows.map(r => r.id) }] : []), { k: 'shown', l: 'The accounts shown now', ids: shown.filter(r => r.done).map(r => r.id) }, { k: 'all', l: 'All accounts with figures', ids: rows.filter(r => r.done).map(r => r.id) }]} />
  </Page>;
}
