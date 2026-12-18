import { useEffect, useState } from 'react';
import { AutoComplete, Button, Card, Divider, Form, Input, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { addAccount, addListItem, getAccounts, setAccount, money, monthName, type AccountsData, type AccountFull } from '../engine/bridge';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

type ListName = 'Team' | 'VA' | 'Company' | 'Platform';
type Field = 'va' | 'team' | 'company' | 'platform' | 'type' | 'vat';
const FIELD_LABEL: Record<Field, string> = { va: 'VA', team: 'Team', company: 'Company', platform: 'Platform', type: 'Type', vat: 'VAT' };
const FIELD_LIST: Partial<Record<Field, ListName>> = { va: 'VA', team: 'Team', company: 'Company', platform: 'Platform' };

// A dropdown with every name already known plus “Add new” right inside it (big-software style): type a name, press Add.
function PickOrAdd({ value, options, placeholder, list, onPick, onAdded, width = '100%', size }: { value?: string; options: string[]; placeholder: string; list?: ListName; onPick: (v: string) => void; onAdded?: () => void; width?: number | string; size?: 'large' }) {
  const [nv, setNv] = useState('');
  const add = async () => { const v = nv.trim(); if (!v) return; if (list) { const r = await addListItem(list, v); if (!r.ok) { message.error((r.why || []).join(' ')); return; } } setNv(''); onPick(v); onAdded?.(); message.success(`Added: ${v}`); };
  return <Select value={value || undefined} placeholder={placeholder} style={{ width }} size={size} showSearch allowClear optionFilterProp="label" onChange={v => onPick(v || '')} popupMatchSelectWidth={false} dropdownStyle={{ minWidth: 320 }}
    options={options.map(o => ({ value: o, label: o }))}
    dropdownRender={menu => <>{menu}<Divider style={{ margin: '6px 0' }} /><Space style={{ padding: '0 8px 6px', width: '100%' }}>
      <Input placeholder={`New ${placeholder.toLowerCase()}`} value={nv} onChange={e => setNv(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') add(); }} style={{ width: 200 }} aria-label={`New ${placeholder}`} />
      <Button type="primary" icon={<PlusOutlined />} onClick={add} disabled={!nv.trim()}>Add</Button></Space></>} />;
}

// Accounts (shops): add new ones, and change VA, team, company, platform, type and VAT right in the table – for one row or many at once.
// One VA can look after many shops (owner's rule).
export default function Accounts() {
  const { board, reload } = useData(); const nav = useNavigate(); const f = useFilters(['platform', 'va', 'team', 'type']);
  const [D, setD] = useState<AccountsData | null>(null); const [sel, setSel] = useState<string[]>([]);
  const [bulk, setBulk] = useState(false); const [bf, setBf] = useState<Field>('va'); const [bv, setBv] = useState('');
  const [adding, setAdding] = useState(false); const [form] = Form.useForm();
  const load = () => getAccounts().then(setD).catch(() => setD(null));
  useEffect(() => { load(); }, [board?.at]);
  const rows = D?.accounts ?? [];
  const L = { va: D?.lists.va ?? [], team: D?.lists.Team ?? [], company: D?.lists.Company ?? [], platform: D?.lists.platform ?? ['eBay', 'OnBuy'], type: D?.lists.type ?? [], vat: D?.lists.vat ?? [] } as Record<Field, string[]>;
  const get = { platform: (a: AccountFull) => a.platform || '(none)', va: (a: AccountFull) => a.va || '(no VA)', team: (a: AccountFull) => a.team || '(no team)', type: (a: AccountFull) => a.type || '(none)' };
  const shown = match(rows, f.state, get, a => [a.name, a.seller, a.va, a.team, a.company, a.platform].join(' '));
  const change = async (a: AccountFull, k: keyof AccountFull, v: string) => { if ((a[k] || '') === v) return; const r = await setAccount(a.id, { [k]: v });
    if (r.ok) { message.success(`${a.name}: ${FIELD_LABEL[k as Field] ?? k} saved.`); load(); reload(); } else message.error((r.why || []).join(' ')); };
  const doBulk = async () => { let n = 0; for (const id of sel) { const a = rows.find(x => x.id === id); if (a && (a[bf] || '') !== bv) { const r = await setAccount(id, { [bf]: bv }); if (r.ok) n++; } }
    message.success(`${FIELD_LABEL[bf]} set on ${n} account${n === 1 ? '' : 's'}.`); setBulk(false); setSel([]); load(); reload(); };
  const doAdd = async () => { const v = await form.validateFields(); const r = await addAccount(v); if (!r.ok) { message.error((r.why || []).join(' ')); return; }
    message.success(`Account added: ${v.name}.${r.placed ? ` ${r.placed} waiting file part${r.placed === 1 ? '' : 's'} placed under it.` : ''}`); setAdding(false); form.resetFields(); load(); reload(); };
  const noVa = rows.filter(a => !a.va).length;
  const cell = (a: AccountFull, k: Field) => FIELD_LIST[k]
    ? <PickOrAdd value={a[k]} options={L[k]} placeholder={FIELD_LABEL[k]} list={FIELD_LIST[k]} onPick={v => change(a, k, v)} onAdded={load} />
    : <Select value={a[k] || undefined} placeholder={FIELD_LABEL[k]} style={{ width: '100%' }} options={L[k].map(t => ({ value: t, label: t }))} onChange={v => change(a, k, v)} />;
  return (
    <Page title="Accounts" help="Accounts" sub={`${rows.length} accounts (shops). One VA can look after many shops.${noVa ? ` ${noVa} ${noVa === 1 ? 'has' : 'have'} no VA yet.` : ''}`}
      extra={<Space wrap>
        <Button icon={<EditOutlined />} disabled={!sel.length} onClick={() => { setBf('va'); setBv(''); setBulk(true); }}>Change {sel.length || ''} selected</Button>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); form.setFieldsValue({ platform: 'eBay', type: 'Dropship', vat: 'Not VAT registered' }); setAdding(true); }}>Add account</Button>
      </Space>}>
      <Card>
        <FilterBar screen="accounts" f={f} total={rows.length} shown={shown.length} defs={[
          { key: 'va', label: 'VA', options: optionsOf(rows, get.va) },
          { key: 'platform', label: 'Platform', options: optionsOf(rows, get.platform) },
          { key: 'team', label: 'Team', options: optionsOf(rows, get.team) },
          { key: 'type', label: 'Type', options: optionsOf(rows, get.type) },
        ]} />
        <Table rowKey="id" dataSource={shown} loading={!D} pagination={{ pageSize: 50, showSizeChanger: true }} scroll={{ x: 1700 }} sticky
          rowSelection={{ selectedRowKeys: sel, onChange: k => setSel(k as string[]) }}
          columns={[
            { title: 'Account', key: 'n', fixed: 'left', width: 220, sorter: (a, b) => a.name.localeCompare(b.name), render: (_, a) => <><Typography.Text strong>{a.name}</Typography.Text><br /><Typography.Text type="secondary">{a.seller || 'no seller ID yet'}</Typography.Text></> },
            { title: 'VA', key: 'va', width: 220, sorter: (a, b) => (a.va || 'zz').localeCompare(b.va || 'zz'), render: (_, a) => cell(a, 'va') },
            { title: 'Team', key: 'team', width: 190, sorter: (a, b) => (a.team || 'zz').localeCompare(b.team || 'zz'), render: (_, a) => cell(a, 'team') },
            { title: 'Company / client', key: 'company', width: 220, render: (_, a) => cell(a, 'company') },
            { title: 'Platform', key: 'platform', width: 160, render: (_, a) => cell(a, 'platform') },
            { title: 'Type', key: 'type', width: 160, render: (_, a) => cell(a, 'type') },
            { title: 'VAT', key: 'vat', width: 210, render: (_, a) => cell(a, 'vat') },
            { title: 'Months audited', dataIndex: 'months', width: 110, align: 'right', sorter: (a, b) => a.months - b.months },
            { title: 'Last month', key: 'last', width: 200, sorter: (a, b) => a.last.localeCompare(b.last), render: (_, a) => a.last ? <Button type="link" style={{ padding: 0 }} onClick={() => nav(`/audit/${encodeURIComponent(a.id)}/${a.last}`)}>{monthName(a.last)} · {money(a.profit)}</Button> : <Tag>no files</Tag> },
          ]} />
      </Card>
      <Modal open={bulk} title={`Change ${sel.length} account${sel.length === 1 ? '' : 's'} at once`} onCancel={() => setBulk(false)} onOk={doBulk} okText="Change" okButtonProps={{ disabled: !bv.trim() }}>
        <Typography.Paragraph type="secondary">Pick what to change and the new value. It is set on every selected account. You can add a new name inside the list.</Typography.Paragraph>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Select value={bf} onChange={v => { setBf(v); setBv(''); }} size="large" style={{ width: '100%' }} options={(Object.keys(FIELD_LABEL) as Field[]).map(k => ({ value: k, label: FIELD_LABEL[k] }))} aria-label="What to change" />
          {FIELD_LIST[bf] ? <PickOrAdd value={bv} options={L[bf]} placeholder={FIELD_LABEL[bf]} list={FIELD_LIST[bf]} onPick={setBv} onAdded={load} size="large" />
            : <Select value={bv || undefined} placeholder={FIELD_LABEL[bf]} size="large" style={{ width: '100%' }} options={L[bf].map(t => ({ value: t, label: t }))} onChange={setBv} />}
        </Space>
      </Modal>
      <Modal open={adding} title="Add an account (shop)" onCancel={() => setAdding(false)} onOk={doAdd} okText="Add account" width={560}>
        <Typography.Paragraph type="secondary">Files that are waiting for an account are placed under it by themselves when its name, code or seller ID is in their folder or file name.</Typography.Paragraph>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item name="name" label="Account (shop) name" rules={[{ required: true, message: 'Write the shop name' }]}><Input size="large" placeholder="e.g. Brit Choice" /></Form.Item>
          <Space style={{ width: '100%' }} wrap>
            <Form.Item name="code" label="Code (optional)" style={{ width: 230 }}><Input placeholder="e.g. BAY-135" /></Form.Item>
            <Form.Item name="seller" label="eBay / OnBuy seller ID (optional)" style={{ width: 250 }}><Input placeholder="e.g. brit-choice-uk" /></Form.Item>
          </Space>
          <Form.Item name="platform" label="Platform"><PickOrAdd options={L.platform} placeholder="Platform" list="Platform" onPick={v => form.setFieldValue('platform', v)} onAdded={load} /></Form.Item>
          <Form.Item name="va" label="VA"><AutoComplete options={L.va.map(v => ({ value: v }))} placeholder="Type or pick the VA" filterOption={(i, o) => String(o?.value ?? '').toLowerCase().includes(i.toLowerCase())} /></Form.Item>
          <Form.Item name="team" label="Team"><PickOrAdd options={L.team} placeholder="Team" list="Team" onPick={v => form.setFieldValue('team', v)} onAdded={load} /></Form.Item>
          <Form.Item name="company" label="Company / client"><PickOrAdd options={L.company} placeholder="Company" list="Company" onPick={v => form.setFieldValue('company', v)} onAdded={load} /></Form.Item>
          <Space style={{ width: '100%' }} wrap>
            <Form.Item name="type" label="Type" style={{ width: 230 }}><Select options={L.type.map(t => ({ value: t, label: t }))} /></Form.Item>
            <Form.Item name="vat" label="VAT" style={{ width: 250 }}><Select options={L.vat.map(t => ({ value: t, label: t }))} /></Form.Item>
          </Space>
        </Form>
      </Modal>
    </Page>
  );
}
