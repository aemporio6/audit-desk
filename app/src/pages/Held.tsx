import { Card, Col, Row, Statistic, Table, Tag, Typography, Button, Empty } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { call, money, monthName, type HeldRow } from '../engine/bridge';
import { useData } from '../engine/data';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

// Held money (old screen "Held money", improved): what eBay kept back per account and month, with the orders behind it,
// filters, and a straight way to the month's money lines. Download the month's report again after delivery to see it paid.
export default function Held() {
  const { board } = useData(); const nav = useNavigate(); const [rows, setRows] = useState<HeldRow[] | null>(null);
  useEffect(() => { call<HeldRow[]>('held').then(setRows).catch(() => setRows([])); }, [board?.at]);
  const f = useFilters(['acct', 'month', 'va']);
  const get = { acct: (r: HeldRow) => r.acctName, month: (r: HeldRow) => r.month, va: (r: HeldRow) => r.va || '(no VA)' };
  const all = rows ?? []; const shown = match(all, f.state, get, r => [r.acctName, r.month, r.va, ...r.list.map(x => x.order)].join(' '));
  const tot = shown.reduce((t, r) => t + r.held, 0), n = shown.reduce((t, r) => t + r.orders, 0);
  return (
    <Page title="Held money" help="Held money" sub="Money eBay kept back when the report was downloaded. After the buyer gets the parcel eBay pays it out: download that month's report again and it moves to paid.">
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}><Card><Statistic title="Held now" value={money(tot)} /></Card></Col>
        <Col xs={12} sm={8}><Card><Statistic title="Orders held" value={n} /></Card></Col>
        <Col xs={12} sm={8}><Card><Statistic title="Account-months" value={shown.length} /></Card></Col>
      </Row>
      <Card>
        <FilterBar screen="held" f={f} total={all.length} shown={shown.length} defs={[
          { key: 'acct', label: 'Account', options: optionsOf(all, get.acct) },
          { key: 'month', label: 'Month', options: optionsOf(all, get.month, monthName) },
          { key: 'va', label: 'VA', options: optionsOf(all, get.va) },
        ]} />
        <Table rowKey={r => r.acct + r.month} loading={rows === null} dataSource={shown} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 760 }}
          locale={{ emptyText: <Empty description="Nothing is held. Good." /> }}
          expandable={{ expandedRowRender: r => <Table size="small" rowKey="order" pagination={false} dataSource={r.list} columns={[{ title: 'Order', dataIndex: 'order' }, { title: 'Held', dataIndex: 'amt', align: 'right', render: money }]} />, rowExpandable: r => r.list.length > 0 }}
          columns={[
            { title: 'Account', dataIndex: 'acctName', sorter: (a, b) => a.acctName.localeCompare(b.acctName), render: (v: string, r) => <><b>{v}</b><br /><Typography.Text type="secondary">{r.va ? 'VA ' + r.va : 'no VA'}</Typography.Text></> },
            { title: 'Month', dataIndex: 'month', sorter: (a, b) => a.month.localeCompare(b.month), defaultSortOrder: 'descend', render: monthName },
            { title: 'Orders', dataIndex: 'orders', align: 'right', sorter: (a, b) => a.orders - b.orders },
            { title: 'Held', dataIndex: 'held', align: 'right', sorter: (a, b) => a.held - b.held, render: (v: number) => <b>{money(v)}</b> },
            { title: '', key: 'go', render: (_, r) => <Button onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)}>Open money lines</Button> },
            { title: 'What to do', key: 'do', render: () => <Tag color="processing">Download this month's report again later</Tag> },
          ]} />
      </Card>
    </Page>
  );
}
