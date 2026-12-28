import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, Button, Card, Col, Drawer, Empty, Grid, List, Progress, Row, Space, Steps, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import { CheckCircleFilled, CloudUploadOutlined, FolderFilled, FolderOpenOutlined, LoadingOutlined, PlayCircleOutlined, RedoOutlined, StopOutlined, WarningFilled, ClockCircleOutlined, CopyOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { call, money, monthName, setPart, whyOf, type Ans, type DItem, type Live, type PastRun, type Place, type Plan, type Run, type RunLine, type RunRow } from '../engine/bridge';
import { basket, useAccounts, useConn, when } from '../engine/conn';
import { useData } from '../engine/data';
import { BrandLabel } from '../ui/Brand';
import { ConnectButton } from '../ui/ConnBar';
import { DriveBrowser } from '../ui/DriveBrowser';
import { AddFolders } from '../ui/AddFolders';
import { SmartSelect } from '../ui/SmartSelect';
import { copyText, Page, StatusTag } from './common';

const months = (() => { const L: string[] = []; const d = new Date(); for (let k = 0; k < 36; k++) { const x = new Date(d.getFullYear(), d.getMonth() - k, 15); L.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); } return L; })();
const LINE: Record<RunLine['st'], JSX.Element> = { wait: <ClockCircleOutlined style={{ color: '#7a8796' }} />, run: <LoadingOutlined style={{ color: '#1d4f91' }} />, done: <CheckCircleFilled style={{ color: '#1c7a44' }} />, bad: <WarningFilled style={{ color: '#b4271f' }} />, skip: <ClockCircleOutlined style={{ color: '#7a8796' }} /> };

