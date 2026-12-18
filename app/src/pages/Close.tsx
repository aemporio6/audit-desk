import { useState } from 'react';
import { Button, Card, Col, List, Modal, Row, Table, Tag, Typography, message, Input } from 'antd';
import { ArrowRightOutlined, LockOutlined, CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { money, monthName, preLock, lockMonth, type Check } from '../engine/bridge';
import { Page, StatusTag } from './common';

type KM = { acct: string; month: string; lateDays?: number };
export default function Close() {
  const { board, reload } = useData(); const nav = useNavigate();
  const [check, setCheck] = useState<{ items: { km: KM; checks: Check[] }[] } | null>(null); const [busy, setBusy] = useState(false); const [note, setNote] = useState('');
  if (!board) return <Page title="Close months" help="Close months">{null}</Page>;
  const cell = new Map(board.cells.map(c => [c.acct + '|' + c.month, c])); const name = Object.fromEntries(board.accounts.map(a => [a.id, a.name]));
  const ask = async (kms: KM[]) => { setBusy(true); const items = []; for (const km of kms) items.push({ km, checks: await preLock(km.acct, km.month) }); setBusy(false); setNote(''); setCheck({ items }); };
  const doLock = async () => { if (!check) return; setBusy(true); let ok = 0; const bad: string[] = [];
    for (const it of check.items.filter(i => i.checks.every(c => c.ok))) { const r = await lockMonth(it.km.acct, it.km.month, note || 'Locked from Close months'); if (r.ok) ok++; else bad.push(`${name[it.km.acct]} ${it.km.month}: ${(r.why || []).join(', ')}`); }
    setBusy(false); setCheck(null); if (ok) message.success(`Locked ${ok} month${ok > 1 ? 's' : ''}.`); if (bad.length) message.error(bad.join(' · ')); reload(); };
  const list = (rows: KM[], s: string, btn: string, lockable = false) => (
    <Table size="middle" rowKey={r => r.acct + r.month} dataSource={rows} pagination={{ pageSize: 10, hideOnSinglePage: true }} locale={{ emptyText: 'None' }}
      columns={[
        { title: 'Account · month', key: 'a', render: (_, r) => <><Typography.Text strong>{name[r.acct] ?? r.acct}</Typography.Text><br /><Typography.Text type="secondary">{monthName(r.month)}</Typography.Text>{r.lateDays ? <Tag color="error" style={{ marginLeft: 6 }}>{r.lateDays} days late</Tag> : null}</> },
        { title: 'Profit', key: 'p', align: 'right', render: (_, r) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(cell.get(r.acct + '|' + r.month)?.profit ?? 0)}</span> },
        { title: '', key: 'g', width: lockable ? 190 : 110, render: (_, r) => <span style={{ display: 'flex', gap: 6 }}>{lockable && <Button size="small" type="primary" icon={<LockOutlined />} onClick={() => ask([r])}>Lock</Button>}<Button size="small" onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)} icon={<ArrowRightOutlined />} iconPosition="end">{btn}</Button></span> },
      ]} title={() => <StatusTag s={s} />} />);
  const okN = check ? check.items.filter(i => i.checks.every(c => c.ok)).length : 0;
  return (
    <Page title="Close months" help="Close months" sub={`Lock clean months so their numbers cannot change silently. Locking is due by the ${board.cal?.lock ?? 10}th of the next month.`}
      extra={<Button type="primary" icon={<LockOutlined />} disabled={!board.ready.length} loading={busy && !check} onClick={() => ask(board.ready)}>Lock all clean ({board.ready.length})</Button>}>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}><Card data-tour="ready" title={`Ready to lock (${board.ready.length})`}>{list(board.ready, 'green', 'Check', true)}</Card></Col>
        <Col xs={24} lg={8}><Card title={`Fix first (${board.blocked.length})`}>{list(board.blocked, 'red', 'Fix')}</Card></Col>
        <Col xs={24} lg={8}><Card title={`Locked (${board.locked.length})`}>{list(board.locked, 'lock', 'Open')}</Card></Col>
      </Row>
      <Modal open={!!check} title="Checks before locking" onCancel={() => setCheck(null)} width={640}
        okText={okN ? `Lock ${okN} month${okN > 1 ? 's' : ''}` : 'Nothing can be locked'} okButtonProps={{ disabled: !okN, loading: busy, icon: <LockOutlined /> }} onOk={doLock}>
        <Typography.Paragraph type="secondary">If you lock: the numbers are kept as they are; a later change shows as “changed after lock”. If you don't: the month stays open and can change when files change.</Typography.Paragraph>
        <List dataSource={check?.items || []} renderItem={it => (
          <List.Item style={{ display: 'block' }}><Typography.Text strong>{name[it.km.acct]} · {monthName(it.km.month)}</Typography.Text>
            {it.checks.map(c => <div key={c.t} style={{ marginTop: 4 }}>{c.ok ? <CheckCircleFilled style={{ color: '#1c7a44' }} /> : <CloseCircleFilled style={{ color: '#b4271f' }} />} {c.t}</div>)}</List.Item>)} />
        <Input.TextArea value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional) – kept with the lock" rows={2} style={{ marginTop: 8 }} />
      </Modal>
    </Page>
  );
}
