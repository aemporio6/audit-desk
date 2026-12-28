import { useEffect, useState } from 'react';
import { Alert, App, Button, InputNumber, Modal, Select, Space, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { call, money, whyOf, type Res } from '../engine/bridge';
import type { SplitRow } from '../engine/hisab';
import { SmartSelect } from './SmartSelect';

const START: SplitRow[] = [{ role: 'VA', who: [], how: 'pct', v: 0 }, { role: 'Handler', who: [], how: 'pct', v: 0 }, { role: 'Owner', who: [], how: 'pct', v: 0 }, { role: 'Investor', who: [], how: 'pct', v: 0 }];
// Who gets what from an account. One box for one account or for many at once. Nothing is guessed: lines left at 0 are not saved.
export function SplitEditor({ ids, names, start, profit, va, open, onClose, onSaved }: { ids: string[]; names: string[]; start: SplitRow[]; profit?: number; va?: string; open: boolean; onClose: () => void; onSaved: () => void }) {
  const { message } = App.useApp(); const [rows, setRows] = useState<SplitRow[]>(START); const [L, setL] = useState<{ roles: string[]; people: string[] }>({ roles: [], people: [] }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { if (!open) return; setErr(''); setRows(start.length ? start.map(r => ({ ...r, who: [...(r.who || [])] })) : START.map(r => ({ ...r, who: r.role === 'VA' && va ? [va] : [] }))); call<{ roles: string[]; people: string[] }>('splitLists').then(setL).catch(() => { }); }, [open]);
  const set = (i: number, o: Partial<SplitRow>) => setRows(rows.map((r, k) => k === i ? { ...r, ...o } : r));
  const use = rows.filter(r => r.v > 0), pct = use.filter(r => r.how === 'pct').reduce((s, r) => s + r.v, 0), fix = use.filter(r => r.how === 'fixed').reduce((s, r) => s + r.v, 0);
  const save = async (clear = false) => { setBusy(true); setErr(''); try { const r = await call<Res & { n?: number; locked?: number }>('setSplit', JSON.stringify(ids), JSON.stringify(clear ? [] : use)); if (!r.ok) { setErr(whyOf(r)); return; } message.success(clear ? 'Shares taken away.' : r.n ? `Shares saved for ${r.n} account${r.n === 1 ? '' : 's'}.${r.locked ? ' Locked months keep the shares they were locked with.' : ''}` : 'Nothing changed.'); onSaved(); onClose(); } catch (e) { setErr(String((e as Error).message || e)); } finally { setBusy(false); } };
  return <Modal open={open} onCancel={onClose} width={760} title={`Who gets what · ${names.length === 1 ? names[0] : names.length + ' accounts'}`} footer={<Space wrap>{start.length > 0 && <Button danger onClick={() => save(true)} disabled={busy}>Take the shares away</Button>}<Button onClick={onClose}>Cancel</Button><Button type="primary" loading={busy} disabled={!use.length || pct > 100} onClick={() => save()}>Save for {names.length === 1 ? 'this account' : names.length + ' accounts'}</Button></Space>}>
    <Typography.Paragraph type="secondary">Type the % (or a fixed £ a month, for example rent) next to each person. Lines left at 0 are not saved. What is not given away stays with the business. On a loss, % shares get nothing; a fixed amount is still paid.</Typography.Paragraph>
    {names.length > 1 && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={`The same shares go on all ${names.length} accounts and replace what is there: ${names.slice(0, 6).join(', ')}${names.length > 6 ? '…' : ''}`} />}
    {rows.map((r, i) => <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid #e3e8ee' }}>
      <SmartSelect list="Role" noun="role" value={r.role || undefined} options={L.roles} onChange={(v: string) => set(i, { role: v || '' })} placeholder="Role" width={150} aria-label={`Role ${i + 1}`} />
      <SmartSelect multiple list="Person" noun="person" value={r.who} options={L.people} onChange={(v: string[]) => set(i, { who: v })} placeholder="Name (one or more)" style={{ flex: '1 1 200px', width: 'auto', minWidth: 180 }} aria-label={`Name ${i + 1}`} />
      <InputNumber min={0} max={r.how === 'fixed' ? 100000 : 100} step={r.how === 'fixed' ? 10 : 1} precision={2} value={r.v} onChange={v => set(i, { v: +(v || 0) })} style={{ width: 110 }} aria-label={`Amount ${i + 1}`} />
      <Select value={r.how} onChange={v => set(i, { how: v })} style={{ width: 170 }} aria-label={`Rule ${i + 1}`} options={[{ value: 'pct', label: '% of the profit' }, { value: 'left', label: '% of what is left' }, { value: 'fixed', label: '£ a month (fixed)' }]} />
      <Button aria-label={`Remove line ${i + 1}`} icon={<DeleteOutlined />} onClick={() => setRows(rows.filter((_, k) => k !== i))} /></div>)}
    <Button icon={<PlusOutlined />} onClick={() => setRows([...rows, { role: '', who: [], how: 'pct', v: 0 }])}>One more line</Button>
    <div style={{ marginTop: 14, fontWeight: 600, color: pct > 100 ? '#b4271f' : undefined }}>{pct}% given away{fix ? ` + ${money(fix * 100)} a month` : ''} · {pct > 100 ? 'more than 100% is not possible' : `${Math.round((100 - pct) * 100) / 100}% stays with the business`}{profit && profit > 0 && names.length === 1 && pct <= 100 ? ` · of ${money(profit)}: about ${money(Math.round(profit * pct / 100))}` : ''}</div>
    {err && <Alert type="error" showIcon message={err} style={{ marginTop: 12 }} />}
  </Modal>;
}
