import { Button, Card, Table, Typography, message, Grid, List, Collapse, Tag } from 'antd';
import { ArrowRightOutlined, CopyOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { money, monthName, type Todo } from '../engine/bridge';
import { Page, StatusTag, copyText, STATUS } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';
import { CaseDrawer, type CaseSeed } from '../ui/CaseDrawer';
import { useState } from 'react';

const KEYS = ['type', 'acct', 'va', 'month', 'age'];
export default function TodoPage() {
  const { board } = useData(); const nav = useNavigate(); const f = useFilters(KEYS);
  const [seed, setSeed] = useState<CaseSeed | null>(null);
  const rows = board?.todo ?? []; const phone = Grid.useBreakpoint().md === false;
  const get: Record<string, (r: Todo) => string> = { type: r => r.type, acct: r => r.acct, va: r => r.va || '(no VA)', month: r => r.month, age: r => (r.age ?? 0) > 14 ? 'old' : (r.age ?? 0) > 7 ? 'week' : 'new' };
  const shown = match(rows, f.state, get, r => [r.acctName, r.text, r.how, r.va, r.month].join(' '));
  const names = Object.fromEntries((board?.accounts ?? []).map(a => [a.id, a.name]));
  const copy = async () => { const t = shown.map((r, i) => `${i + 1}. ${r.acctName} · ${monthName(r.month)} – ${STATUS[r.type].label}: ${r.text}${r.how ? ' → ' + r.how : ''}`).join('\n'); if (await copyText(t)) message.success(`Copied ${shown.length} lines – paste in WhatsApp.`); else message.warning('Copy is blocked here – select the table and copy.'); };
  return (
    <Page title="To do" help="To do" sub="Everything to fix or check, numbered. Mistakes first." extra={<Button icon={<CopyOutlined />} onClick={copy} disabled={!shown.length}>Copy this list</Button>}>
      <Card>
        <FilterBar screen="todo" f={f} total={rows.length} shown={shown.length} defs={[
          { key: 'type', label: 'Type', options: optionsOf(rows, get.type, v => STATUS[v]?.label ?? v) },
          { key: 'acct', label: 'Account', options: optionsOf(rows, get.acct, v => names[v] ?? v), width: 200 },
          { key: 'va', label: 'VA', options: optionsOf(rows, get.va) },
          { key: 'month', label: 'Month', options: optionsOf(rows, get.month, monthName) },
          { key: 'age', label: 'Age', options: optionsOf(rows, get.age, v => ({ new: 'Up to 7 days', week: '8–14 days', old: 'Older than 14 days' } as Record<string, string>)[v]) },
        ]} />
        {phone ? <div data-tour="table"><List dataSource={shown} pagination={{ pageSize: 20, size: 'small' }} renderItem={r => (
          <List.Item style={{ display: 'block' }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span><b>{r.n}.</b> <StatusTag s={r.type} /></span>{r.money ? <b>{money(r.money)}</b> : null}</div>
            <div style={{ fontWeight: 700, marginTop: 6 }}>{r.acctName} · {monthName(r.month)}</div><div style={{ fontWeight: 600 }}>{r.text}</div>{r.how && <Typography.Text type="secondary">{r.how}</Typography.Text>}
            <div><Button style={{ marginTop: 8 }} block onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)} icon={<ArrowRightOutlined />} iconPosition="end">Open</Button></div></List.Item>)} /></div> :
        <Table data-tour="table" rowKey="n" dataSource={shown} size="middle" pagination={{ pageSize: 25, showSizeChanger: true, pageSizeOptions: [25, 50, 100, 500] }} scroll={{ x: 900 }}
          columns={[
            { title: '#', dataIndex: 'n', width: 60, sorter: (a, b) => a.n - b.n },
            { title: 'Type', dataIndex: 'type', width: 140, render: s => <StatusTag s={s} />, sorter: (a, b) => a.type.localeCompare(b.type) },
            { title: 'Account · month', key: 'am', width: 230, render: (_, r) => <><Typography.Text strong>{r.acctName}</Typography.Text><br /><Typography.Text type="secondary">{monthName(r.month)}{r.va ? ' · VA ' + r.va : ''}</Typography.Text></>, sorter: (a, b) => (a.acctName + a.month).localeCompare(b.acctName + b.month) },
            { title: 'What is wrong · how to fix it', key: 'w', render: (_, r) => <><div style={{ fontWeight: 600 }}>{r.text}</div>{r.how && <Typography.Text type="secondary">{r.how}</Typography.Text>}</> },
            { title: 'Money', dataIndex: 'money', width: 120, align: 'right', render: (v: number) => v ? <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{money(v)}</span> : '', sorter: (a, b) => Math.abs(a.money) - Math.abs(b.money) },
            { title: 'Age', dataIndex: 'age', width: 100, sorter: (a, b) => (a.age ?? 0) - (b.age ?? 0), render: (v: number, r) => <Tag color={v > 14 ? 'error' : v > 7 ? 'warning' : 'default'} title={r.since ? 'First seen ' + r.since : ''}>{v ? v + ' days' : 'new'}</Tag> },
            { title: '', key: 'go', width: 200, render: (_, r) => <span style={{ display: 'flex', gap: 6 }}><Button onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)} icon={<ArrowRightOutlined />} iconPosition="end">Open</Button>
              <Button onClick={() => setSeed({ key: r.key, caseId: r.caseId, acct: r.acct, acctName: r.acctName, month: r.month, title: r.text, money: r.money })} type={r.caseId ? 'primary' : 'default'} ghost={!!r.caseId}>{r.caseId ? 'Case' : '+ Case'}</Button></span> },
          ]} />}
      </Card>
      {(board?.cleared?.length ?? 0) > 0 && <Collapse style={{ marginTop: 16 }} items={[{ key: 'c', label: <span><b>Cleared by the small-amount rule</b> <Tag>{board!.cleared!.length}</Tag> together {money(board!.cleared!.reduce((s, x) => s + x.money, 0))} – change the limit in Rules</span>,
        children: <Table size="small" rowKey={(r, i) => r.acct + r.month + i} dataSource={board!.cleared} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 700 }} columns={[
          { title: 'Account · month', key: 'a', render: (_, r) => <>{r.acctName} · {monthName(r.month)}</> }, { title: 'What', dataIndex: 'text' },
          { title: 'Money', dataIndex: 'money', align: 'right', render: (v: number) => money(v) }, { title: 'Rule', dataIndex: 'rule' }]} /> }]} />}
      {(board?.older?.length ?? 0) > 0 && <Collapse style={{ marginTop: 16 }} items={[{ key: 'o', label: <span><b>Older months with costs but no eBay report</b> <Tag>{board!.older!.length}</Tag> not a job – only if you want them audited too</span>,
        children: <Table size="small" rowKey={r => r.acct + r.month} dataSource={board!.older} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 640 }} columns={[
          { title: 'Account', dataIndex: 'acctName', sorter: (a, b) => a.acctName.localeCompare(b.acctName) }, { title: 'Month', dataIndex: 'month', render: monthName, sorter: (a, b) => a.month.localeCompare(b.month) }, { title: 'Missing', dataIndex: 'text' },
          { title: '', key: 'g', width: 140, render: (_, r) => <Button size="small" onClick={() => nav(`/start?acct=${encodeURIComponent(r.acct)}&month=${r.month}`)}>Start audit</Button> }]} /> }]} />}
      <CaseDrawer seed={seed} onClose={() => setSeed(null)} />
    </Page>
  );
}
