import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Progress, Row, Statistic, Table, Tag, Tooltip, Typography, Result } from 'antd';
import { CheckCircleFilled, CloseCircleFilled, DownloadOutlined, ExportOutlined } from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import { getLedger, getChecklist, getBridge, type Checklist, type Bridge, money, monthName, classicUrl, type Ledger, type LedgerLine } from '../engine/bridge';
import { useData } from '../engine/data';
import { Page, StatusTag } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';
import { HelpDot } from '../ui/guide';
import { Waterfall } from '../ui/Waterfall';

const KIND: Record<string, string> = { sale: 'Sale', fee: 'Fee', refund: 'Refund', cost: 'Cost of goods', payout: 'Payout', hold: 'Held', vat: 'VAT', adj: 'Adjustment', suprefund: 'Supplier refund', ship: 'Shipping', ads: 'Ads' };
const kindName = (k: string) => KIND[k] ?? k.charAt(0).toUpperCase() + k.slice(1);

export default function LedgerPage() {
  const { acct = '', month = '' } = useParams(); const { board } = useData();
  const [G, setG] = useState<Ledger | null | undefined>(undefined); const f = useFilters(['t', 'file']);
  const [CL, setCL] = useState<Checklist | null>(null); const [BR, setBR] = useState<Bridge | null>(null);
  useEffect(() => { setG(undefined); getLedger(acct, month).then(setG).catch(() => setG(null)); getChecklist(acct, month).then(setCL).catch(() => setCL(null)); getBridge(acct, month).then(setBR).catch(() => setBR(null)); }, [acct, month, board?.at]);
  const a = board?.accounts.find(x => x.id === acct); const c = board?.cells.find(x => x.acct === acct && x.month === month);
  const title = `${a?.name ?? acct} · ${month ? monthName(month) : ''}`;
  if (G === null) return <Page title={title} help="Money lines"><Result status="info" title="No money lines for this month yet" subTitle="The main report of this month is not read yet, or the month cannot be audited." extra={<Button type="primary" href={classicUrl(`v=audit&a=${encodeURIComponent(acct)}&m=${month}`)}>Open it in the classic screen</Button>} /></Page>;
  const rows = G?.lines ?? [];
  const get = { t: (l: LedgerLine) => l.t, file: (l: LedgerLine) => l.file || '(no file)' };
  const shown = match(rows, f.state, get, l => [l.order, l.what, l.file, l.tab, l.date].join(' '));
  const sum = (k: string) => rows.filter(l => l.t === k).reduce((s, l) => s + l.amt, 0);
  const csv = () => { const h = 'No,Kind,Amount,Date,Order,What,File,Tab,Row\n' + shown.map(l => [l.n, kindName(l.t), (l.amt / 100).toFixed(2), l.date, l.order, l.what, l.file, l.tab, l.row ?? ''].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const u = URL.createObjectURL(new Blob([h], { type: 'text/csv' })); const x = document.createElement('a'); x.href = u; x.download = `${(a?.name ?? acct).replace(/[^\w\- ]/g, '')} ${month} money lines.csv`; x.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  return (
    <Page title={title} help="Money lines" sub={<>{c && <StatusTag s={c.status} />} Every money line of this month, with the file, tab and row it came from.</>}
      extra={<><Button icon={<DownloadOutlined />} onClick={csv} disabled={!shown.length}>Download CSV</Button><Button icon={<ExportOutlined />} href={classicUrl(`v=audit&a=${encodeURIComponent(acct)}&m=${month}`)}>Full audit (classic)</Button></>}>
      {G === undefined ? <Card loading /> : <>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          {['sale', 'fee', 'refund', 'cost'].map(k => <Col xs={12} md={6} key={k}><Card><Statistic title={<span style={{ fontWeight: 600 }}>{({ sale: 'Sales', fee: 'Fees', refund: 'Refunds', cost: 'Cost of goods' } as Record<string, string>)[k]}</span>} value={money(sum(k))} /></Card></Col>)}
        </Row>
        {CL && <Card style={{ marginBottom: 16 }} title={<span>Close checklist<HelpDot k="Close checklist" /></span>} extra={<Progress percent={CL.pct} size="small" style={{ width: 160, margin: 0 }} />}>
          <Row gutter={[12, 8]}>{CL.steps.map((x, i) => <Col xs={24} md={12} key={x.k}><span style={{ fontSize: 16 }}>{x.ok ? <CheckCircleFilled style={{ color: '#1c7a44' }} /> : <CloseCircleFilled style={{ color: '#b4271f' }} />} <b>{i + 1}. {x.t}</b></span>{!x.ok && x.how ? <div style={{ marginLeft: 22, color: '#5b6877' }}>{x.how}</div> : null}</Col>)}</Row>
        </Card>}
        {BR && <Card style={{ marginBottom: 16 }} title={<span>From profit to money in the bank<HelpDot k="From profit to money in the bank" /></span>} extra={BR.check ? <Tag color="success">adds up</Tag> : <Tag color="error">does not add up</Tag>}><Waterfall b={BR} /></Card>}
        <Card style={{ marginBottom: 16 }} title={<span>Proof checks<HelpDot k="Proof checks" /></span>}>
          {G.ebay && <Card size="small" style={{ marginBottom: 12, borderColor: Math.abs(G.ebay.diff) > 100 ? '#e0a100' : '#1c7a44' }} title="eBay's own view (Seller Hub) – the same rule as your HISAB “According to eBay”">
            <Typography.Paragraph style={{ fontSize: 15, margin: 0 }}>Sales in the Orders report <b>{money(G.ebay.sales)}</b> − selling costs <b>{money(G.ebay.costs)}</b> − cost of goods <b>{money(G.ebay.cogs)}</b> = <b style={{ fontSize: 17 }}>{money(G.ebay.profit)}</b></Typography.Paragraph>
            {Math.abs(G.ebay.diff) > 100 ? <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0' }}>The profit from money paid is {money(G.ebay.profit + G.ebay.diff)}, {money(Math.abs(G.ebay.diff))} {G.ebay.diff > 0 ? 'more' : 'less'}. Why: eBay's view counts every order sold this month; the money view counts what eBay paid this month (sales {money(G.ebay.cashGross)}), takes off refunds {money(G.ebay.refunds)} and claims {money(G.ebay.claims)}, and moves orders paid in another month.</Typography.Paragraph> : <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0' }}>Same as the profit from money paid.</Typography.Paragraph>}
          </Card>}
          {G.ok ? <Alert type="success" showIcon message="Every pound is explained: the lines add up to the audit numbers." /> : <Alert type="error" showIcon message="The lines do not add up to the audit – see the red check." />}
          <Table size="small" style={{ marginTop: 12 }} pagination={false} rowKey="name" dataSource={G.checks} columns={[
            { title: 'Check', dataIndex: 'name' }, { title: 'From the lines', dataIndex: 'got', align: 'right', render: v => money(v ?? 0) },
            { title: 'In the audit', dataIndex: 'want', align: 'right', render: v => money(v ?? 0) },
            { title: '', dataIndex: 'ok', width: 90, render: ok => ok ? <Tag icon={<CheckCircleFilled />} color="success">Same</Tag> : <Tag icon={<CloseCircleFilled />} color="error">Differs</Tag> }]} />
        </Card>
        <Card>
          <FilterBar screen="ledger" f={f} total={rows.length} shown={shown.length} defs={[
            { key: 't', label: 'Kind', options: optionsOf(rows, get.t, kindName) },
            { key: 'file', label: 'File', options: optionsOf(rows, get.file), width: 240 },
          ]} />
          <Table rowKey="n" dataSource={shown} size="middle" pagination={{ pageSize: 50, showSizeChanger: true, pageSizeOptions: [50, 100, 500, 2000] }} scroll={{ x: 1000 }}
            summary={d => <Table.Summary.Row><Table.Summary.Cell index={0} colSpan={2}><b>Total of the rows shown</b></Table.Summary.Cell><Table.Summary.Cell index={2} align="right"><b>{money(d.reduce((s, l) => s + l.amt, 0))}</b></Table.Summary.Cell><Table.Summary.Cell index={3} colSpan={4} /></Table.Summary.Row>}
            columns={[
              { title: '#', dataIndex: 'n', width: 70, sorter: (x, y) => x.n - y.n },
              { title: 'Kind', dataIndex: 't', width: 140, render: t => <Tag style={{ fontSize: 14 }}>{kindName(t)}</Tag> },
              { title: 'Amount', dataIndex: 'amt', width: 130, align: 'right', sorter: (x, y) => x.amt - y.amt, render: v => <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: v < 0 ? '#b4271f' : undefined }}>{money(v)}</span> },
              { title: 'Date', dataIndex: 'date', width: 120, sorter: (x, y) => x.date.localeCompare(y.date) },
              { title: 'Order', dataIndex: 'order', width: 170, render: v => <Typography.Text copyable={!!v}>{v}</Typography.Text> },
              { title: 'What', dataIndex: 'what', ellipsis: true },
              { title: 'From (file · row)', key: 'src', width: 260, ellipsis: { showTitle: false }, render: (_, l) => <Tooltip title={`${l.file}${l.tab ? ' · tab ' + l.tab : ''}${l.row != null ? ' · row ' + l.row : ''}`}><Typography.Text type="secondary">{l.row != null ? <b>row {l.row}</b> : null}{l.row != null ? ' · ' : ''}{l.file}</Typography.Text></Tooltip> },
            ]} />
        </Card></>}
    </Page>
  );
}
