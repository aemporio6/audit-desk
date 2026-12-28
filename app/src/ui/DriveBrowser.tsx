import { useEffect, useRef, useState } from 'react';
import { Alert, Breadcrumb, Button, Empty, Grid, Input, Segmented, Select, Space, Table, Tag, Tooltip, Typography } from 'antd';
import { CloudOutlined, ExportOutlined, FileExcelOutlined, FileImageOutlined, FileOutlined, FilePdfOutlined, FolderFilled, HomeOutlined, TeamOutlined, ReloadOutlined } from '@ant-design/icons';
import { call, type Crumb, type DItem, type DList, type DRow } from '../engine/bridge';
import { useConn, when } from '../engine/conn';
import { ConnectButton } from './ConnBar';

// Your whole Google Drive inside the tool: My Drive, everything shared with you, shared drives, and one box to search all of it or paste a link.
type Root = 'mine' | 'shared' | 'drives';
const ROOT: Record<Root, string> = { mine: 'My Drive', shared: 'Shared with me', drives: 'Shared drives' };
export interface At { root: Root; path: Crumb[] }
const KEY = 'ad4-drive-at';
const lastAt = (): At => { try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x && x.root in ROOT && Array.isArray(x.path)) return x; } catch { /* fresh start */ } return { root: 'mine', path: [] }; };
const isLink = (s: string) => /(?:drive|docs)\.google\.com\//.test(s);
export const sizeText = (n: number) => !n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const icon = (r: DRow) => r.folder ? (r.id === r.drive ? <CloudOutlined style={{ color: '#1d4f91' }} /> : <FolderFilled style={{ color: '#d99a1c' }} />) : /sheet|excel|csv/.test(r.mime) ? <FileExcelOutlined style={{ color: '#1c7a44' }} /> : /pdf/.test(r.mime) ? <FilePdfOutlined style={{ color: '#b4271f' }} /> : /image/.test(r.mime) ? <FileImageOutlined style={{ color: '#6b4fa0' }} /> : <FileOutlined />;
const STATE: Record<string, { l: string; c: string; tip: string }> = {
  read: { l: 'In the audit', c: 'success', tip: 'Read and counted. It is read again by itself when it changes.' }, changed: { l: 'Changed since', c: 'warning', tip: 'It changed in Google Drive after it was read. Audit it again to use the new numbers.' },
  new: { l: 'Not read yet', c: 'processing', tip: 'The tool has not read this file.' }, private: { l: 'Private – not read', c: 'default', tip: 'Its name says logins, passwords, card or bank details. Such files are never read.' }, skip: { l: 'Nothing to read', c: 'default', tip: 'A form, map or drawing. There is nothing to audit in it.' } };

