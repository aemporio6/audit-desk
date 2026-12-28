import { Card, Col, Row, Statistic, List, Button, Typography, Space, Progress, Empty, Segmented, Tooltip, Tag } from 'antd';
import { PlayCircleOutlined, ArrowRightOutlined, WarningOutlined, CheckCircleOutlined, FileSearchOutlined, LockOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { useAccounts } from '../engine/conn';
import { BrandLabel } from '../ui/Brand';
import { money, monthName } from '../engine/bridge';
import { Page, StatusTag } from './common';
import { HelpDot } from '../ui/guide';

export default function Today() {
  const { board, all, setAll } = useData(); const accs = useAccounts(); const nav = useNavigate();
  if (!board) return <Page title="Today" help="Today">{null}</Page>;
  const T = board.totals; const closedPct = T.cells ? Math.round((T.locked / T.cells) * 100) : 0;
  const bad = board.todo.filter(x => x.type === 'bad'); const cannot = board.todo.filter(x => x.type === 'cannot');
  // the next jobs, most important first: mistakes, cannot audit, missing files, months ready to lock, things to check
  const jobs: { key: string; icon: JSX.Element; title: string; text: string; btn: string; go: () => void; tone: string }[] = [];
  if (bad.some(x => /no cost/i.test(x.text))) jobs.push({ key: 'fix', icon: <WarningOutlined style={{ color: '#b4271f' }} />, title: 'Let the tool fill missing costs', text: 'Orders without a cost: the tool has the most likely answer for many of them. One tap each, Undo any time.', btn: 'Fix it for me', go: () => nav('/fixes'), tone: 'bad' });
  if (bad.length) jobs.push({ key: 'bad', icon: <WarningOutlined style={{ color: '#b4271f' }} />, title: `Fix ${bad.length} mistake${bad.length > 1 ? 's' : ''}`, text: 'They change the profit. The list says what is wrong and how to fix each one.', btn: 'Open the mistakes', go: () => nav('/todo?type=bad'), tone: 'bad' });
  if (cannot.length) jobs.push({ key: 'cannot', icon: <WarningOutlined style={{ color: '#b4271f' }} />, title: `${cannot.length} month${cannot.length > 1 ? 's' : ''} cannot be audited yet`, text: 'The main report of the month is missing. Ask the VA for it; it is read by itself when it is in Drive.', btn: 'See which', go: () => nav('/todo?type=cannot'), tone: 'bad' });
  if (board.missing.length) jobs.push({ key: 'miss', icon: <FileSearchOutlined style={{ color: '#56657a' }} />, title: `Ask for ${board.missing.length} missing file${board.missing.length > 1 ? 's' : ''}`, text: 'Copy one message for the VAs. Files put in Drive are read by themselves.', btn: 'Open the list', go: () => nav('/missing'), tone: 'grey' });
  if (board.ready.length) jobs.push({ key: 'lock', icon: <LockOutlined style={{ color: '#1d4f91' }} />, title: `Lock ${board.ready.length} clean month${board.ready.length > 1 ? 's' : ''}`, text: 'They have no mistakes. Locking stops their numbers changing silently.', btn: 'See them', go: () => nav('/close'), tone: 'blue' });
  const warn = board.todo.filter(x => x.type === 'warn');
  if (warn.length) jobs.push({ key: 'warn', icon: <WarningOutlined style={{ color: '#b26a00' }} />, title: `Check ${warn.length} thing${warn.length > 1 ? 's' : ''}`, text: 'Not wrong for sure – look and decide. Small amounts clear by themselves (limit on the Rules page).', btn: 'Open the list', go: () => nav('/todo?type=warn'), tone: 'warn' });

  const kpi = (title: string, value: string | number, color: string, to: string, hint: string) => (
    <Col xs={12} md={6}><Card hoverable onClick={() => nav(to)} style={{ height: '100%' }} styles={{ body: { padding: 20 } }}>
      <Statistic title={<span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>} value={value} valueStyle={{ color, fontWeight: 750 }} />
      <Typography.Text type="secondary" style={{ fontSize: 14 }}>{hint}</Typography.Text></Card></Col>);

  return (
    <Page title="Today" help="Today" sub={<>{board.months.length ? (board.months.length > 4 ? `${monthName(board.months.slice().sort()[0])} – ${monthName(board.months.slice().sort().pop()!)}` : board.months.map(monthName).join(', ')) : 'No months yet'} · {accs.length || board.accounts.length} account{(accs.length || board.accounts.length) === 1 ? '' : 's'}, {new Set(board.cells.map(x => x.acct)).size} with audits here · audit engine {board.version}</>}
      extra={<Space wrap><Segmented value={all ? 'all' : 'new'} onChange={v => setAll(v === 'all')} options={[{ value: 'all', label: 'All months' }, { value: 'new', label: 'Last 3 months' }]} aria-label="Which months" /><Button type="primary" size="large" icon={<PlayCircleOutlined />} onClick={() => nav('/start')}>Start audit</Button></Space>}>
      <Row gutter={[16, 16]} data-tour="kpis">
        {kpi('Profit (months shown)', money(T.profit), T.profit < 0 ? '#b4271f' : '#1c7a44', '/board', 'Click for the board')}
        {kpi('Mistakes', bad.length, bad.length ? '#b4271f' : '#1c7a44', '/todo?type=bad', bad.length ? 'Fix first' : 'None')}
        {kpi('To check', T.warn, T.warn ? '#b26a00' : '#1c7a44', '/todo?type=warn', 'Look and decide')}
        {kpi('Files missing', board.missing.length, board.missing.length ? '#56657a' : '#1c7a44', '/missing', 'Ask the VA')}
      </Row>
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card data-tour="next" title={<span>Do this now<HelpDot k="Today" /></span>}>
            {jobs.length ? <List itemLayout="horizontal" dataSource={jobs} renderItem={(j, i) => (
              <List.Item actions={[<Button key="go" type={i === 0 ? 'primary' : 'default'} onClick={j.go} icon={<ArrowRightOutlined />} iconPosition="end">{j.btn}</Button>]}>
                <List.Item.Meta avatar={<span style={{ fontSize: 22 }}>{j.icon}</span>} title={<span style={{ fontSize: 17 }}>{i + 1}. {j.title}</span>} description={<span style={{ fontSize: 15 }}>{j.text}</span>} />
              </List.Item>)} />
              : board.accounts.length ? <Empty image={<CheckCircleOutlined style={{ fontSize: 56, color: '#1c7a44' }} />} description="Nothing to do – everything is clean." />
                : <Empty description={<span style={{ fontSize: 16 }}>No audits yet. Bring this month's files (drop them or paste a Drive link) – the audits appear here by themselves.</span>}><Button type="primary" onClick={() => nav('/start')}>Start audit</Button></Empty>}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="Month close progress">
            <Progress type="dashboard" percent={closedPct} format={p => <span style={{ fontSize: 24, fontWeight: 700 }}>{p}%</span>} />
            <Space direction="vertical" style={{ width: '100%', marginTop: 8 }}>
              <span><StatusTag s="lock" /> {T.locked} locked</span>
              <span><StatusTag s="green" /> {board.ready.length} ready to lock</span>
              <span><StatusTag s="red" /> {board.blocked.length} must be fixed first</span>
            </Space>
            {board.cal && <div style={{ marginTop: 14, borderTop: '1px solid #e3e8ee', paddingTop: 12 }}><Typography.Text strong>Calendar</Typography.Text>
              <div>Files by the {board.cal.files}th · review by the {board.cal.review}th · lock by the {board.cal.lock}th of the next month.</div>
              {board.missing.some(x => x.lateDays) && <Typography.Text type="danger" strong>{board.missing.filter(x => x.lateDays).length} file request{board.missing.filter(x => x.lateDays).length > 1 ? 's are' : ' is'} late.</Typography.Text>}
              {board.ready.some(x => x.lateDays) && <div><Typography.Text type="danger" strong>{board.ready.filter(x => x.lateDays).length} month{board.ready.filter(x => x.lateDays).length > 1 ? 's' : ''} past the lock day.</Typography.Text></div>}
              <div><Button type="link" style={{ padding: 0 }} onClick={() => nav('/rules')}>Change the days</Button></div></div>}
          </Card>
        </Col>
      </Row>
      <AccountsCard />
    </Page>
  );
}

// every account, with its months as coloured chips; an account without files says so and has the button that starts it
const TONE: Record<string, [string, string]> = { green: ['#e3f5ea', '#1c7a44'], amber: ['#fdf1dc', '#8a5200'], red: ['#fde8e6', '#b4271f'], lock: ['#edf1f6', '#56657a'] };
export function MonthChips({ acct, max = 6 }: { acct: string; max?: number }) {
  const { board } = useData(); const nav = useNavigate(); const L = (board?.cells ?? []).filter(x => x.acct === acct).sort((a, b) => b.month.localeCompare(a.month)); if (!L.length) return null;
  return <Space size={4} wrap>{L.slice(0, max).map(x => <Tooltip key={x.month} title={`${money(x.profit)}${x.bad ? ` · ${x.bad} mistakes` : ''}${x.warn ? ` · ${x.warn} to check` : ''}${x.noCost ? ` · ${x.noCost} orders without cost` : ''}${x.locked ? ' · locked' : ''}`}><button onClick={() => nav(`/audit/${encodeURIComponent(acct)}/${x.month}`)} aria-label={`Open ${monthName(x.month)}`} style={{ all: 'unset', cursor: 'pointer', background: TONE[x.status][0], color: TONE[x.status][1], borderRadius: 6, padding: '3px 9px', fontWeight: 650, fontSize: 14 }}>{monthName(x.month)}</button></Tooltip>)}{L.length > max && <Typography.Text type="secondary">+{L.length - max}</Typography.Text>}</Space>;
}
function AccountsCard() {
  const accs = useAccounts(); const { board, all } = useData(); const nav = useNavigate(); const [show, setShow] = useState<'with' | 'none'>('with');
  const has = new Set((board?.cells ?? []).map(x => x.acct)); const L = accs.filter(a => (show === 'with') === has.has(a.id)); const last = (id: string) => (board?.cells ?? []).filter(x => x.acct === id).map(x => x.month).sort().pop() ?? '';
  return <Card data-tour="accounts" style={{ marginTop: 16 }} title={`Accounts (${accs.length})`} extra={<Segmented value={show} onChange={v => setShow(v as 'with' | 'none')} options={[{ value: 'with', label: `With audits (${accs.filter(a => has.has(a.id)).length})` }, { value: 'none', label: `${all ? 'No files yet' : 'Nothing in these months'} (${accs.filter(a => !has.has(a.id)).length})` }]} />}>
    <List dataSource={L.sort((a, b) => last(b.id).localeCompare(last(a.id)) || a.name.localeCompare(b.name))} pagination={L.length > 20 ? { pageSize: 20 } : false} locale={{ emptyText: show === 'with' ? 'No audits in these months.' : 'Every account has audits.' }}
      renderItem={a => <List.Item actions={[<Button key="s" icon={<PlayCircleOutlined />} onClick={() => nav(`/start?acct=${encodeURIComponent(a.id)}`)}>Start audit</Button>]}><div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', minWidth: 0 }}><span style={{ width: 220 }}><b style={{ fontSize: 16 }}><BrandLabel text={a.platform}>{a.name}</BrandLabel></b><div style={{ color: '#5b6877', fontSize: 14 }}>{a.va ? `VA ${a.va}` : 'no VA'}</div></span>{show === 'with' ? <MonthChips acct={a.id} /> : <Tag>{a.months ? `${a.months} older month${a.months === 1 ? '' : 's'} – choose “All months”` : 'No files yet'}</Tag>}</div></List.Item>} />
  </Card>;
}
