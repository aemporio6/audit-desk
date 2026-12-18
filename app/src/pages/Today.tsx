import { Card, Col, Row, Statistic, List, Button, Typography, Space, Progress, Empty } from 'antd';
import { ArrowRightOutlined, WarningOutlined, CheckCircleOutlined, FileSearchOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { money, monthName } from '../engine/bridge';
import { Page, StatusTag } from './common';
import { HelpDot } from '../ui/guide';

export default function Today() {
  const { board } = useData(); const nav = useNavigate();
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
  if (warn.length) jobs.push({ key: 'warn', icon: <WarningOutlined style={{ color: '#b26a00' }} />, title: `Check ${warn.length} thing${warn.length > 1 ? 's' : ''}`, text: 'Not wrong for sure – look and decide. Small ones can be cleared by a limit (coming next).', btn: 'Open the list', go: () => nav('/todo?type=warn'), tone: 'warn' });

  const kpi = (title: string, value: string | number, color: string, to: string, hint: string) => (
    <Col xs={12} md={6}><Card hoverable onClick={() => nav(to)} style={{ height: '100%' }} styles={{ body: { padding: 20 } }}>
      <Statistic title={<span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>} value={value} valueStyle={{ color, fontWeight: 750 }} />
      <Typography.Text type="secondary" style={{ fontSize: 14 }}>{hint}</Typography.Text></Card></Col>);

  return (
    <Page title="Today" help="Today" sub={<>Months {board.months.map(monthName).join(', ')} · {board.accounts.length} account{board.accounts.length === 1 ? '' : 's'} · numbers from the audit engine {board.version}</>}>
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
                : <Empty description={<span style={{ fontSize: 16 }}>No audits yet. Bring this month's files (drop them or paste a Drive link) – the audits appear here by themselves.</span>}><Button type="primary" onClick={() => nav('/import')}>Bring the files</Button></Empty>}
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
    </Page>
  );
}
