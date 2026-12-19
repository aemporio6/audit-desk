import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Collapse, Row, Select, Statistic, Table, Tag, Typography } from 'antd';
import { FilePdfOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { getGroup, getChecks, money, monthName, classicUrl, type Group as G, type GRow, type XCheck } from '../engine/bridge';
import { SmartSelect } from '../ui/SmartSelect';
import { Page } from './common';

// Group report: every company and account for one month on one page, totals per company and for the group, and the
// checks that only show when all accounts are seen together (one supplier order on two sales, the same sales in two shops…).
export default function Group() {
  const { board } = useData(); const nav = useNavigate(); const [m, setM] = useState(''); const [g, setG] = useState<G | null>(null); const [X, setX] = useState<XCheck[] | null>(null);
  useEffect(() => { getGroup(m).then(setG).catch(() => setG(null)); }, [m, board?.at]);
  useEffect(() => { getChecks().then(setX).catch(() => setX([])); }, [board?.at]);
  const T = g?.T; const margin = T && T.sales ? Math.round(1000 * T.profit / T.sales) / 10 : 0;
  type R = GRow & { children?: R[]; isCo?: boolean };
  const data: R[] = (g?.companies ?? []).map(c => ({ ...c.t, key: 'co:' + c.name, name: c.name, isCo: true, children: c.rows } as R));
  const st = (r: R) => r.isCo ? null : r.lock ? <Tag color="default">Locked</Tag> : r.bad ? <Tag color="error">{r.bad} mistake{r.bad > 1 ? 's' : ''}</Tag> : r.warn ? <Tag color="warning">{r.warn} to check</Tag> : <Tag color="success">Clean</Tag>;
  const num = (v: number) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(v)}</span>;
  const bad = (X ?? []).filter(x => x.s === 'bad'), warn = (X ?? []).filter(x => x.s !== 'bad' && x.s !== 'ok');
  return (
    <Page title="Group report" help="Group report" sub="Every company and account for one month on one page, with totals."
      extra={<><SmartSelect value={g?.month} width={180} addable={false} allowClear={false} onChange={(v: string) => v && setM(v)} options={(g?.months ?? []).map(x => ({ value: x, label: monthName(x), text: monthName(x) }))} aria-label="Month" />
        <Button icon={<FilePdfOutlined />} href={classicUrl('v=group')}>Report PDF</Button></>}>
      {!g ? <Card loading /> : !g.month ? <Alert type="info" showIcon message="No audits yet." /> : <>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          {[['Sales', money(T!.sales)], ['Profit', money(T!.profit)], ['Margin', margin + '%'], ['Shares paid out', money(T!.shares)], ['Left for the business', money(T!.left)], ['Locked', `${T!.lock} of ${g.n}`]].map(([t, v]) =>
            <Col xs={12} md={8} xl={4} key={t}><Card styles={{ body: { padding: 18 } }}><Statistic title={<b>{t}</b>} value={v} valueStyle={{ fontSize: 24, color: t === 'Profit' && T!.profit < 0 ? '#b4271f' : undefined }} /></Card></Col>)}
        </Row>
        <Card style={{ marginBottom: 16 }}>
          <Table<R> rowKey="key" dataSource={data} pagination={false} expandable={{ defaultExpandAllRows: true }} scroll={{ x: 1100 }} size="middle"
            rowClassName={r => r.isCo ? 'grp-co' : ''} onRow={r => r.isCo ? {} : { onClick: () => nav(`/audit/${encodeURIComponent(r.acct)}/${g.month}`), style: { cursor: 'pointer' } }}
            summary={() => <Table.Summary.Row style={{ background: '#e3f5ea', fontWeight: 700 }}><Table.Summary.Cell index={0}>Group total</Table.Summary.Cell>
              {(['sales', 'fees', 'cost', 'profit', 'shares', 'left'] as const).map((k, i) => <Table.Summary.Cell key={k} index={i + 1} align="right">{num(k === 'shares' ? -T![k] : T![k])}</Table.Summary.Cell>)}<Table.Summary.Cell index={7} /></Table.Summary.Row>}
            columns={[
              { title: 'Company · account', dataIndex: 'name', render: (v, r) => r.isCo ? <b>{v}</b> : v },
              { title: 'Sales', dataIndex: 'sales', align: 'right', render: num }, { title: 'Fees & refunds', dataIndex: 'fees', align: 'right', render: (v: number) => num(v) },
              { title: 'Cost of goods', dataIndex: 'cost', align: 'right', render: (v: number) => num(v) }, { title: 'Profit', dataIndex: 'profit', align: 'right', render: (v: number) => <b style={{ color: v < 0 ? '#b4271f' : undefined }}>{money(v)}</b> },
              { title: 'Shares', dataIndex: 'shares', align: 'right', render: (v: number) => num(-v) }, { title: 'Left for the business', dataIndex: 'left', align: 'right', render: num },
              { title: 'Status', key: 's', width: 150, render: (_, r) => st(r) },
            ]} />
          <Typography.Paragraph type="secondary" style={{ marginTop: 10 }}>Each line is that account's own audit for {monthName(g.month)}. Click a line to see its money lines.</Typography.Paragraph>
          <style>{'.grp-co td{background:#e6eefa!important}'}</style>
        </Card>
        <Card title={<span>Checks across all accounts {bad.length ? <Tag color="error">{bad.length} mistake{bad.length > 1 ? 's' : ''}</Tag> : null}{warn.length ? <Tag color="warning">{warn.length} to check</Tag> : null}{X && !bad.length && !warn.length ? <Tag color="success">Clean</Tag> : null}</span>} loading={X === null}>
          <Typography.Paragraph type="secondary">These only show when all accounts are looked at together: one supplier order used as cost of two sales, one supplier order number on two different sales, the same sales counted in two shops.</Typography.Paragraph>
          <Collapse items={Object.entries((X ?? []).reduce((o: Record<string, XCheck[]>, x) => { (o[x.t] = o[x.t] || []).push(x); return o; }, {})).map(([t, L]) => ({ key: t,
            label: <span><Tag color={L[0].s === 'bad' ? 'error' : L[0].s === 'ok' ? 'success' : 'warning'}>{L.length}</Tag> <b>{t}</b>{L.some(x => x.money) ? ' · ' + money(L.reduce((s, x) => s + x.money, 0)) : ''}</span>,
            children: <Table size="small" rowKey="n" pagination={{ pageSize: 10, hideOnSinglePage: true }} dataSource={L} columns={[{ title: 'What', dataIndex: 'id', width: 200 }, { title: 'Where', key: 'w', render: (_, x) => x.list.join('  |  ') }, { title: 'Money', dataIndex: 'money', align: 'right', width: 110, render: (v: number) => v ? money(v) : '' }, { title: 'Why', dataIndex: 'why' }]} /> }))} />
          <Button type="link" href={classicUrl('v=group')} style={{ paddingLeft: 0, marginTop: 8 }}>“Separate shops” decisions are made in the classic Group report →</Button>
        </Card></>}
    </Page>
  );
}
