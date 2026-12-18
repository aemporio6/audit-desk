import { Button, Card, Table, Typography, message, Tag } from 'antd';
import { CopyOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { useData } from '../engine/data';
import { monthName, type Missing } from '../engine/bridge';
import { Page, copyText } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

const msg = (r: Missing) => `${r.acctName} – ${monthName(r.month)}: please put ${r.need.join(', ')} in the Audit Desk Drive folder.`;
export default function MissingPage() {
  const { board } = useData(); const f = useFilters(['va', 'acct', 'month']);
  const rows = board?.missing ?? [];
  const get = { va: (r: Missing) => r.va || '(no VA)', acct: (r: Missing) => r.acct, month: (r: Missing) => r.month };
  const shown = match(rows, f.state, get, r => [r.acctName, r.va, r.need.join(' ')].join(' '));
  const names = Object.fromEntries(rows.map(r => [r.acct, r.acctName]));
  const cp = async (t: string, n: number) => { if (await copyText(t)) message.success(`Copied ${n} line${n > 1 ? 's' : ''} – paste in WhatsApp.`); else message.warning('Copy is blocked here.'); };
  return (
    <Page title="Files missing" help="Files missing" sub="Files each account still needs. Send the message to the VA; files put in Drive are read by themselves."
      extra={<Button data-tour="copyall" type="primary" icon={<CopyOutlined />} disabled={!shown.length} onClick={() => cp('Salam! Files still needed:\n' + shown.map((r, i) => `${i + 1}. ${msg(r)}`).join('\n'), shown.length)}>Copy message for all</Button>}>
      <Card title="One message per VA" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{[...new Set(shown.map(r => r.va || '(no VA)'))].map(va => { const mine = shown.filter(r => (r.va || '(no VA)') === va); const t = `Salam${va !== '(no VA)' ? ' ' + va : ''}! Files still needed:\n` + mine.map((r, i) => `${i + 1}. ${msg(r)}`).join('\n');
          return <Card key={va} size="small" style={{ minWidth: 240 }} title={<span>{va} <Tag>{mine.length}</Tag>{mine.some(r => r.lateDays) ? <Tag color="error">late</Tag> : null}</span>}>
            <div style={{ display: 'flex', gap: 8 }}><Button icon={<CopyOutlined />} onClick={() => cp(t, mine.length)}>Copy</Button><Button icon={<WhatsAppOutlined />} href={'https://wa.me/?text=' + encodeURIComponent(t)} target="_blank" rel="noopener">WhatsApp</Button></div></Card>; })}</div>
        <Typography.Paragraph type="secondary" style={{ margin: '10px 0 0' }}>WhatsApp opens with the message ready; you choose the person and press send. Nothing is sent by itself.</Typography.Paragraph>
      </Card>
      <Card>
        <FilterBar screen="missing" f={f} total={rows.length} shown={shown.length} defs={[
          { key: 'va', label: 'VA', options: optionsOf(rows, get.va) },
          { key: 'acct', label: 'Account', options: optionsOf(rows, get.acct, v => names[v] ?? v), width: 200 },
          { key: 'month', label: 'Month', options: optionsOf(rows, get.month, monthName) },
        ]} />
        <Table rowKey={r => r.acct + r.month} dataSource={shown} pagination={{ pageSize: 50 }} scroll={{ x: 800 }}
          columns={[
            { title: '#', key: 'n', width: 60, render: (_, __, i) => i + 1 },
            { title: 'Account', dataIndex: 'acctName', sorter: (a, b) => a.acctName.localeCompare(b.acctName), render: v => <Typography.Text strong>{v}</Typography.Text> },
            { title: 'Month', dataIndex: 'month', width: 130, render: monthName, sorter: (a, b) => a.month.localeCompare(b.month) },
            { title: 'VA', dataIndex: 'va', width: 140, render: v => v || <Tag color="warning">no VA</Tag> },
            { title: 'Due', key: 'due', width: 150, sorter: (a, b) => (a.lateDays ?? 0) - (b.lateDays ?? 0), render: (_, r) => r.lateDays ? <Tag color="error" style={{ fontSize: 14 }}>{r.lateDays} days late</Tag> : <Typography.Text type="secondary">{r.due ?? ''}</Typography.Text> },
            { title: 'Files needed', key: 'need', render: (_, r) => r.need.map(x => <Tag key={x} style={{ fontSize: 14, marginBottom: 4 }}>{x}</Tag>) },
            { title: '', key: 'c', width: 150, render: (_, r) => <Button icon={<CopyOutlined />} onClick={() => cp(msg(r), 1)}>Copy message</Button> },
          ]} />
      </Card>
    </Page>
  );
}
