import { useEffect, useState } from 'react';
import { Badge, Button, Card, Empty, Grid, List, Popconfirm, Space, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import { CloudOutlined, DeleteOutlined, FileOutlined, FolderFilled, PlayCircleOutlined, PushpinFilled, PushpinOutlined, ReloadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { call, whyOf, type Ans, type DItem, type Place } from '../engine/bridge';
import { ago, basket, useConn, when } from '../engine/conn';
import { DriveBrowser, type At } from '../ui/DriveBrowser';
import { Page } from './common';

// Google Drive inside the tool. What you open once is remembered here for ever (on every device); any folder can be audited again with one click.
export default function Drive() {
  const { c } = useConn(); const nav = useNavigate(); const phone = Grid.useBreakpoint().md === false;
  const [P, setP] = useState<Place[] | null>(null); const [sel, setSel] = useState<DItem[]>(basket.get); const [open, setOpen] = useState<At | null>(null); const [wait, setWait] = useState('');
  const load = () => call<Place[]>('drvPlaces').then(setP).catch(() => setP([]));
  useEffect(() => { load(); }, [c?.drive.last, c?.drive.busy, c?.google.on]);
  const pick = (L: DItem[]) => { setSel(L); basket.set(L); };
  const start = (L: DItem[]) => { basket.set(L); nav('/start'); };
  const say = (r: Ans, ok: string) => { if (r.ok) message.success(ok); else message.error(whyOf(r)); load(); };
  const watch = async (p: { id: string; title: string; kind?: string }, on: boolean) => { setWait(p.id); say(await call<Ans>('drvWatch', p.id, p.title, on, p.kind ?? 'folder'), on ? `“${p.title}” is read by itself from now on.` : `“${p.title}” is left alone. What was already read stays in the audit.`); setWait(''); };
  const show = (p: Place) => { if (p.kind === 'file') { window.open(`https://drive.google.com/file/d/${p.id}/view`, '_blank', 'noopener'); return; } const r = p.path[0]?.id; const root = r === 'shared' || r === 'drives' || r === 'mine' ? r : p.kind === 'drive' ? 'drives' : 'shared'; setOpen({ root, path: [...p.path.filter(x => !['mine', 'shared', 'drives'].includes(x.id)), { id: p.id, title: p.title }] }); setTimeout(() => document.getElementById('browser')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };
  const rank = (p: Place) => (p.pin ? 0 : p.root?.on ? 1 : 2); const list = (P ?? []).slice().sort((a, b) => rank(a) - rank(b) || String(b.last).localeCompare(String(a.last)));
  return <Page title="Google Drive" help="Google Drive" sub="Open any drive or folder here, choose what to audit, and press Start audit. Folders you opened stay in the list."
    extra={<Button icon={<ReloadOutlined spin={!!c?.drive.busy} />} disabled={!c?.google.on || c?.drive.busy || c?.ro} onClick={async () => say(await call<Ans>('checkNow'), 'Checking your folders now.')}>Check my folders now</Button>}>
    <Card style={{ marginBottom: 16 }} data-tour="places" title={<span>Your folders {P && <Badge count={list.length} showZero color="#1d4f91" style={{ marginLeft: 6 }} />}</span>} extra={c?.drive.last ? <Typography.Text type="secondary">Checked {ago(c.drive.last)}</Typography.Text> : null}>
      {phone ? <List<Place> loading={!P} dataSource={list} rowKey="id" pagination={list.length > 8 ? { pageSize: 8, size: 'small' } : false} locale={{ emptyText: <Empty description="Nothing yet. Open a folder below – it is remembered here." /> }} renderItem={p => <div style={{ borderTop: '1px solid #e3e8ee', padding: '12px 0' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'start' }}><span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}><a onClick={() => show(p)} style={{ fontWeight: 650, fontSize: 17 }}>{p.kind === 'drive' ? <CloudOutlined /> : p.kind === 'file' ? <FileOutlined /> : <FolderFilled style={{ color: '#d99a1c' }} />} {p.title}</a>{p.path.length > 0 && <div style={{ color: '#5b6877', fontSize: 14 }}>{p.path.map(x => x.title).join(' › ')}</div>}{p.root?.bad && <div style={{ color: '#b4271f', fontWeight: 600 }}>Google does not open it. Ask for access.</div>}</span>
          <Button type="text" aria-label={`${p.pin ? 'Unpin' : 'Pin'} ${p.title}`} icon={p.pin ? <PushpinFilled style={{ color: '#d99a1c' }} /> : <PushpinOutlined />} onClick={async () => { await call('drvPin', p.id, !p.pin); load(); }} /></div>
        <div style={{ margin: '8px 0' }}><Switch checked={!!p.root?.on} loading={wait === p.id} disabled={c?.ro} onChange={v => watch(p, v)} aria-label={`Read ${p.title} by itself`} /> Reads by itself{p.root?.on && p.root.lastRead ? ` · ${p.root.count} files · ${ago(p.root.lastRead)}` : ''}</div>
        <Button type="primary" icon={<PlayCircleOutlined />} onClick={() => start([{ id: p.id, title: p.title, folder: p.kind !== 'file' }])}>Start audit</Button></div>} />
      : <Table<Place> rowKey="id" size="middle" loading={!P} dataSource={list} pagination={list.length > 10 ? { pageSize: 10, showSizeChanger: true } : false} scroll={{ x: 900 }}
        locale={{ emptyText: <Empty description="Nothing yet. Open a folder below – it is remembered here." /> }}
        columns={[
          { title: '', key: 'pin', width: 48, render: (_, p) => <Tooltip title={p.pin ? 'Always on top. Click to let go.' : 'Keep on top'}><Button type="text" aria-label={`${p.pin ? 'Unpin' : 'Pin'} ${p.title}`} icon={p.pin ? <PushpinFilled style={{ color: '#d99a1c' }} /> : <PushpinOutlined />} onClick={async () => { await call('drvPin', p.id, !p.pin); load(); }} /></Tooltip> },
          { title: 'Folder or file', key: 't', sorter: (a, b) => a.title.localeCompare(b.title), render: (_, p) => <Space align="start"><span style={{ fontSize: 18 }}>{p.kind === 'drive' ? <CloudOutlined style={{ color: '#1d4f91' }} /> : p.kind === 'file' ? <FileOutlined /> : <FolderFilled style={{ color: '#d99a1c' }} />}</span><span><a onClick={() => show(p)} style={{ fontWeight: 650, fontSize: 16 }}>{p.title}</a>{p.path.length > 0 && <div style={{ color: '#5b6877', fontSize: 14 }}>{p.path.map(x => x.title).join(' › ')}</div>}{p.root?.bad && <div style={{ color: '#b4271f', fontWeight: 600 }}>Google does not open it. Ask for access{c?.google.email ? ` for ${c.google.email}` : ''}.</div>}</span></Space> },
          { title: 'Reads by itself', key: 'w', width: 190, sorter: (a, b) => Number(!!b.root?.on) - Number(!!a.root?.on), render: (_, p) => <span><Switch checked={!!p.root?.on} loading={wait === p.id} disabled={c?.ro} onChange={v => watch(p, v)} aria-label={`Read ${p.title} by itself`} />{p.root?.on ? <div style={{ fontSize: 14, color: '#5b6877' }}>{p.root.lastRead ? `${p.root.count} file${p.root.count === 1 ? '' : 's'} · ${ago(p.root.lastRead)}` : 'not looked at yet'}</div> : null}</span> },
          { title: 'New files', key: 'n', width: 150, sorter: (a, b) => String(a.root?.lastNew ?? '').localeCompare(String(b.root?.lastNew ?? '')), render: (_, p) => p.root?.lastNew ? <Tooltip title={`${p.root.newTotal} read so far`}><span>{when(p.root.lastNew)}</span></Tooltip> : <Typography.Text type="secondary">–</Typography.Text> },
          { title: 'Opened', key: 'l', width: 140, sorter: (a, b) => a.last.localeCompare(b.last), render: (_, p) => p.last ? ago(p.last) : '' },
          { title: '', key: 'a', width: 210, fixed: 'right', render: (_, p) => <Space><Button type="primary" icon={<PlayCircleOutlined />} onClick={() => start([{ id: p.id, title: p.title, folder: p.kind !== 'file' }])}>Start audit</Button>{!p.root?.on && <Popconfirm title="Take it off this list?" description="Nothing in Google Drive or in the audit is touched." okText="Take off" onConfirm={async () => { await call('drvForget', p.id); load(); }}><Button type="text" aria-label={`Take ${p.title} off the list`} icon={<DeleteOutlined />} /></Popconfirm>}</Space> },
        ]} />}
    </Card>
    <Card id="browser" title="Look in Google Drive"><DriveBrowser sel={sel} onSel={pick} open={open} onAt={() => setTimeout(load, 400)} /></Card>
    {sel.length > 0 && <div role="status" data-basket style={{ position: 'sticky', bottom: 62, zIndex: 14, marginTop: 12, background: '#173f78', color: '#fff', borderRadius: 12, padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', boxShadow: '0 6px 20px rgba(20,32,46,.25)' }}>
      <b style={{ fontSize: 16 }}>{sel.length} chosen</b><span style={{ flex: 1, minWidth: 160, display: 'flex', gap: 4, flexWrap: 'wrap', maxHeight: 76, overflow: 'auto' }}>{sel.map(x => <Tag key={x.id} closable onClose={e => { e.preventDefault(); pick(sel.filter(y => y.id !== x.id)); }} style={{ fontSize: 14, marginInlineEnd: 0, whiteSpace: 'normal' }}>{x.title}</Tag>)}</span>
      <Button onClick={() => pick([])}>Clear</Button><Button type="primary" style={{ background: '#f5a524', color: '#14202e', fontWeight: 700 }} icon={<PlayCircleOutlined />} onClick={() => start(sel)}>Start audit</Button></div>}
  </Page>;
}