// Start audit: 1 whose month, 2 which folder, 3 go. The tool shows what it still needs before you start, what it reads while it works, and the result per account and month.
export default function Start() {
  const { c } = useConn(); const { board, reload } = useData(); const accs = useAccounts(); const nav = useNavigate(); const [q, setQ] = useSearchParams(); const phone = Grid.useBreakpoint().md === false;
  const [acct, setAcct] = useState(q.get('acct') || ''); const [month, setMonth] = useState(q.get('month') || ''); const [items, setItemsRaw] = useState<DItem[]>(basket.get); const [watch, setWatch] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null); const [places, setPlaces] = useState<Place[]>([]); const [past, setPast] = useState<PastRun[]>([]); const [pick, setPick] = useState(false); const [addF, setAddF] = useState(false); const [tick, setTick] = useState(0); const { modal } = App.useApp(); const [tmp, setTmp] = useState<DItem[]>([]);
  const [live, setLive] = useState<Live | null>(null); const [run, setRun] = useState<Run | null>(null); const [busy, setBusy] = useState(false);
  const mine = useRef(''); // the audit this page is waiting for (a small folder can be ready before the first look)
  const setItems = (L: DItem[]) => { setItemsRaw(L); basket.set(L); };
  const names = useMemo(() => Object.fromEntries(accs.map(a => [a.id, a])), [accs]);
  const lists = () => { call<Place[]>('drvPlaces').then(L => setPlaces(L.filter(p => p.root))).catch(() => {}); call<PastRun[]>('audRuns').then(setPast).catch(() => {}); };
  useEffect(() => { lists(); }, [run?.id]);
  useEffect(() => { if (!acct) { setPlan(null); return; } let ok = true; call<Plan | null>('audPlan', acct, month).then(p => { if (ok) setPlan(p); }).catch(() => {}); return () => { ok = false; }; }, [acct, month, run?.id, board?.at]);
  // follow a running audit – also when you come back to this page later
  useEffect(() => { let stop = false; const look = async () => { const x = await call<Live | null>('audLive').catch(() => null); if (stop) return; if (x?.st === 'run') { mine.current = x.id; setLive(x); } else if (mine.current && x?.id === mine.current) { mine.current = ''; await open(x.id); setLive(null); reload(); } else if (!mine.current) setLive(null); }; look(); const t = setInterval(look, 1200); return () => { stop = true; clearInterval(t); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const open = async (id: string) => { const r = await call<Run | null>('audShow', id).catch(() => null); setRun(r); if (r) setQ({ run: r.id }, { replace: true }); };
  useEffect(() => { const id = q.get('run'); if (id && run?.id !== id) open(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async (o?: { items: DItem[]; acct: string; month: string; add?: boolean }) => { const x = o ?? { items, acct, month }; setBusy(true); try { const r = await call<Ans>('audStart', JSON.stringify({ ...x, watch })); if (!r.ok && r.code === 'not_chosen') { modal.confirm({ title: 'This is not one of your audit folders', content: `${whyOf(r)} Add ${(r.items ?? []).length > 1 ? 'them' : 'it'} to your audit folders and start?`, okText: 'Add and start', cancelText: 'Leave it', onOk: () => { start({ ...x, add: true }); } }); return; }
    if (!r.ok) { message.error(whyOf(r), 6); return; } setRun(null); setQ({}, { replace: true }); mine.current = r.id || ''; setLive({ id: r.id || '', st: 'run', msg: 'Starting…', n: 0, total: 0, log: [], items: x.items }); basket.set([]); } finally { setBusy(false); } };
  const fresh = () => { setRun(null); setItems([]); setQ({}, { replace: true }); };
  const add = (x: DItem) => setItems([...items.filter(y => y.id !== x.id), x]); const has = (id: string) => items.some(x => x.id === id);
  const off = !!c && c.web && !c.google.on; const need = plan?.need.filter(n => n.need) ?? []; const allIn = !!month && need.length > 0 && need.every(n => n.done);
  const quick = [...(plan?.src ?? []).map(x => ({ ...x, why: 'Used last time for this account' })), ...(plan?.sug ?? []).map(x => ({ id: x.id, title: x.title, folder: true, why: `${x.n} file${x.n === 1 ? '' : 's'} of this account${x.path ? ` · ${x.path.split('/').filter(Boolean).join(' › ')}` : ''}` })), ...places.filter(p => p.pin || p.root?.on || p.n > 0).sort((a, b) => Number(b.pin) - Number(a.pin) || b.last.localeCompare(a.last)).slice(0, 8).map(p => ({ id: p.id, title: p.title, folder: p.kind !== 'file', why: p.pin ? 'On top of your audit folders' : 'One of your audit folders' }))].filter((x, i, A) => A.findIndex(y => y.id === x.id) === i).slice(0, 10);

  const stage = live ? 2 : run ? 3 : items.length ? 1 : 0;
  return <Page title="Start audit" help="Start audit" sub="Choose the account and month, choose the folder in Google Drive, press Start. Everything else the tool does by itself."
    extra={run && !live ? <Button type="primary" icon={<PlayCircleOutlined />} onClick={fresh}>New audit</Button> : undefined}>
    {!phone && <Steps current={stage} size={phone ? 'small' : 'default'} responsive={false} labelPlacement={phone ? 'vertical' : 'horizontal'} style={{ marginBottom: 20 }} items={[{ title: phone ? 'Who' : 'Account and month' }, { title: phone ? 'Where' : 'Folder' }, { title: 'Reading' }, { title: 'Result' }]} />}

    {live ? <Card title={<span><LoadingOutlined /> Reading {(live.items ?? []).map(x => x.title).slice(0, 3).join(', ')}{(live.items ?? []).length > 3 ? '…' : ''}</span>} extra={<Button danger icon={<StopOutlined />} onClick={async () => { await call('audStop'); message.info('Stopping after this file. What was read is kept.'); }}>Stop</Button>}>
      <Progress percent={live.total ? Math.round(100 * (live.n ?? 0) / live.total) : 2} status="active" format={() => live.total ? `${live.n} of ${live.total}` : ''} />
      <Typography.Paragraph strong style={{ fontSize: 16 }} aria-live="polite">{live.msg}</Typography.Paragraph>
      <Typography.Paragraph type="secondary">You can leave this page. The audit goes on while Audit Desk is open, and the result waits here.</Typography.Paragraph>
      <List size="small" style={{ maxHeight: 420, overflow: 'auto' }} dataSource={live.log ?? []} renderItem={x => <List.Item><Space align="start">{LINE[x.st]}<span><b style={{ overflowWrap: 'anywhere' }}>{x.name}</b><div style={{ color: '#5b6877' }}>{x.msg}</div></span></Space></List.Item>} />
    </Card>
    : run ? <Result run={run} onAgain={() => start({ items: run.items, acct: run.acct, month: run.month })} busy={busy} onPlaced={() => { open(run.id); reload(); }} />
    : <Row gutter={[16, 16]}>
      <Col xs={24} lg={14}>
        <Card title="1 · Whose month?" data-tour="who" style={{ marginBottom: 16 }}>
          <Space wrap size={12} align="start"><div><SmartSelect list="account" value={acct || undefined} onChange={(v: string) => setAcct(v || '')} placeholder="Find it from the files" width={phone ? 'calc(100vw - 80px)' : 300} size="large" options={accs.map(a => ({ value: a.id, label: a.name, text: a.name }))} aria-label="Account" /></div>
            <div><SmartSelect addable={false} value={month || undefined} onChange={(v: string) => setMonth(v || '')} placeholder="Every month in the files" width={phone ? 'calc(100vw - 80px)' : 230} size="large" options={months.map(m => ({ value: m, label: monthName(m) + (plan?.months.includes(m) ? ' · has files' : ''), text: monthName(m) }))} aria-label="Month" /></div></Space>
          <Typography.Paragraph type="secondary" style={{ margin: '10px 0 0' }}>Leave both empty to audit everything in a folder: the seller ID and the dates inside each file decide where it goes.</Typography.Paragraph>
        </Card>
        <Card title="2 · Where are the files?" data-tour="where">
          {off && <Alert type="error" showIcon style={{ marginBottom: 12 }} message="Connect Google first" action={<ConnectButton />} />}
          <Space wrap><Button size="large" type={items.length ? 'default' : 'primary'} icon={<FolderOpenOutlined />} disabled={off} onClick={() => { setTmp(items); setPick(true); }}>Choose in Google Drive</Button><Button size="large" icon={<CloudUploadOutlined />} onClick={() => nav('/import')}>From this computer or phone</Button></Space>
          {items.length > 0 && <div style={{ marginTop: 14 }} data-items>{items.map(x => <Tag key={x.id} closable onClose={e => { e.preventDefault(); setItems(items.filter(y => y.id !== x.id)); }} style={{ fontSize: 15, padding: '5px 10px', marginBottom: 6, whiteSpace: 'normal' }} color="blue">{x.folder ? <FolderFilled /> : null} {x.title}</Tag>)}</div>}
          {quick.length > 0 && <><Typography.Paragraph strong style={{ margin: '16px 0 6px' }}>{acct ? `Likely for ${names[acct]?.name ?? 'this account'}` : 'My audit folders'}</Typography.Paragraph>
            <List size="small" bordered dataSource={quick} renderItem={x => <List.Item actions={[has(x.id) ? <Tag key="c" color="blue">Chosen</Tag> : <Button key="a" size="small" onClick={() => add({ id: x.id, title: x.title, folder: x.folder })}>Choose</Button>]}><span style={{ minWidth: 0 }}><FolderFilled style={{ color: '#d99a1c' }} /> <b>{x.title}</b><div style={{ color: '#5b6877', fontSize: 14, overflowWrap: 'anywhere' }}>{x.why}</div></span></List.Item>} /></>}
          <div style={{ marginTop: 16 }}><Switch checked={watch} onChange={setWatch} aria-label="Keep reading this folder by itself" /> <span style={{ marginLeft: 6 }}>Keep reading this folder by itself after the audit</span></div>
          <Button type="primary" size="large" block style={{ marginTop: 16, height: 'auto', minHeight: 54, whiteSpace: 'normal', fontSize: 19, fontWeight: 700 }} icon={<PlayCircleOutlined />} disabled={!items.length || off || c?.ro} loading={busy} onClick={() => start()}>Start audit{acct ? ` · ${names[acct]?.name ?? ''}` : ''}{month ? ` · ${monthName(month)}` : ''}</Button>
          {!items.length && <Typography.Paragraph type="secondary" style={{ textAlign: 'center', margin: '8px 0 0' }}>Choose a folder or file first.</Typography.Paragraph>}
        </Card>
      </Col>
      <Col xs={24} lg={10}>
        {acct && month ? <Card title={`What ${names[acct]?.name ?? 'the account'} needs for ${monthName(month)}`} style={{ marginBottom: 16 }} data-need>
          {allIn && <Alert type="success" showIcon style={{ marginBottom: 10 }} message="Every needed file is already in the tool" action={<Button type="primary" onClick={() => nav(`/audit/${encodeURIComponent(acct)}/${month}`)}>Open the audit</Button>} />}
          <List size="small" loading={!plan} dataSource={plan?.need ?? []} renderItem={n => <List.Item><Space align="start">{n.done ? <CheckCircleFilled style={{ color: '#1c7a44', fontSize: 18 }} /> : n.need ? <WarningFilled style={{ color: '#b4271f', fontSize: 18 }} /> : <ClockCircleOutlined style={{ color: '#7a8796', fontSize: 18 }} />}<span><Tooltip title={n.how.join(' ')}><b>{n.t}</b></Tooltip> {!n.done && !n.need && <Tag>optional</Tag>}<div style={{ color: '#5b6877', fontSize: 14, overflowWrap: 'anywhere' }}>{n.done ? (n.skipped ? 'Marked as not needed' : n.files.join(', ') || 'In the tool') : n.why}</div></span></Space></List.Item>} />
        </Card>
        : acct && plan && plan.months.length > 0 ? <Card title={`Months of ${names[acct]?.name ?? ''} with files`} style={{ marginBottom: 16 }}><Space wrap>{plan.months.map(m => <Button key={m} onClick={() => setMonth(m)}>{monthName(m)}</Button>)}</Space></Card> : null}
        <Past list={past} onOpen={open} onAgain={r => start({ items: r.items, acct: r.acct, month: r.month })} busy={busy || off || !!c?.ro} />
      </Col>
    </Row>}
    {(live || run) && <div style={{ marginTop: 16 }}><Past list={past} onOpen={open} onAgain={r => start({ items: r.items, acct: r.acct, month: r.month })} busy={busy || off || !!live || !!c?.ro} /></div>}

    <Drawer open={pick} onClose={() => setPick(false)} width={phone ? '100%' : Math.min(1080, window.innerWidth - 60)} title="Choose in my audit folders" footer={<Space wrap><Button type="primary" size="large" disabled={!tmp.length} onClick={() => { setItems(tmp); setPick(false); }}>Use {tmp.length || ''} chosen</Button><Button size="large" onClick={() => setPick(false)}>Cancel</Button><Typography.Text type="secondary">{tmp.map(x => x.title).join(', ').slice(0, 140)}</Typography.Text></Space>}>
      {pick && <DriveBrowser sel={tmp} onSel={setTmp} tick={tick} onAdd={() => setAddF(true)} />}
    </Drawer>
    <AddFolders open={addF} onClose={() => setAddF(false)} onDone={() => { setTick(t => t + 1); lists(); }} />
  </Page>;
}

function Past({ list, onOpen, onAgain, busy }: { list: PastRun[]; onOpen: (id: string) => void; onAgain: (r: PastRun) => void; busy: boolean }) {
  return <Card title="Audits you ran" data-tour="past"><List size="small" dataSource={list} pagination={list.length > 6 ? { pageSize: 6, size: 'small' } : false} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Each audit you start is kept here, so you can open it or run it again." /> }}
    renderItem={r => <List.Item actions={[<Button key="o" size="small" onClick={() => onOpen(r.id)}>Open</Button>, <Button key="a" size="small" icon={<RedoOutlined />} disabled={busy} onClick={() => onAgain(r)}>Again</Button>]}><span style={{ minWidth: 0 }}><b style={{ overflowWrap: 'anywhere' }}>{r.items.map(x => x.title).slice(0, 2).join(', ')}{(r.nItems ?? r.items.length) > 2 ? ` +${(r.nItems ?? r.items.length) - 2}` : ''}</b>
      <div style={{ color: '#5b6877', fontSize: 14 }}>{when(r.at)} · {r.acctName || 'all accounts'}{r.month ? ` · ${monthName(r.month)}` : ''} · {r.files} file{r.files === 1 ? '' : 's'} · {r.nKeys ?? r.keys.length} account-month{(r.nKeys ?? r.keys.length) === 1 ? '' : 's'}{r.st === 'stopped' ? ' · stopped' : r.st === 'error' ? ' · did not finish' : ''}</div></span></List.Item>} /></Card>;
}

function RowCard({ r }: { r: RunRow }) { const nav = useNavigate();
  return <div style={{ borderTop: '1px solid #e3e8ee', padding: '12px 0' }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}><b style={{ fontSize: 17 }}><BrandLabel text={r.platform}>{r.name}</BrandLabel></b>{r.status === 'none' ? <Tag color="error">Cannot audit yet</Tag> : <StatusTag s={r.status} />}</div>
    <div>{monthName(r.month)} · {r.orders} orders{r.sales == null ? '' : ` · sales ${money(r.sales)}`}</div><div>Profit <b>{r.profit == null ? '–' : money(r.profit)}</b>{r.ebay != null && r.profit != null && Math.abs(r.ebay - r.profit) > 100 ? ` · eBay view ${money(r.ebay)}` : ''}</div>
    {r.noCost ? <div style={{ color: '#b4271f' }}>Not final · {r.noCost} no cost</div> : null}{r.missing.length ? <div style={{ color: '#b4271f' }}>Missing: {r.missing.join(', ')}</div> : null}
    <Space style={{ marginTop: 8 }}><Button type="primary" onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)}>Open</Button>{r.noCost ? <Button onClick={() => nav('/fixes')}>Fix costs</Button> : null}</Space></div>; }

function Result({ run, onAgain, busy, onPlaced }: { run: Run; onAgain: () => void; busy: boolean; onPlaced: () => void }) {
  const nav = useNavigate(); const accs = useAccounts(); const phone = Grid.useBreakpoint().md === false; const [log, setLog] = useState(false); const [rest, setRest] = useState(false);
  const mine = run.rows.filter(r => r.mine), other = run.rows.filter(r => !r.mine); const rows = rest || !mine.length ? run.rows : mine; const bad = run.log.filter(x => x.st === 'bad');
  const miss = rows.filter(r => r.missing.length); const total = rows.reduce((s, r) => s + (r.profit ?? 0), 0); const chosen = run.acct || run.month;
  const ask = async () => { const t = 'Please put these files in the Google Drive folder:\n' + miss.map(r => `• ${r.name} – ${monthName(r.month)}: ${r.missing.join(', ')}`).join('\n') + '\nThank you.'; message[(await copyText(t)) ? 'success' : 'error']('Message copied. Paste it in WhatsApp.'); };
  const put = async (x: Run['ask'][number], a: string) => { const r = await setPart(x.fid, x.i, { acct: a }); if (r.ok) { message.success('Placed. The audit is worked out again.'); onPlaced(); } else message.error(whyOf(r)); };
  return <Space direction="vertical" size={16} style={{ width: '100%' }} data-result={run.st}>
    {run.st === 'error' && <Alert type="error" showIcon message="The audit did not finish" description={`${run.err} What was read until then is kept.`} action={<Button type="primary" loading={busy} onClick={onAgain}>Audit again</Button>} />}
    {run.st === 'stopped' && <Alert type="warning" showIcon message="You stopped this audit. What was read is kept." action={<Button loading={busy} onClick={onAgain}>Go on</Button>} />}
    {run.st === 'done' && !run.files && <Alert type="warning" showIcon message="No audit files were found there" description="The folder opened, but there was no report, sheet or statement in it (or only private files, which are never read)." />}
    {chosen && !mine.length && run.files > 0 && <Alert type="warning" showIcon message="The files are not for the account and month you chose" description={`They belong to: ${other.slice(0, 6).map(r => `${r.name} ${monthName(r.month)}`).join(', ')}${other.length > 6 ? '…' : ''}${!other.length ? 'no account yet – choose it below' : ''}.`} />}
    <Card title={<span>Result · {run.items.map(x => x.title).slice(0, 2).join(', ')}{run.items.length > 2 ? ` +${run.items.length - 2}` : ''}</span>} extra={<Space wrap><Button icon={<RedoOutlined />} loading={busy} onClick={onAgain}>Audit again</Button></Space>}>
      <Space wrap size={24} style={{ marginBottom: 14, fontSize: 16 }}><span><b>{run.files}</b> file{run.files === 1 ? '' : 's'} read</span><span><b>{rows.length}</b> account-month{rows.length === 1 ? '' : 's'}</span><span>Profit <b>{money(total)}</b></span><span style={{ color: bad.length ? '#b4271f' : undefined }}><b>{bad.length}</b> could not be read</span><span>{when(run.at)}{run.ms ? ` · took ${run.ms < 90000 ? (run.ms < 1500 ? '1 second' : Math.round(run.ms / 1000) + ' seconds') : Math.round(run.ms / 60000) + ' minutes'}` : ''}</span></Space>
      {phone ? <List dataSource={rows} pagination={rows.length > 15 ? { pageSize: 15, size: 'small' } : false} rowKey={r => r.acct + r.month} renderItem={r => <RowCard r={r} />} /> : <Table<RunRow> rowKey={r => r.acct + r.month} dataSource={rows} pagination={rows.length > 25 ? { pageSize: 25 } : false} size="middle" scroll={{ x: 980 }}
        columns={[
          { title: 'Account', key: 'a', fixed: 'left', width: 190, sorter: (x, y) => x.name.localeCompare(y.name), render: (_, r) => <b><BrandLabel text={r.platform}>{r.name}</BrandLabel></b> },
          { title: 'Month', key: 'm', width: 110, sorter: (x, y) => x.month.localeCompare(y.month), render: (_, r) => monthName(r.month) },
          { title: 'Status', key: 's', width: 130, render: (_, r) => r.status === 'none' ? <Tag color="error">Cannot audit yet</Tag> : <StatusTag s={r.status} /> },
          { title: 'Orders', dataIndex: 'orders', width: 90, align: 'right' }, { title: 'Sales', key: 'sa', width: 120, align: 'right', render: (_, r) => r.sales == null ? '–' : money(r.sales) },
          { title: 'Profit', key: 'p', width: 170, align: 'right', render: (_, r) => r.profit == null ? '–' : <span><b>{money(r.profit)}</b>{r.ebay != null && Math.abs(r.ebay - r.profit) > 100 && <div style={{ fontSize: 13, color: '#0b4f8a' }}>eBay view {money(r.ebay)}</div>}{r.noCost ? <div style={{ fontSize: 13, color: '#b4271f' }}>Not final · {r.noCost} no cost</div> : null}</span> },
          { title: 'Still missing', key: 'x', render: (_, r) => r.missing.length ? <span style={{ color: '#b4271f' }}>{r.missing.join(', ')}</span> : <span style={{ color: '#1c7a44' }}>Nothing</span> },
          { title: '', key: 'o', width: 190, fixed: 'right', render: (_, r) => <Space>{r.noCost ? <Button onClick={() => nav('/fixes')}>Fix costs</Button> : null}<Button type="primary" onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)}>Open</Button></Space> },
        ]} />}
      <Space wrap style={{ marginTop: 12 }}>{miss.length > 0 && <Button icon={<CopyOutlined />} onClick={ask}>Copy the request for missing files</Button>}{chosen && mine.length > 0 && other.length > 0 && <Button type="link" onClick={() => setRest(!rest)}>{rest ? 'Only what I chose' : `Show ${other.length} other account-month${other.length === 1 ? '' : 's'} in these files`}</Button>}{run.log.length > 0 && <Button type="link" onClick={() => setLog(!log)}>{log ? 'Hide' : 'Show'} what happened with each file</Button>}</Space>
      {(log || bad.length > 0) && <List size="small" style={{ marginTop: 10, maxHeight: 380, overflow: 'auto' }} dataSource={log ? run.log : bad} renderItem={x => <List.Item><Space align="start">{LINE[x.st]}<span><b style={{ overflowWrap: 'anywhere' }}>{x.name}</b><div style={{ color: '#5b6877' }}>{x.msg}</div></span></Space></List.Item>} />}
    </Card>
    {run.nAsk > 0 && <Card title={`${run.nAsk} tab${run.nAsk === 1 ? '' : 's'} need you: whose is it?`}><List dataSource={run.ask} pagination={run.ask.length > 8 ? { pageSize: 8 } : false} renderItem={x => <List.Item actions={[<SmartSelect key="s" list="account" width={230} placeholder="Choose the account" options={accs.map(a => ({ value: a.id, label: a.name, text: a.name }))} onChange={(v: string) => { if (v) put(x, v); }} aria-label={`Account of ${x.file}`} />]}><List.Item.Meta title={<span style={{ overflowWrap: 'anywhere' }}>{x.file}{x.sheet && x.sheet !== x.file ? ` · ${x.sheet}` : ''}</span>} description={`${x.label}${x.month ? ` · ${monthName(x.month)}` : ''}. The choice is remembered.`} /></List.Item>} /></Card>}
  </Space>;
}
