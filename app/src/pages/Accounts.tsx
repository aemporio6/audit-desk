import { useEffect, useState } from 'react';
import { AutoComplete, Button, Card, Modal, Select, Table, Tag, Typography, message } from 'antd';
import { TeamOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { getAccounts, setAccount, money, monthName, type AccountsData, type AccountFull } from '../engine/bridge';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

// Accounts (shops): who looks after each one (VA), team, company, type and VAT – changed right in the table.
// One VA can look after many shops (owner's rule): pick the same VA on several rows, or select rows and "Set VA".
export default function Accounts() {
  const { board, reload } = useData(); const nav = useNavigate(); const f = useFilters(['platform', 'va', 'team', 'type']);
  const [D, setD] = useState<AccountsData | null>(null); const [sel, setSel] = useState<string[]>([]); const [bulk, setBulk] = useState(false); const [bulkVa, setBulkVa] = useState('');
  const load = () => getAccounts().then(setD).catch(() => setD(null));
  useEffect(() => { load(); }, [board?.at]);
  const rows = D?.accounts ?? [];
  const get = { platform: (a: AccountFull) => a.platform || '(none)', va: (a: AccountFull) => a.va || '(no VA)', team: (a: AccountFull) => a.team || '(no team)', type: (a: AccountFull) => a.type || '(none)' };
  const shown = match(rows, f.state, get, a => [a.name, a.seller, a.va, a.team, a.company].join(' '));
  const change = async (a: AccountFull, k: keyof AccountFull, v: string) => { if ((a[k] || '') === v) return; const r = await setAccount(a.id, { [k]: v });
    if (r.ok) { message.success(`${a.name}: ${k === 'va' ? 'VA' : k} saved.`); load(); reload(); } else message.error((r.why || []).join(' ')); };
  const doBulk = async () => { let n = 0; for (const id of sel) { const a = rows.find(x => x.id === id); if (a && a.va !== bulkVa) { const r = await setAccount(id, { va: bulkVa }); if (r.ok) n++; } }
    message.success(`VA set on ${n} account${n === 1 ? '' : 's'}.`); setBulk(false); setSel([]); load(); reload(); };
  const noVa = rows.filter(a => !a.va).length;
  const vaOpts = (D?.lists.va ?? []).map(v => ({ value: v, label: `${v} (${rows.filter(a => a.va === v).length} shops)` }));
  return (
    <Page title="Accounts" help="Accounts" sub={`${rows.length} accounts (shops). One VA can look after many shops.${noVa ? ` ${noVa} ${noVa === 1 ? 'has' : 'have'} no VA yet.` : ''}`}
      extra={<Button type="primary" icon={<TeamOutlined />} disabled={!sel.length} onClick={() => { setBulkVa(''); setBulk(true); }}>Set VA for {sel.length || ''} selected</Button>}>
      <Card>
        <FilterBar screen="accounts" f={f} total={rows.length} shown={shown.length} defs={[
          { key: 'va', label: 'VA', options: optionsOf(rows, get.va) },
          { key: 'platform', label: 'Platform', options: optionsOf(rows, get.platform) },
          { key: 'team', label: 'Team', options: optionsOf(rows, get.team) },
          { key: 'type', label: 'Type', options: optionsOf(rows, get.type) },
        ]} />
        <Table rowKey="id" dataSource={shown} loading={!D} pagination={{ pageSize: 50, showSizeChanger: true }} scroll={{ x: 1330 }} sticky
          rowSelection={{ selectedRowKeys: sel, onChange: k => setSel(k as string[]) }}
          columns={[
            { title: 'Account', key: 'n', fixed: 'left', width: 220, sorter: (a, b) => a.name.localeCompare(b.name), render: (_, a) => <><Typography.Text strong>{a.name}</Typography.Text><br /><Typography.Text type="secondary">{a.platform}{a.seller ? ' · ' + a.seller : ''}</Typography.Text></> },
            { title: 'VA', key: 'va', width: 230, sorter: (a, b) => (a.va || 'zz').localeCompare(b.va || 'zz'), render: (_, a) => (
              <AutoComplete defaultValue={a.va} options={vaOpts} style={{ width: '100%' }} placeholder="Type or pick the VA" status={a.va ? undefined : 'warning'} filterOption={(i, o) => String(o?.value ?? '').toLowerCase().includes(i.toLowerCase())}
                onSelect={(v: string) => change(a, 'va', v)} onBlur={e => change(a, 'va', (e.target as HTMLInputElement).value)} aria-label={'VA of ' + a.name} />) },
            { title: 'Team', key: 'team', width: 180, render: (_, a) => <Select defaultValue={a.team || undefined} placeholder="Team" style={{ width: '100%' }} options={(D?.lists.Team ?? []).map(t => ({ value: t, label: t }))} onChange={v => change(a, 'team', v)} /> },
            { title: 'Type', key: 'type', width: 175, render: (_, a) => <Select defaultValue={a.type || undefined} placeholder="Type" style={{ width: '100%' }} options={(D?.lists.type ?? []).map(t => ({ value: t, label: t }))} onChange={v => change(a, 'type', v)} /> },
            { title: 'VAT', key: 'vat', width: 235, render: (_, a) => <Select defaultValue={a.vat || undefined} placeholder="VAT" style={{ width: '100%' }} options={(D?.lists.vat ?? []).map(t => ({ value: t, label: t }))} onChange={v => change(a, 'vat', v)} /> },
            { title: 'Months audited', dataIndex: 'months', width: 120, align: 'right', sorter: (a, b) => a.months - b.months },
            { title: 'Last month', key: 'last', width: 200, sorter: (a, b) => a.last.localeCompare(b.last), render: (_, a) => a.last ? <Button type="link" style={{ padding: 0 }} onClick={() => nav(`/audit/${encodeURIComponent(a.id)}/${a.last}`)}>{monthName(a.last)} · {money(a.profit)}</Button> : <Tag>no files</Tag> },
          ]} />
      </Card>
      <Modal open={bulk} title={`Set the VA for ${sel.length} account${sel.length === 1 ? '' : 's'}`} onCancel={() => setBulk(false)} onOk={doBulk} okText="Set VA" okButtonProps={{ disabled: !bulkVa.trim() }}>
        <Typography.Paragraph type="secondary">If you set it: missing-file messages, scores and costs use this VA for these shops. If you don't: they stay as they are.</Typography.Paragraph>
        <AutoComplete value={bulkVa} onChange={setBulkVa} options={vaOpts} style={{ width: '100%' }} placeholder="Type or pick the VA" size="large" autoFocus />
      </Modal>
    </Page>
  );
}
