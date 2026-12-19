import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Dropdown, Row, Select, Statistic, Table, Tag, Typography, message } from 'antd';
import { CopyOutlined, CheckOutlined } from '@ant-design/icons';
import { useData } from '../engine/data';
import { getPartners, setAgree, money, monthName, type Partners as P, type PLine } from '../engine/bridge';
import { SmartSelect } from '../ui/SmartSelect';
import { Page, copyText } from './common';

// Partners: every person's share per account and month, a statement to send, and "agreed" kept with when and how.
export default function Partners() {
  const { board } = useData(); const [D, setD] = useState<P | null>(null); const [who, setWho] = useState<string>('');
  const load = () => getPartners().then(setD).catch(() => setD({ lines: [], agree: {} }));
  useEffect(() => { load(); }, [board?.at]);
  const people = useMemo(() => [...new Set((D?.lines ?? []).map(l => l.who))].sort(), [D]);
  const me = who || people[0] || '';
  const mine = (D?.lines ?? []).filter(l => l.who === me);
  const months = [...new Set(mine.map(l => l.month))].sort().reverse();
  const agreed = (m: string) => D?.agree[me + '|' + m];
  const text = (m: string) => { const L = mine.filter(l => l.month === m); return `Salam ${me}! Your share for ${monthName(m)}:\n` + L.map(l => `• ${l.acctName}: ${money(l.amt)} (${l.role}${l.how === 'fixed' ? ', fixed' : ' ' + l.v + '%'} of profit ${money(l.profit)}${l.locked ? ', month locked' : ', month still open'})`).join('\n') + `\nTotal: ${money(L.reduce((s, l) => s + l.amt, 0))}. Please reply “agreed” or ask any question.`; };
  const mark = async (m: string, how: string) => { const r = await setAgree(me, m, how); if (r.ok) { message.success(how ? 'Kept: agreed · ' + how : 'Taken back.'); load(); } else message.error((r.why || []).join(' ')); };
  return (
    <Page title="Partners" help="Partners" sub="Each person's share per account and month, a statement to send, and their “agreed” kept with when and how."
      extra={<SmartSelect value={me || undefined} onChange={(v: string) => setWho(v || '')} placeholder="Person" width={220} addable={false} options={people} aria-label="Person" />}>
      {D && !people.length && <Alert type="info" showIcon message="No shares are set yet. Set each account's split (who gets what %) in the classic Accounts › Shares; the people then show here." />}
      {me && <>
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={12} md={8}><Card><Statistic title={<b>Share in the months shown</b>} value={money(mine.reduce((s, l) => s + l.amt, 0))} /></Card></Col>
          <Col xs={12} md={8}><Card><Statistic title={<b>Months agreed</b>} value={`${months.filter(agreed).length} of ${months.length}`} valueStyle={{ color: months.every(agreed) ? '#1c7a44' : '#b26a00' }} /></Card></Col>
          <Col xs={24} md={8}><Card><Statistic title={<b>Accounts</b>} value={new Set(mine.map(l => l.acct)).size} /></Card></Col>
        </Row>
        {months.map(m => { const L = mine.filter(l => l.month === m), a = agreed(m);
          return <Card key={m} style={{ marginBottom: 16 }} title={<span>{monthName(m)} · {money(L.reduce((s, l) => s + l.amt, 0))} {a ? <Tag color="success">agreed · {a.how} · {a.at.slice(0, 10)}</Tag> : <Tag color="warning">waiting</Tag>}</span>}
            extra={<span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Button icon={<CopyOutlined />} onClick={async () => { if (await copyText(text(m))) message.success('Statement copied – paste it in WhatsApp.'); }}>Copy statement</Button>
              {a ? <Button onClick={() => mark(m, '')}>Take back</Button> : <Dropdown menu={{ items: ['WhatsApp', 'Phone call', 'In person', 'E-mail'].map(x => ({ key: x, label: 'Agreed by ' + x })), onClick: e => mark(m, e.key) }}><Button type="primary" icon={<CheckOutlined />}>Mark agreed</Button></Dropdown>}</span>}>
            <Table<PLine> size="small" pagination={false} rowKey={l => l.acct + l.role} dataSource={L} columns={[
              { title: 'Account', dataIndex: 'acctName' }, { title: 'Role', dataIndex: 'role' }, { title: 'Rule', key: 'r', render: (_, l) => l.how === 'fixed' ? `£${l.v} a month` : `${l.v}%${l.how === 'left' ? ' of what is left' : ''}` },
              { title: 'Profit of the account', dataIndex: 'profit', align: 'right', render: money }, { title: 'Share', dataIndex: 'amt', align: 'right', render: (v: number) => <b>{money(v)}</b> },
              { title: 'Month', key: 'l', render: (_, l) => l.locked ? <Tag>locked</Tag> : <Tag color="warning">open – may change</Tag> }]} />
          </Card>; })}
        <Typography.Paragraph type="secondary">A share of an open month can still change. Lock the month first, then send the statement.</Typography.Paragraph>
      </>}
    </Page>
  );
}
