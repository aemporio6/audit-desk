import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Progress, Row, Statistic, Table, Tag, Typography } from 'antd';
import { CheckCircleFilled, CloseCircleFilled, ArrowRightOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { getBank, money, monthName, type BankRow } from '../engine/bridge';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

// Cash truth: every payout must arrive in the bank / Wise; every VA cost must be paid on the card.
export default function Bank() {
  const { board, all } = useData(); const nav = useNavigate(); const f = useFilters(['state', 'acct', 'va']);
  const [rows, setRows] = useState<BankRow[] | null>(null);
  useEffect(() => { getBank(all).then(setRows).catch(() => setRows([])); }, [all, board?.at]);
  const R = (rows ?? []).filter(r => r.kind === 'ebay' || r.payouts.length || r.card);
  const st = (r: BankRow) => !r.hasStatement ? 'none' : r.payouts.every(p => p.found) ? 'all' : 'part';
  const get = { state: st, acct: (r: BankRow) => r.acct, va: (r: BankRow) => r.va || '(no VA)' };
  const shown = match(R, f.state, get, r => [r.acctName, r.va, r.month].join(' '));
  const P = R.flatMap(r => r.payouts), found = P.filter(p => p.found);
  const card = R.map(r => r.card).filter(Boolean) as NonNullable<BankRow['card']>[]; const cTried = card.reduce((s, c) => s + c.tried, 0), cHit = card.reduce((s, c) => s + c.hit, 0);
  const label: Record<string, string> = { none: 'No statement yet', part: 'Some payouts not found', all: 'All payouts found' };
  return (
    <Page title="Bank match" help="Bank match" sub="Is the money really there? Every payout must arrive in the bank or Wise, and every VA cost must be paid on the card.">
      {rows === null ? <Card loading /> : <>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} md={8}><Card><Statistic title={<b>Payouts found in the bank</b>} value={`${found.length} of ${P.length}`} valueStyle={{ color: P.length && found.length === P.length ? '#1c7a44' : '#b26a00' }} />
            <Progress percent={P.length ? Math.round(100 * found.length / P.length) : 0} showInfo={false} /><Typography.Text type="secondary">{money(found.reduce((s, p) => s + p.amount, 0))} of {money(P.reduce((s, p) => s + p.amount, 0))}</Typography.Text></Card></Col>
          <Col xs={24} md={8}><Card><Statistic title={<b>VA costs found on the card</b>} value={`${cHit} of ${cTried}`} valueStyle={{ color: cTried && cHit === cTried ? '#1c7a44' : '#b26a00' }} />
            <Progress percent={cTried ? Math.round(100 * cHit / cTried) : 0} showInfo={false} /><Typography.Text type="secondary">Card amount vs VA cost difference {money(card.reduce((s, c) => s + c.fxDiff, 0))}</Typography.Text></Card></Col>
          <Col xs={24} md={8}><Card><Statistic title={<b>Months without a statement</b>} value={R.filter(r => !r.hasStatement).length} valueStyle={{ color: R.some(r => !r.hasStatement) ? '#b4271f' : '#1c7a44' }} />
            <Button type="link" style={{ padding: 0 }} onClick={() => nav('/missing')}>Ask for them →</Button></Card></Col>
        </Row>
        {R.every(r => !r.hasStatement) && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="No bank or Wise statement is in the tool yet." description="Put the monthly bank / Wise statements (CSV or PDF) in the Drive folder. Each payout is then matched by itself (amount and date), and VA costs are checked against the card lines." />}
        <Card>
          <FilterBar screen="bank" f={f} total={R.length} shown={shown.length} defs={[
            { key: 'state', label: 'Match', options: optionsOf(R, st, v => label[v]) },
            { key: 'acct', label: 'Account', options: optionsOf(R, get.acct, v => R.find(r => r.acct === v)?.acctName ?? v), width: 200 },
            { key: 'va', label: 'VA', options: optionsOf(R, get.va) },
          ]} />
          <Table rowKey={r => r.acct + r.month} dataSource={shown} pagination={{ pageSize: 25 }} scroll={{ x: 900 }}
            expandable={{ rowExpandable: r => r.payouts.length > 0, expandedRowRender: r => (
              <Table size="small" rowKey={(p, i) => p.id + i} pagination={false} dataSource={r.payouts} columns={[
                { title: 'Payout date', dataIndex: 'date', width: 130 }, { title: 'Amount', dataIndex: 'amount', align: 'right', width: 120, render: money },
                { title: 'In the bank', key: 'f', render: (_, p) => p.found ? <span><CheckCircleFilled style={{ color: '#1c7a44' }} /> {p.found.date} · {money(p.found.amount)} · {p.found.src} <Typography.Text type="secondary">{p.found.desc}</Typography.Text></span> : <span><CloseCircleFilled style={{ color: '#b4271f' }} /> Not found – check the statement of these days</span> }]} />) }}
            columns={[
              { title: 'Account · month', key: 'a', render: (_, r) => <><b>{r.acctName}</b><br /><Typography.Text type="secondary">{monthName(r.month)}{r.va ? ' · VA ' + r.va : ''}</Typography.Text></> },
              { title: 'Payouts found', key: 'p', width: 220, render: (_, r) => r.payouts.length ? <><b>{r.payouts.filter(p => p.found).length} of {r.payouts.length}</b><Progress percent={Math.round(100 * r.payouts.filter(p => p.found).length / r.payouts.length)} size="small" showInfo={false} /></> : <Typography.Text type="secondary">no payouts</Typography.Text> },
              { title: 'VA costs on the card', key: 'c', width: 180, render: (_, r) => r.card ? `${r.card.hit} of ${r.card.tried}` : '' },
              { title: 'Status', key: 's', width: 200, render: (_, r) => <Tag color={st(r) === 'all' ? 'success' : st(r) === 'part' ? 'warning' : 'error'} style={{ fontSize: 14 }}>{label[st(r)]}</Tag> },
              { title: '', key: 'g', width: 100, render: (_, r) => <Button onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)} icon={<ArrowRightOutlined />} iconPosition="end">Open</Button> },
            ]} />
        </Card></>}
    </Page>
  );
}
