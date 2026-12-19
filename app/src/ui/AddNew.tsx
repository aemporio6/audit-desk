import { Button, Divider, Input, Select, Space, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { addAccount, addListItem, getAccounts, type AccountsData } from '../engine/bridge';

// "Add new" inside every dropdown (owner, 19-12): a new account, VA, team, company or platform is typed right where it is
// needed and goes straight into the tool's lists (the back end) – it shows at once in every dropdown, filter and form.
export type AddKind = 'account' | 'VA' | 'Team' | 'Company' | 'Platform';
export const KEY_KIND: Record<string, AddKind> = { acct: 'account', shop: 'account', account: 'account', va: 'VA', team: 'Team', company: 'Company', platform: 'Platform' };
const LABEL: Record<AddKind, string> = { account: 'account (shop)', VA: 'VA', Team: 'team', Company: 'company', Platform: 'platform' };

// lists from the engine, refreshed whenever something is added anywhere
let cache: AccountsData | null = null;
export function useLists() {
  const [d, setD] = useState<AccountsData | null>(cache);
  useEffect(() => { const load = () => getAccounts().then(x => { cache = x; setD(x); }).catch(() => { }); load(); window.addEventListener('ad-lists-changed', load); return () => window.removeEventListener('ad-lists-changed', load); }, []);
  return d;
}
export const listValues = (d: AccountsData | null, kind: AddKind): string[] => !d ? [] : kind === 'account' ? d.accounts.map(a => a.name) : kind === 'VA' ? d.lists.va : kind === 'Team' ? d.lists.Team : kind === 'Company' ? d.lists.Company : (d.lists.platform ?? []);

export function AddRow({ kind, onAdded }: { kind: AddKind; onAdded?: (v: string, id?: string) => void }) {
  const lists = useLists(); const [v, setV] = useState(''); const [plat, setPlat] = useState('eBay'); const [va, setVa] = useState<string | undefined>(); const [busy, setBusy] = useState(false);
  const add = async () => {
    const name = v.trim(); if (!name || busy) return; setBusy(true);
    try {
      const r = kind === 'account' ? await addAccount({ name, platform: plat, va: va || '' }) : await addListItem(kind, name);
      if (!r.ok) { message.error((r.why || ['Not added']).join(' ')); return; }
      message.success(`Added ${LABEL[kind]}: ${name}`); setV(''); window.dispatchEvent(new Event('ad-lists-changed')); onAdded?.(name, (r as { id?: string }).id);
    } finally { setBusy(false); }
  };
  const stop = (e: React.KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Enter') add(); };
  return <div onMouseDown={e => e.stopPropagation()}><Divider style={{ margin: '6px 0' }} />
    <Space wrap style={{ padding: '0 8px 8px' }} size={6}>
      <Input placeholder={`New ${LABEL[kind]}`} value={v} onChange={e => setV(e.target.value)} onKeyDown={stop} style={{ width: 190 }} aria-label={`New ${LABEL[kind]}`} />
      {kind === 'account' && <Select size="middle" value={plat} onChange={setPlat} style={{ width: 110 }} options={(lists?.lists.platform?.length ? lists.lists.platform : ['eBay', 'OnBuy', 'Amazon', 'TikTok Shop']).map(p => ({ value: p, label: p }))} aria-label="Platform" />}
      {kind === 'account' && <Select size="middle" allowClear placeholder="VA" value={va} onChange={setVa} style={{ width: 140 }} showSearch options={(lists?.lists.va ?? []).map(p => ({ value: p, label: p }))} aria-label="VA" />}
      <Button type="primary" icon={<PlusOutlined />} onClick={add} disabled={!v.trim()} loading={busy}>Add</Button>
    </Space></div>;
}
