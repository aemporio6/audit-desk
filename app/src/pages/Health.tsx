import { Card, Table, Tag, Typography, Empty } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { call, money, monthName, type HealthRow } from '../engine/bridge';
import { useData } from '../engine/data';
import { Page } from './common';
import { BrandLabel } from '../ui/Brand';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

// Account health (old screen, improved): warning signs per account and month with the same limits as before
// (held 10/30 %, refunds 5/10 %, ads 8/15 % of sales, INAD and Below Standard fees always red), plus filters,
// a "worst first" order, and a click to the month's money lines.
const lvl = (v: number, w: number, b: number) => v >= b ? 'bad' : v >= w ? 'warn' : 'ok';
const C = { bad: 'error', warn: 'warning', ok: 'success' } as const;
const score = (r: HealthRow) => [lvl(r.heldPct, 10, 30), lvl(r.refundRate, 5, 10), lvl(r.adsPct, 8, 15)].reduce((t, x) => t + (x === 'bad' ? 10 : x === 'warn' ? 3 : 0), 0) + (r.inad ? 10 : 0) + (r.below ? 10 : 0);
export default function Health() {
  const { board } = useData(); const nav = useNavigate(); const [rows, setRows] = useState<HealthRow[] | null>(null);
  useEffect(() => { call<HealthRow[]>('health').then(setRows).catch(() => setRows([])); }, [board?.at]);
  const f = useFilters(['acct', 'month', 'va', 'sign']);
  const sign = (r: HealthRow) => { const s = score(r); return s >= 10 ? 'Act now' : s > 0 ? 'Watch' : 'Healthy'; };
  const get = { acct: (r: HealthRow) => r.acctName, month: (r: HealthRow) => r.month, va: (r: HealthRow) => r.va || '(no VA)', sign };
  const all = rows ?? []; const shown = match(all, f.state, get, r => [r.acctName, r.va, r.month].join(' '));
  const pct = (v: number, w: number, b: number) => <Tag color={C[lvl(v, w, b)]} style={{ fontSize: 14 }}>{v}%</Tag>;
  return (
    <Page title="Account health" help="Account health" sub="Warning signs per account and month. Red means act now: talk to the VA the same day. Limits: held money 10 % / 30 %, refunds 5 % / 10 %, ads 8 % / 15 % of sales; any INAD or Below Standard fee is red.">
      <Card>
        <FilterBar screen="health" f={f} total={all.length} shown={shown.length} defs={[
          { key: 'sign', label: 'Sign', options: optionsOf(all, sign) },
          { key: 'acct', label: 'Account', options: optionsOf(all, get.acct) },
          { key: 'month', label: 'Month', options: optionsOf(all, get.month, monthName) },
          { key: 'va', label: 'VA', options: optionsOf(all, get.va) },
        ]} />
        <Table rowKey={r => r.acct + r.month} loading={rows === null} dataSource={[...shown].sort((a, b) => score(b) - score(a) || b.month.localeCompare(a.month))} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 900 }}
          locale={{ emptyText: <Empty description="No audited months yet." /> }}
          onRow={r => ({ onClick: () => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Account', dataIndex: 'acctName', render: (v: string, r) => <><b><BrandLabel text={r.platform}>{v}</BrandLabel></b><br /><Typography.Text type="secondary">{r.platform}{r.va ? ' · VA ' + r.va : ''}</Typography.Text></> },
            { title: 'Month', dataIndex: 'month', render: monthName, sorter: (a, b) => a.month.localeCompare(b.month) },
            { title: 'Sign', key: 's', render: (_, r) => { const s = sign(r); return <Tag color={s === 'Act now' ? 'error' : s === 'Watch' ? 'warning' : 'success'} style={{ fontWeight: 700 }}>{s}</Tag>; } },
            { title: 'Held', dataIndex: 'heldPct', align: 'right', sorter: (a, b) => a.heldPct - b.heldPct, render: (v: number) => pct(v, 10, 30) },
            { title: 'Refund rate', dataIndex: 'refundRate', align: 'right', sorter: (a, b) => a.refundRate - b.refundRate, render: (v: number) => pct(v, 5, 10) },
            { title: 'Ads % of sales', dataIndex: 'adsPct', align: 'right', sorter: (a, b) => a.adsPct - b.adsPct, render: (v: number) => pct(v, 8, 15) },
            { title: 'INAD fee', dataIndex: 'inad', align: 'right', render: (v: number) => v ? <Tag color="error">{money(v)}</Tag> : <Tag color="success">none</Tag> },
            { title: 'Below Standard fee', dataIndex: 'below', align: 'right', render: (v: number) => v ? <Tag color="error">{money(v)}</Tag> : <Tag color="success">none</Tag> },
          ]} />
      </Card>
    </Page>
  );
}
