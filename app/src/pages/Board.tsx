import { Card, Switch, Space, Table, Tooltip, Typography, Segmented, Statistic } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { money, monthName, type Account, type Cell } from '../engine/bridge';
import { Page, StatusTag } from './common';
import { BrandLabel } from '../ui/Brand';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

const BG: Record<string, string> = { green: '#e3f5ea', amber: '#fdf1dc', red: '#fde8e6', lock: '#edf1f6' };
const FG: Record<string, string> = { green: '#1c7a44', amber: '#8a5200', red: '#b4271f', lock: '#56657a' };

export default function Board() {
  const { board, all, setAll } = useData(); const nav = useNavigate(); const f = useFilters(['platform', 'va', 'status']);
  const [pv, setPv] = useState<string>(() => { try { return localStorage.getItem('ad4-profit-view') || 'both'; } catch { return 'both'; } }); const setView = (v: string) => { setPv(v); try { localStorage.setItem('ad4-profit-view', v); } catch { /* fine */ } };
  if (!board) return <Page title="Board" help="Board">{null}</Page>;
  const cell = new Map(board.cells.map(c => [c.acct + '|' + c.month, c]));
  const worst = (a: Account) => { const cs = board.months.map(m => cell.get(a.id + '|' + m)).filter(Boolean) as Cell[]; return cs.some(c => c.status === 'red') ? 'red' : cs.some(c => c.status === 'amber') ? 'amber' : cs.some(c => c.status === 'green') ? 'green' : cs.length ? 'lock' : ''; };
  const withData = board.accounts.filter(a => board.months.some(m => cell.has(a.id + '|' + m)));
  const base = all ? board.accounts : withData;
  const get = { platform: (a: Account) => a.platform || '(none)', va: (a: Account) => a.va || '(no VA)', status: (a: Account) => worst(a) || 'none' };
  const rows = match(base, f.state, get, a => [a.name, a.platform, a.va].join(' '));
  return (
    <Page title="Board" help="Board" sub="Every account and month. Click a box to open its money lines."
      extra={<Space wrap><Segmented value={pv} onChange={v => setView(String(v))} options={[{ value: 'cash', label: 'Money paid' }, { value: 'ebay', label: 'eBay view (like HISAB)' }, { value: 'both', label: 'Both' }]} aria-label="Which profit to show" /><Switch checked={all} onChange={setAll} aria-label="All accounts" /><span>Older months and empty accounts</span></Space>}>
      {(() => { const cash = board.cells.reduce((t, c) => t + c.profit, 0), ev = board.cells.reduce((t, c) => t + (c.ebayProfit ?? c.profit), 0), n = board.cells.filter(c => c.ebayProfit != null).length;
        return <Space wrap size={16} style={{ marginBottom: 14 }}>
          {pv !== 'ebay' && <Card size="small"><Statistic title="Profit – money paid (eBay Transaction report)" value={money(cash)} /></Card>}
          {pv !== 'cash' && <Card size="small"><Statistic title={`Profit – eBay view, like your HISAB (${n} of ${board.cells.length} months have it)`} value={money(ev)} /></Card>}
        </Space>; })()}
      <Card>
        {(() => { const open = board.cells.filter(c => c.noCost); if (!open.length) return null; const n = open.reduce((t, c) => t + (c.noCost || 0), 0), p = open.reduce((t, c) => t + c.profit, 0); return <div role="status" style={{ background: '#fde8e6', color: '#7a1a14', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: 15 }}><b>{open.length} account-month{open.length > 1 ? 's are' : ' is'} not final:</b> {n} sold orders have no cost yet, so {money(p)} of profit is shown too high until their costs come in. Boxes marked “Not final” show where.</div>; })()}
        <Space wrap data-tour="legend" style={{ marginBottom: 12 }}>{['green', 'amber', 'red', 'lock'].map(s => <StatusTag key={s} s={s} />)}<Typography.Text type="secondary">{base.length - withData.length > 0 && !all ? `${board.accounts.length - withData.length} accounts without files hidden` : ''}</Typography.Text></Space>
        <FilterBar screen="board" f={f} total={base.length} shown={rows.length} defs={[
          { key: 'status', label: 'Worst status', options: optionsOf(base, get.status, v => ({ green: 'Clean', amber: 'To check', red: 'Mistakes', lock: 'Locked', none: 'No files' } as Record<string, string>)[v] ?? v) },
          { key: 'platform', label: 'Platform', options: optionsOf(base, get.platform) },
          { key: 'va', label: 'VA', options: optionsOf(base, get.va) },
        ]} />
        <Table data-tour="grid" rowKey="id" dataSource={rows} pagination={false} size="middle" scroll={{ x: 220 + board.months.length * 170 }} sticky
          columns={[
            { title: 'Account', key: 'a', fixed: 'left', width: 220, sorter: (x, y) => x.name.localeCompare(y.name), render: (_, a) => <><Typography.Text strong style={{ fontSize: 16 }}><BrandLabel text={a.platform}>{a.name}</BrandLabel></Typography.Text><br /><Typography.Text type="secondary">{a.platform}{a.va ? ' · VA ' + a.va : ' · no VA'}</Typography.Text></> },
            ...board.months.map(m => ({ title: monthName(m), key: m, width: 170, render: (_: unknown, a: Account) => { const c = cell.get(a.id + '|' + m); if (!c) return <span style={{ color: '#a9b4c0' }}>–</span>;
              const tip = [c.bad ? `${c.bad} mistake${c.bad > 1 ? 's' : ''}` : '', c.warn ? `${c.warn} to check` : '', c.missing.length ? 'Missing: ' + c.missing.join(', ') : '', c.noCost ? `Profit not final: ${c.noCost} of ${c.sold} sold orders have no cost yet` : '', c.ebayProfit != null && Math.abs(c.ebayProfit - c.profit) > 100 ? `eBay's own view (Seller Hub, like your HISAB): ${money(c.ebayProfit)}` : ''].filter(Boolean).join(' · ') || 'Nothing to do';
              return <Tooltip title={tip}><button onClick={() => nav(`/audit/${encodeURIComponent(a.id)}/${m}`)} aria-label={`${a.name} ${monthName(m)}: ${tip}`} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%', boxSizing: 'border-box', background: BG[c.status], color: FG[c.status], borderRadius: 8, padding: '8px 10px', border: '1px solid ' + FG[c.status] + '33' }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{({ green: 'Clean', amber: 'To check', red: 'Mistakes', lock: 'Locked' } as Record<string, string>)[c.status]}</div>
                {pv !== 'ebay' && <div style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: '#14202e' }}>{pv === 'both' && <span style={{ fontWeight: 400, fontSize: 12 }}>Paid </span>}{money(c.profit)}</div>}
                {pv !== 'cash' && <div style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: '#0b4f8a' }}>{pv === 'both' && <span style={{ fontWeight: 400, fontSize: 12 }}>eBay </span>}{c.ebayProfit != null ? money(c.ebayProfit) : <Tooltip title="No eBay Orders report for this month (or not eBay): same as money paid"><span style={{ opacity: .7 }}>{money(c.profit)}</span></Tooltip>}</div>}
                {c.noCost ? <div style={{ fontSize: 13, fontWeight: 700, color: '#b4271f' }}>Not final · {c.noCost} no cost</div> : null}
                {(c.bad || c.warn) ? <div style={{ fontSize: 13 }}>{c.bad ? `${c.bad} mistake${c.bad > 1 ? 's' : ''} ` : ''}{c.warn ? `${c.warn} to check` : ''}</div> : null}
              </button></Tooltip>; } })),
          ]} />
      </Card>
    </Page>
  );
}
