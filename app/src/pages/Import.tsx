import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Col, Input, List, Popconfirm, Progress, Row, Select, Space, Switch, Table, Tabs, Tag, Tooltip, Typography, Upload, message } from 'antd';
import { InboxOutlined, FolderOpenOutlined, LinkOutlined, CheckCircleFilled, WarningFilled, InfoCircleFilled, DeleteOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { AddRow } from '../ui/AddNew';
import { importFile, importLinks, getFiles, setPart, removeFile, monthName, type FilesData, type FileRec, type FilePart, type ImportResult } from '../engine/bridge';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';
import { SmartSelect } from '../ui/SmartSelect';
import { BrandLabel } from '../ui/Brand';
import { MapDrawer } from '../ui/MapDrawer';

// The importer: takes ANY file – Excel, CSV, Google Sheets, PDF, Word, pictures and screenshots, zip, saved e-mails, JSON –
// reads every tab and every row, says what each part is and where it went, and leaves every decision with you.
const STATE: Record<FilePart['state'], { l: string; c: string; tip: string }> = {
  used: { l: 'Used', c: 'success', tip: 'Read and counted in the audit of its account and month.' },
  check: { l: 'Please check', c: 'warning', tip: 'Placed by a good guess (name or month). Check the account and month, then press OK.' },
  aside: { l: 'Kept aside', c: 'warning', tip: 'The layout is new. Nothing is lost: map its columns once and the tool remembers it.' },
  waiting: { l: 'Waiting', c: 'processing', tip: 'Waiting for its account – choose one.' },
  not_needed: { l: 'Not needed', c: 'default', tip: 'Not an audit file (for example a picture that is not a statement). Kept as proof.' },
  ignored: { l: 'Not used', c: 'default', tip: 'You chose not to use it. Switch “Use” on to count it again.' },
  replaced: { l: 'Replaced', c: 'default', tip: 'A newer copy of the same report is used instead.' },
};
const ICON: Record<string, JSX.Element> = { ok: <CheckCircleFilled style={{ color: '#1c7a44' }} />, warn: <WarningFilled style={{ color: '#b26a00' }} />, bad: <WarningFilled style={{ color: '#b4271f' }} />, grey: <InfoCircleFilled style={{ color: '#7a8796' }} /> };
const months = (() => { const L: string[] = []; const d = new Date(); for (let k = 0; k < 30; k++) { const x = new Date(d.getFullYear(), d.getMonth() - k, 15); L.push(x.toISOString().slice(0, 7)); } return L; })();

interface Q { key: string; name: string; state: 'wait' | 'reading' | 'done' | 'error'; res?: ImportResult; err?: string }
type Row = FilePart & { file: FileRec; rk: string };

export default function Import() {
  const { reload, board } = useData(); const nav = useNavigate(); const f = useFilters(['state', 'kind', 'acct', 'fmonth']);
  const [queue, setQueue] = useState<Q[]>([]); const [links, setLinks] = useState(''); const [linkBusy, setLinkBusy] = useState(false); const [linkOut, setLinkOut] = useState<{ what: string; err?: string; msg?: string }[] | null>(null);
  const [mapT, setMapT] = useState<{ fid: string; i: number } | null>(null); const [sel, setSel] = useState<string[]>([]); const [bAcct, setBAcct] = useState<string | undefined>(); const [bMonth, setBMonth] = useState<string | undefined>();
  const [D, setD] = useState<FilesData | null>(null); const [tab, setTab] = useState('all'); const busy = useRef(false); const pending = useRef<{ f: File; path: string; key: string }[]>([]);
  const load = () => getFiles().then(setD).catch(() => setD(null));
  useEffect(() => { load(); }, [board?.at]);
  const run = async () => { if (busy.current) return; busy.current = true;
    while (pending.current.length) { const it = pending.current.shift()!; setQueue(q => q.map(x => x.key === it.key ? { ...x, state: 'reading' } : x));
      try { const res = await importFile(it.f, it.path); setQueue(q => q.map(x => x.key === it.key ? { ...x, state: 'done', res } : x)); }
      catch (e) { setQueue(q => q.map(x => x.key === it.key ? { ...x, state: 'error', err: String((e as Error).message) } : x)); } }
    busy.current = false; load(); reload(); };
  const add = (file: File) => { const key = file.name + ':' + file.size + ':' + Math.random().toString(36).slice(2); const path = ((file as File & { webkitRelativePath?: string }).webkitRelativePath || '').split('/').slice(0, -1).join('/');
    pending.current.push({ f: file, path, key }); setQueue(q => [...q, { key, name: (path ? path + '/' : '') + file.name, state: 'wait' }]); setTab('this'); setTimeout(run, 0); return false; };
  const doLinks = async () => { setLinkBusy(true); try { const r = await importLinks(links); if (r.needSignIn) setLinkOut([{ what: 'Google Drive', err: 'Google is not connected. Press “Connect Google” at the top of the page, then Read the links again.' }]); else { setLinkOut(r.out); if (r.out.some(x => !x.err)) setLinks(''); load(); reload(); } } catch (e) { message.error(String((e as Error).message)); } finally { setLinkBusy(false); } };

  const names = Object.fromEntries((D?.accounts ?? []).map(a => [a.id, a.name])); const kinds = Object.fromEntries((D?.kinds ?? []).map(k => [k.k, k.l]));
  const thisIds = new Set(queue.flatMap(q => q.res?.added ?? []));
  const rowsAll: Row[] = useMemo(() => (D?.files ?? []).slice().sort((a, b) => b.added.localeCompare(a.added)).flatMap(file => file.parts.map(p => ({ ...p, file, rk: file.id + '_' + p.i }))), [D]);
  const base = tab === 'this' ? rowsAll.filter(r => thisIds.has(r.file.id)) : rowsAll;
  const get = { state: (r: Row) => r.state, kind: (r: Row) => r.kind, acct: (r: Row) => r.acct || '(none)', fmonth: (r: Row) => r.month || '(none)' };
  const shown = match(base, f.state, get, r => [r.file.name, r.file.path, r.sheet, r.label, names[r.acct], r.month].join(' '));
  const change = async (r: Row, o: Parameters<typeof setPart>[2]) => { const x = await setPart(r.file.id, r.i, o); if (x.ok) { message.success('Saved – the audit is worked out again.'); load(); reload(); } else message.error((x.why || []).join(' ')); };
  const done = queue.filter(q => q.state === 'done' || q.state === 'error').length;
  const counts = { aside: rowsAll.filter(r => r.state === 'aside').length, check: rowsAll.filter(r => r.state === 'check').length };

  return (
    <Page title="Import" help="Import" sub="Bring anything: Excel, CSV, Google Sheets, PDF, Word, pictures, screenshots, zip files, saved e-mails. Every tab and row is read; you decide what is used.">
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={14}><Card data-tour="drop" styles={{ body: { padding: 16 } }}>
          <Upload.Dragger multiple showUploadList={false} beforeUpload={add} accept="*" style={{ padding: '18px 8px' }}>
            <p className="ant-upload-drag-icon"><InboxOutlined style={{ color: '#1d4f91' }} /></p>
            <p style={{ fontSize: 19, fontWeight: 700, margin: 0 }}>Drop files here, or click to choose</p>
            <p style={{ color: '#5b6877', margin: '6px 0 0' }}>Any kind and any number. A zip is opened and every file inside is read. Nothing is refused.</p>
          </Upload.Dragger>
          <Space style={{ marginTop: 12 }} wrap>
            <Upload directory multiple showUploadList={false} beforeUpload={add}><Button icon={<FolderOpenOutlined />}>Choose a whole folder</Button></Upload>
            <Typography.Text type="secondary">The same file twice is noticed and not counted twice.</Typography.Text>
          </Space>
        </Card></Col>
        <Col xs={24} lg={10}><Card title={<span><LinkOutlined /> From Google Drive</span>} styles={{ body: { padding: 16 } }}>
          <Button type="primary" block size="large" icon={<FolderOpenOutlined />} style={{ marginBottom: 12 }} onClick={() => nav('/start')}>Choose a folder in Google Drive</Button>
          <Typography.Paragraph type="secondary" style={{ margin: '0 0 6px' }}>…or paste links:</Typography.Paragraph>
          <Input.TextArea value={links} onChange={e => setLinks(e.target.value)} rows={3} placeholder="Paste links to files or folders – one per line, as many as you like" aria-label="Drive links" />
          <Button style={{ marginTop: 10 }} loading={linkBusy} disabled={!links.trim()} onClick={doLinks}>Read the links</Button>
          {linkOut && <List size="small" style={{ marginTop: 10 }} dataSource={linkOut} renderItem={x => <List.Item>{x.err ? ICON.bad : ICON.ok} <b style={{ margin: '0 6px' }}>{x.what}</b> {x.err || x.msg}</List.Item>} />}
        </Card></Col>
      </Row>

      {queue.length > 0 && <Card title={`Reading ${done} of ${queue.length}`} style={{ marginBottom: 16 }} extra={<Button size="small" onClick={() => setQueue(q => q.filter(x => x.state === 'wait' || x.state === 'reading'))}>Clear finished</Button>}>
        <Progress percent={Math.round(100 * done / queue.length)} status={done < queue.length ? 'active' : 'success'} />
        <List size="small" dataSource={queue.slice().reverse().slice(0, 30)} renderItem={q => (
          <List.Item style={{ display: 'block' }}><b>{q.state === 'reading' ? '⏳ ' : ''}{q.name}</b>{q.state === 'wait' && <Tag style={{ marginLeft: 8 }}>waiting</Tag>}{q.res?.dup && <Tag color="default" style={{ marginLeft: 8 }}>already in the tool</Tag>}
            {(q.res?.msgs ?? []).slice(0, 4).map((m, i) => <div key={i} style={{ marginLeft: 4, color: '#3d4a59' }}>{ICON[m.t] ?? ICON.grey} {m.m}</div>)}
            {q.err && <div>{ICON.bad} {q.err}</div>}</List.Item>)} />
      </Card>}

      {(counts.aside > 0 || counts.check > 0) && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`${counts.check ? counts.check + ' part' + (counts.check > 1 ? 's' : '') + ' to check (account or month was a guess). ' : ''}${counts.aside ? counts.aside + ' part' + (counts.aside > 1 ? 's' : '') + ' kept aside (new layout).' : ''}`}
        description="Nothing is lost. Check the account and month and press OK; for a new layout press “Map columns” once – the tool remembers it for next time." />}

      <Card>
        <Tabs activeKey={tab} onChange={setTab} items={[{ key: 'this', label: `This import (${rowsAll.filter(r => thisIds.has(r.file.id)).length})` }, { key: 'all', label: `All files in the tool (${D?.files.length ?? 0})` }]} />
        <FilterBar screen="import" f={f} total={base.length} shown={shown.length} defs={[
          { key: 'state', label: 'State', options: optionsOf(base, get.state, v => STATE[v as FilePart['state']]?.l ?? v) },
          { key: 'kind', label: 'What it is', options: optionsOf(base, get.kind, v => kinds[v] ?? v), width: 220 },
          { key: 'acct', label: 'Account', options: optionsOf(base, get.acct, v => names[v] ?? (v === '*' ? 'All accounts' : v)), width: 200 },
          { key: 'fmonth', label: 'Month', options: optionsOf(base, get.fmonth, v => /^\d{4}-\d{2}$/.test(v) ? monthName(v) : v) },
        ]} />
        {sel.length > 0 && <Space wrap style={{ marginBottom: 12, padding: 10, background: '#f3f6fa', borderRadius: 8, width: '100%' }}>
          <b>{sel.length} selected:</b>
          <SmartSelect value={bAcct} onChange={(v: string) => { setBAcct(v || undefined); load(); }} placeholder="Put under account…" width={230} list="account" options={(D?.accounts ?? []).map(a => ({ value: a.id, label: a.name, text: a.name }))} aria-label="Account for selected" />
          <SmartSelect value={bMonth} onChange={(v: string) => setBMonth(v || undefined)} placeholder="Month…" width={170} addable={false} options={months.map(m => ({ value: m, label: monthName(m), text: monthName(m) }))} aria-label="Month for selected" />
          <Button type="primary" disabled={!bAcct && !bMonth} onClick={async () => { let n = 0; for (const k of sel) { const r = rowsAll.find(x => x.rk === k); if (!r || r.acct === '*') continue; const o: Parameters<typeof setPart>[2] = {}; if (bAcct) o.acct = bAcct; if (bMonth) o.month = bMonth; const x = await setPart(r.file.id, r.i, o); if (x.ok) n++; } message.success(`${n} part${n === 1 ? '' : 's'} changed – the audit is worked out again.`); setSel([]); setBAcct(undefined); setBMonth(undefined); load(); reload(); }}>Apply to selected</Button>
          <Button onClick={async () => { let n = 0; for (const k of sel) { const r = rowsAll.find(x => x.rk === k); if (r && r.state === 'check') { const x = await setPart(r.file.id, r.i, { ok: true }); if (x.ok) n++; } } message.success(`${n} marked OK.`); setSel([]); load(); reload(); }}>Mark selected OK</Button>
          <Button type="link" onClick={() => setSel([])}>Clear selection</Button>
        </Space>}
        <Table<Row> rowKey="rk" dataSource={shown} rowSelection={{ selectedRowKeys: sel, onChange: k => setSel(k as string[]), preserveSelectedRowKeys: true }} loading={!D} size="middle" pagination={{ pageSize: 25, showSizeChanger: true }} scroll={{ x: 1250 }}
          locale={{ emptyText: tab === 'this' ? 'Drop files above – what was read appears here.' : 'No files yet.' }}
          columns={[
            { title: 'File · tab', key: 'f', width: 280, render: (_, r) => <><Typography.Text strong>{r.file.name}</Typography.Text>{r.sheet ? <Typography.Text type="secondary"> · {r.sheet}</Typography.Text> : null}<br /><Typography.Text type="secondary" style={{ fontSize: 13 }}>{r.file.path ? r.file.path + ' · ' : ''}{r.file.added.slice(0, 10)}</Typography.Text></> },
            { title: 'Read as', key: 'k', width: 200, render: (_, r) => <Tooltip title={r.placedBy ? 'Placed by: ' + r.placedBy : ''}><span><BrandLabel text={r.label} /></span></Tooltip> },
            { title: 'Rows', dataIndex: 'count', width: 80, align: 'right' },
            { title: 'Account', key: 'a', width: 210, render: (_, r) => r.acct === '*' ? <Typography.Text type="secondary">All accounts</Typography.Text> :
              <SmartSelect value={r.acct || undefined} placeholder="Choose" list="account" options={(D?.accounts ?? []).map(a => ({ value: a.id, label: a.name, text: a.name }))} onChange={(v: string) => { if (v) { load(); change(r, { acct: v }); } }} aria-label="Account" /> },
            { title: 'Month', key: 'm', width: 150, render: (_, r) => <SmartSelect value={r.month || undefined} placeholder="Month" addable={false} options={[...new Set([r.month, ...months].filter(Boolean))].map(m => ({ value: m, label: monthName(m), text: monthName(m) }))} onChange={(v: string) => v && change(r, { month: v })} aria-label="Month" /> },
            { title: 'State', key: 's', width: 150, render: (_, r) => <Tooltip title={STATE[r.state]?.tip}><Tag color={STATE[r.state]?.c} style={{ fontSize: 14 }}>{STATE[r.state]?.l ?? r.state}</Tag></Tooltip> },
            { title: 'Use', key: 'u', width: 80, render: (_, r) => <Tooltip title={r.state === 'ignored' ? 'Off: not counted. Switch on to count it.' : 'On: counted in the audit. Switch off to leave it out (it stays in the list).'}><Switch checked={r.state !== 'ignored'} onChange={v => change(r, { use: v })} aria-label="Use this part" /></Tooltip> },
            { title: '', key: 'x', width: 190, render: (_, r) => <Space>
              {r.state === 'check' && <Button size="small" type="primary" onClick={() => change(r, { ok: true })}>OK</Button>}
              {(r.state === 'aside' || r.kind === 'unknown') ? <Button size="small" type="primary" onClick={() => setMapT({ fid: r.file.id, i: r.i })}>Map columns</Button>
                : r.raw ? <Tooltip title="Read this tab another way: choose what it is and which column holds what"><Button size="small" onClick={() => setMapT({ fid: r.file.id, i: r.i })}>Read differently</Button></Tooltip> : null}
              {r.state === 'used' && r.acct && r.acct !== '*' && r.month && <Button size="small" icon={<ArrowRightOutlined />} onClick={() => nav(`/audit/${encodeURIComponent(r.acct)}/${r.month}`)} />}
              {r.i === 0 && <Popconfirm title="Remove this file from the tool?" description="Its numbers leave the audits. You can bring it again any time." okText="Remove" onConfirm={async () => { await removeFile(r.file.id); message.success('Removed.'); load(); reload(); }}><Button size="small" danger icon={<DeleteOutlined />} aria-label="Remove file" /></Popconfirm>}
            </Space> },
          ]} />
      </Card>
      <MapDrawer target={mapT} onClose={() => setMapT(null)} onDone={() => { load(); reload(); }} />
    </Page>
  );
}