export function DriveBrowser({ sel, onSel, open, onAt }: { sel: DItem[]; onSel: (s: DItem[]) => void; open?: At | null; onAt?: (a: At) => void }) {
  const { c } = useConn(); const phone = Grid.useBreakpoint().md === false;
  const [at, setAt] = useState<At>(() => open ?? lastAt()); const [rows, setRows] = useState<DRow[]>([]); const [next, setNext] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [part, setPart] = useState(false);
  const [text, setText] = useState(''); const [found, setFound] = useState(''); const [order, setOrder] = useState('folder,name_natural'); const turn = useRef(0);
  const on = !!c?.google.on; const here = at.path[at.path.length - 1];
  const go = (a: At) => { setFound(''); setText(''); setAt(a); try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* fine */ } onAt?.(a); const p = a.path[a.path.length - 1]; if (p) call('drvSee', JSON.stringify({ id: p.id, title: p.title, kind: a.root === 'drives' && a.path.length === 1 ? 'drive' : 'folder', path: [{ id: a.root, title: ROOT[a.root] }, ...a.path.slice(0, -1)] })).catch(() => {}); };
  const load = async (page = '') => { const t = ++turn.current; setBusy(true); setErr(''); if (!page) setRows([]);
    try { const r = found ? await call<DList>('drvFind', found, page) : await call<DList>('drvList', here ? 'folder' : at.root, here?.id ?? '', page, order); if (t !== turn.current) return;
      if (!r.ok) { setErr(r.why || 'Could not open it.'); setNext(''); } else { setRows(x => page ? [...x, ...(r.rows ?? []).filter(y => !x.some(z => z.id === y.id))] : r.rows ?? []); setNext(r.next || ''); setPart(!!r.part); } }
    catch (e) { if (t === turn.current) setErr(String((e as Error).message || e)); } finally { if (t === turn.current) setBusy(false); } };
  useEffect(() => { if (on) load(); }, [on, at, found, order]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) go(open); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const jump = async (id: string, row?: DRow) => { setBusy(true); const r = await call<{ ok: boolean; why?: string; me?: DRow; path?: Crumb[] }>('drvPath', id).catch(e => ({ ok: false, why: String(e.message || e) } as { ok: boolean; why?: string; me?: DRow; path?: Crumb[] })); setBusy(false);
    if (!r.ok || !r.me) { setErr(r.why || 'Not found'); return; } const p = r.path ?? []; const root: Root = r.me.drive ? 'drives' : r.me.owner === 'me' ? 'mine' : 'shared'; const inside = root === 'mine' && p.length > 1 ? p.slice(1) : p;
    if (r.me.folder) go({ root, path: inside.length ? inside : [{ id: r.me.id, title: r.me.title }] }); else { if (inside.length > 1) go({ root, path: inside.slice(0, -1) }); else { setRows([r.me]); setFound(''); } pick([...sel.filter(x => x.id !== r.me!.id), { id: r.me.id, title: r.me.title, folder: false }]); } void row; };
  const search = (v: string) => { const s = v.trim(); setErr(''); if (!s) { setFound(''); return; } if (isLink(s)) { setText(''); jump(s); return; } setFound(s); };
  const pick = (L: DItem[]) => onSel(L);
  const enter = (r: DRow) => { if (found) { jump(r.id, r); return; } go({ root: at.root, path: [...at.path, { id: r.id, title: r.title }] }); };
  const chosen = new Set(sel.map(x => x.id)); const can = (r: DRow) => r.state !== 'private' && r.state !== 'skip';
  if (c && !on) return <Empty description={<span style={{ fontSize: 16 }}>Connect Google once to see your drives here.</span>}><ConnectButton size="large" /></Empty>;
  return <div data-tour="browser">
    <Space wrap style={{ marginBottom: 12, width: '100%' }}>
      <Segmented value={found ? '' : at.root} onChange={v => go({ root: v as Root, path: [] })} options={[{ value: 'mine', label: 'My Drive', icon: phone ? undefined : <HomeOutlined /> }, { value: 'shared', label: phone ? 'Shared' : 'Shared with me', title: 'Shared with me', icon: phone ? undefined : <TeamOutlined /> }, { value: 'drives', label: phone ? 'Drives' : 'Shared drives', title: 'Shared drives', icon: phone ? undefined : <CloudOutlined /> }]} aria-label="Where to look" />
      <Input.Search allowClear value={text} onChange={e => { setText(e.target.value); if (!e.target.value) setFound(''); }} onSearch={search} enterButton placeholder="Search all drives, or paste a Drive link" aria-label="Search Google Drive" style={{ width: phone ? 'calc(100vw - 80px)' : 380 }} />
      <Select value={order} onChange={setOrder} style={{ width: 170 }} aria-label="Sort" options={[{ value: 'folder,name_natural', label: 'By name' }, { value: 'folder,modifiedTime desc', label: 'Newest first' }]} disabled={!!found} />
      <Tooltip title="Look again"><Button aria-label="Look again" icon={<ReloadOutlined />} onClick={() => load()} /></Tooltip>
    </Space>
    <Breadcrumb style={{ marginBottom: 10, fontSize: 16 }} items={found ? [{ title: <a onClick={() => setFound('')}>{ROOT[at.root]}</a> }, { title: `Search: ${found}` }] : [{ title: at.path.length ? <a onClick={() => go({ root: at.root, path: [] })}>{ROOT[at.root]}</a> : <b>{ROOT[at.root]}</b> }, ...at.path.map((p, i) => ({ title: i === at.path.length - 1 ? <b>{p.title}</b> : <a onClick={() => go({ root: at.root, path: at.path.slice(0, i + 1) })}>{p.title}</a> }))]} />
    {err && <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={err} action={<Button size="small" onClick={() => load()}>Try again</Button>} />}
    {part && <Alert type="info" showIcon style={{ marginBottom: 10 }} message="Google did not search every drive. Open the drive or folder itself if something is missing." />}
    {here && !found && <div style={{ marginBottom: 10 }}><Button onClick={() => pick(chosen.has(here.id) ? sel.filter(x => x.id !== here.id) : [...sel, { id: here.id, title: here.title, folder: true }])} type={chosen.has(here.id) ? 'default' : 'primary'} ghost={!chosen.has(here.id)}>{chosen.has(here.id) ? `✓ Whole folder “${here.title}” chosen` : `Choose this whole folder “${here.title}”`}</Button></div>}
    <Table<DRow> rowKey="id" size="middle" loading={busy} dataSource={rows} pagination={false} tableLayout={phone ? 'fixed' : undefined} scroll={{ y: rows.length > 12 ? 520 : undefined }} locale={{ emptyText: busy ? ' ' : found ? 'Nothing with this name in any drive you can open.' : at.root === 'drives' && !here ? 'No shared drives for this Google account.' : 'This folder is empty.' }}
      rowSelection={{ preserveSelectedRowKeys: true, selectedRowKeys: sel.map(x => x.id), getCheckboxProps: r => ({ disabled: !can(r), 'aria-label': `Choose ${r.title}` } as object), onSelect: (r, yes) => pick(yes ? [...sel.filter(x => x.id !== r.id), { id: r.id, title: r.title, folder: r.folder }] : sel.filter(x => x.id !== r.id)), onSelectAll: (yes, _s, ch) => { const ids = new Set(ch.map(x => x.id)); const rest = sel.filter(x => !ids.has(x.id)); pick(yes ? [...rest, ...ch.filter(can).map(x => ({ id: x.id, title: x.title, folder: x.folder }))] : rest); } }}
      columns={[
        { title: 'Name', key: 't', sorter: found ? (a, b) => a.title.localeCompare(b.title) : undefined, render: (_, r) => <Space size={8} align="start"><span style={{ fontSize: 18 }}>{icon(r)}</span><span style={{ overflowWrap: 'anywhere' }}>{r.folder ? <a onClick={() => enter(r)} style={{ fontWeight: 650, fontSize: 16 }}>{r.title}</a> : <span style={{ fontSize: 16 }}>{r.title}</span>}{r.shortcut && <Tag style={{ marginLeft: 6 }}>shortcut</Tag>}{r.use && <div style={{ color: '#1c7a44', fontSize: 14 }}>{r.use}</div>}{phone && r.state && <div><Tag color={STATE[r.state].c} style={{ fontSize: 14, whiteSpace: 'normal' }}>{STATE[r.state].l}</Tag></div>}</span></Space> },
        ...(phone ? [] : [{ title: 'In the tool', key: 's', width: 150, render: (_: unknown, r: DRow) => r.state ? <Tooltip title={STATE[r.state].tip}><Tag color={STATE[r.state].c} style={{ fontSize: 14 }}>{STATE[r.state].l}</Tag></Tooltip> : null }, { title: 'Changed', key: 'm', width: 150, sorter: found ? (a: DRow, b: DRow) => a.modified.localeCompare(b.modified) : undefined, render: (_: unknown, r: DRow) => when(r.modified) }, { title: 'Owner', key: 'o', width: 170, render: (_: unknown, r: DRow) => <Tooltip title={r.ownerMail}>{r.owner}</Tooltip> }, { title: 'Size', key: 'z', width: 90, align: 'right' as const, render: (_: unknown, r: DRow) => sizeText(r.size) }]),
        { title: '', key: 'x', width: 56, render: (_, r) => <Tooltip title="Open in Google Drive"><Button type="text" aria-label={`Open ${r.title} in Google Drive`} icon={<ExportOutlined />} href={r.url || `https://drive.google.com/drive/folders/${r.id}`} target="_blank" rel="noopener" /></Tooltip> },
      ]} />
    {next && <Button block style={{ marginTop: 10 }} loading={busy} onClick={() => load(next)}>Show more</Button>}
    {c?.google.email && <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>You see everything <Typography.Text copyable>{c.google.email}</Typography.Text> can open. Is a folder missing? Share it with this address in Google Drive (view is enough) and it appears under “Shared with me”. The tool only reads; it never changes, moves or deletes your files.</Typography.Paragraph>}
  </div>;
}
