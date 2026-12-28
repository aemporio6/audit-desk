import { useEffect, useState } from 'react';
import { Alert, App, Button, Collapse, Drawer, Grid, List, Space, Spin, Switch, Tag, Typography } from 'antd';
import { BulbOutlined, HistoryOutlined, StarFilled } from '@ant-design/icons';
import { call, whyOf, type Ans, type DItem, type Place } from '../engine/bridge';
import { when } from '../engine/conn';
import { DriveBrowser } from './DriveBrowser';

interface Sug { id: string; title: string; folder: boolean; n: number; files: string[]; last: string; owner: string; path: string[] }

// The only door through which a folder gets into the audit: look, tick, press “Add”. Looking reads nothing.
export function AddFolders({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (added: DItem[]) => void }) {
  const phone = Grid.useBreakpoint().md === false; const { message } = App.useApp();
  const [sel, setSel] = useState<DItem[]>([]); const [sug, setSug] = useState<Sug[] | null>(null); const [why, setWhy] = useState(''); const [old, setOld] = useState<Place[]>([]); const [busy, setBusy] = useState(false); const [watch, setWatch] = useState(true);
  useEffect(() => { if (!open) return; setSel([]); setSug(null); setWhy(''); call<{ ok: boolean; why?: string; rows?: Sug[] }>('drvSuggest').then(r => { setSug(r.rows ?? []); setWhy(r.ok ? '' : whyOf(r)); }).catch(() => setSug([])); call<Place[]>('drvPlaces').then(L => setOld(L.filter(p => !p.root).sort((a, b) => b.last.localeCompare(a.last)).slice(0, 12))).catch(() => {}); }, [open]);
  const has = (id: string) => sel.some(x => x.id === id); const flip = (x: DItem) => setSel(has(x.id) ? sel.filter(y => y.id !== x.id) : [...sel, { id: x.id, title: x.title, folder: x.folder }]);
  const add = async () => { setBusy(true); try { const r = await call<Ans>('drvAdd', JSON.stringify(sel), watch); if (!r.ok) { message.error(whyOf(r), 6); return; } if (r.done?.length) message.success(`${r.done.length} added to your audit folders.`); if (r.skip?.length) message.info(`Not added: ${r.skip.join(', ')}`, 7); onDone(sel.filter(x => r.done?.includes(x.title))); onClose(); } finally { setBusy(false); } };
  return <Drawer open={open} onClose={onClose} width={phone ? '100%' : Math.min(1080, window.innerWidth - 60)} title="Add folders to my audit folders" data-add
    footer={<Space wrap><Button type="primary" size="large" icon={<StarFilled />} disabled={!sel.length} loading={busy} onClick={add}>Add {sel.length || ''} to my audit folders</Button><Button size="large" onClick={onClose}>Cancel</Button><span><Switch checked={watch} onChange={setWatch} aria-label="Read by itself after adding" /> Read by itself</span><span>{sel.map(x => <Tag key={x.id} closable onClose={e => { e.preventDefault(); flip(x); }}>{x.title}</Tag>)}</span></Space>}>
    {open && <>
      <Alert type="info" showIcon style={{ marginBottom: 14 }} message="Here you see all of your Google Drive, only to choose from" description="Nothing is read while you look around. Tick the folders that hold audit files and press Add. Everything you do not add stays hidden in the tool and is never opened." />
      <Collapse defaultActiveKey={['s']} style={{ marginBottom: 14 }} items={[
        { key: 's', label: <b><BulbOutlined /> Folders that look like audit folders {sug && <Tag>{sug.length}</Tag>}</b>, children: !sug ? <Spin /> : why ? <Alert type="warning" message={why} /> : <><Typography.Paragraph type="secondary">Found by the names of the files only. No file was opened.</Typography.Paragraph>
          <List size="small" data-sug dataSource={sug} locale={{ emptyText: 'Every folder with files like that is in your list already.' }} pagination={sug.length > 6 ? { pageSize: 6, size: 'small' } : false} renderItem={x => <List.Item actions={[<Button key="a" type={has(x.id) ? 'primary' : 'default'} onClick={() => flip(x)}>{has(x.id) ? '✓ Ticked' : 'Tick'}</Button>]}><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b style={{ fontSize: 16 }}>{x.title}</b> <Tag>{x.n} file{x.n === 1 ? '' : 's'}</Tag><div style={{ color: '#5b6877' }}>{x.path.join(' › ')}{x.path.length ? ' · ' : ''}{x.owner ? `${x.owner} · ` : ''}changed {when(x.last)}</div><div style={{ color: '#5b6877' }}>{x.files.join(', ')}</div></span></List.Item>} /></> },
        ...(old.length ? [{ key: 'o', label: <b><HistoryOutlined /> Opened before <Tag>{old.length}</Tag></b>, children: <Space wrap>{old.map(p => <Button key={p.id} type={has(p.id) ? 'primary' : 'default'} onClick={() => flip({ id: p.id, title: p.title, folder: p.kind !== 'file' })}>{has(p.id) ? '✓ ' : ''}{p.title}</Button>)}</Space> }] : []),
      ]} />
      <DriveBrowser mode="add" sel={sel} onSel={setSel} /></>}
  </Drawer>;
}
