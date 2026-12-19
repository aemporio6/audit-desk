import { Button, Card, Col, Empty, Popconfirm, Row, Statistic, Table, Typography, message } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { call, money, monthName, type HistRow, type Res } from '../engine/bridge';
import { useData } from '../engine/data';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

// History (old screen, improved): older locked months kept aside so the tool stays fast. Totals, filters,
// "Open" (brings the month back to look at it) and "Move back" (back into the main screens), each with a confirm.
export default function History() {
  const { board, reload } = useData(); const nav = useNavigate(); const [rows, setRows] = useState<HistRow[] | null>(null);
  const load = () => call<HistRow[]>('history').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, [board?.at]);
  const f = useFilters(['acct', 'month', 'va']);
  const get = { acct: (r: HistRow) => r.acctName, month: (r: HistRow) => r.month, va: (r: HistRow) => r.va || '(no VA)' };
  const all = rows ?? []; const shown = match(all, f.state, get, r => [r.acctName, r.va, r.month, r.folder].join(' '));
  const sum = (k: 'profit' | 'share' | 'left') => shown.reduce((t, r) => t + r[k], 0);
  const back = async (r: HistRow, keep: boolean) => { const x = await call<Res>('histBack', r.k, keep); if (!x.ok) { message.error((x.why || ['Not done']).join(' ')); return; } reload(); if (keep) nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`); else { message.success('Moved back to the main screens'); load(); } };
  return (
    <Page title="History" help="History" sub="Older locked months live here, so the main screens stay fast. They move here by themselves on the 1st of the month. Nothing is lost: open one to look at it, or move it back.">
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}><Card><Statistic title="Profit (shown)" value={money(sum('profit'))} /></Card></Col>
        <Col xs={12} sm={8}><Card><Statistic title="Shares" value={money(-sum('share'))} /></Card></Col>
        <Col xs={12} sm={8}><Card><Statistic title="Left for you" value={money(sum('left'))} /></Card></Col>
      </Row>
      <Card>
        <FilterBar screen="history" f={f} total={all.length} shown={shown.length} defs={[
          { key: 'acct', label: 'Account', options: optionsOf(all, get.acct) },
          { key: 'month', label: 'Month', options: optionsOf(all, get.month, monthName) },
          { key: 'va', label: 'VA', options: optionsOf(all, get.va) },
        ]} />
        <Table rowKey="k" loading={rows === null} dataSource={shown} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 1100 }}
          locale={{ emptyText: <Empty description="No months in history yet. Locked months move here two months after they end." /> }}
          columns={[
            { title: 'Account', dataIndex: 'acctName', render: (v: string, r) => <><b>{v}</b><br /><Typography.Text type="secondary">{r.va ? 'VA ' + r.va : 'no VA'}</Typography.Text></> },
            { title: 'Month', dataIndex: 'month', render: monthName, sorter: (a, b) => a.month.localeCompare(b.month), defaultSortOrder: 'descend' },
            { title: 'eBay net', dataIndex: 'net', align: 'right', render: money },
            { title: 'Profit', dataIndex: 'profit', align: 'right', sorter: (a, b) => a.profit - b.profit, render: (v: number) => <b>{money(v)}</b> },
            { title: 'Shares', dataIndex: 'share', align: 'right', render: (v: number) => money(-v) },
            { title: 'Left for you', dataIndex: 'left', align: 'right', render: money },
            { title: 'Locked on', dataIndex: 'lockedAt', render: (v: string) => v.slice(0, 10) },
            { title: 'Files', key: 'f', render: (_, r) => `${r.files} files${r.folder ? ' · ' + r.folder : ''}` },
            { title: '', key: 'go', render: (_, r) => <div style={{ display: 'flex', gap: 8 }}><Button onClick={() => back(r, true)}>Open</Button><Popconfirm title="Move this month back into the main screens?" okText="Move back" onConfirm={() => back(r, false)}><Button>Move back</Button></Popconfirm></div> },
          ]} />
      </Card>
    </Page>
  );
}
