import { useEffect, useState } from 'react';
import { Alert, App, Button, Checkbox, Modal, Radio, Space, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { call, whyOf, type Res } from '../engine/bridge';
import { getAcct, getHisab, perText, type By, type Per } from '../engine/hisab';

const PARTS = [{ value: 'summary', label: 'Profit and how it was made' }, { value: 'shares', label: 'Who gets what (shares)' }, { value: 'series', label: 'Table by day / week / 15 days / month' }, { value: 'points', label: 'Proofs and open points' }, { value: 'lines', label: 'Every single line with its file and row' }];
const KEY = 'ad4-export';
export function saveBlob(b: Blob, name: string) { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
// Excel or PDF on request: which accounts, which parts, which table – the last choice is remembered
export function ExportBox({ open, onClose, per, sets, by0 }: { open: boolean; onClose: () => void; per: Per; sets: { k: string; l: string; ids: string[] }[]; by0?: By }) {
  const { message } = App.useApp(); const old = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })();
  const [kind, setKind] = useState<'xlsx' | 'pdf'>(old.kind || 'xlsx'); const [parts, setParts] = useState<string[]>(old.parts || ['summary', 'shares', 'series', 'points']); const [by, setBy] = useState<By>(by0 || old.by || 'month'); const [set, setSet] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (open) { setErr(''); setSet(sets.find(s => s.ids.length)?.k || ''); if (by0) setBy(by0); } }, [open]);
  const S = sets.find(s => s.k === set) || sets[0]; const long = kind === 'pdf' && parts.includes('lines');
  const go = async () => { setBusy(true); setErr(''); try { localStorage.setItem(KEY, JSON.stringify({ kind, parts, by })); } catch { /* fine */ } await new Promise(r => setTimeout(r, 30));
    try { if (kind === 'xlsx') { const r = await call<Res & { name: string; b64: string }>('hisabXlsx', JSON.stringify({ from: per.from, to: per.to, ids: S.ids, parts, by })); if (!r.ok) throw new Error(whyOf(r)); saveBlob(new Blob([Uint8Array.from(atob(r.b64), c => c.charCodeAt(0))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), r.name); message.success('Excel file made: ' + r.name); }
      else { const [{ hisabPdf }, H] = await Promise.all([import('./hisabPdf'), getHisab(per, S.ids)]); const A = []; for (const id of S.ids) { const a = await getAcct(id, per, by, parts.includes('lines')); if (a) A.push(a); } const d = hisabPdf(H, A, parts); const nm = `Hisab ${A.length === 1 ? A[0].row.name : 'All accounts'} ${H.all ? 'all' : H.from + ' to ' + H.to}`.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() + '.pdf'; saveBlob(d.output('blob'), nm); message.success('PDF file made: ' + nm); }
      onClose(); } catch (e) { setErr(String((e as Error).message || e)); } finally { setBusy(false); } };
  return <Modal open={open} onCancel={onClose} title={`Excel or PDF · ${perText(per)}`} footer={<Space><Button onClick={onClose}>Cancel</Button><Button type="primary" icon={<DownloadOutlined />} loading={busy} disabled={!parts.length || !S?.ids.length} onClick={go}>{busy ? 'Making the file…' : `Make the ${kind === 'xlsx' ? 'Excel' : 'PDF'} file`}</Button></Space>}>
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Radio.Group value={kind} onChange={e => setKind(e.target.value)} optionType="button" buttonStyle="solid" options={[{ value: 'xlsx', label: 'Excel' }, { value: 'pdf', label: 'PDF' }]} />
      {sets.length > 1 && <Radio.Group value={S?.k} onChange={e => setSet(e.target.value)}><Space direction="vertical">{sets.map(s => <Radio key={s.k} value={s.k} disabled={!s.ids.length}>{s.l} ({s.ids.length})</Radio>)}</Space></Radio.Group>}
      <div><Typography.Text strong>What goes in</Typography.Text><Checkbox.Group value={parts} onChange={v => setParts(v as string[])} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }} options={PARTS} /></div>
      {parts.includes('series') && <div><Typography.Text strong>Table by</Typography.Text><div style={{ marginTop: 8 }}><Radio.Group value={by} onChange={e => setBy(e.target.value)} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'half', label: '15 days' }, { value: 'month', label: 'Month' }]} /></div></div>}
      {long && <Alert type="info" showIcon message="Every line in a PDF can make hundreds of pages. For the lines, Excel is easier." />}{err && <Alert type="error" showIcon message={err} />}
    </Space></Modal>;
}
