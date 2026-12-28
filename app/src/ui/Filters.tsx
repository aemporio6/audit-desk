import { Input, Space, Tag, Button, Dropdown, Tooltip, message, Grid, Badge } from 'antd';
import { SearchOutlined, SaveOutlined, ClearOutlined, FilterOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KEY_KIND, listValues, useLists } from './AddNew';
import { SmartSelect } from './SmartSelect';
const LIST_OF: Record<string, string> = { va: 'VA', team: 'Team', company: 'Company', platform: 'Platform', acct: 'account', shop: 'account', account: 'account', supplier: 'Supplier' };

// One filter bar for every table: dropdowns built from the data (with counts), a search box, chips that say what is filtered
// (× clears one), the filter kept in the address (Back/Forward and links keep it), and saved views per screen.
export interface FilterDef { key: string; label: string; options: { value: string; label: string; count?: number }[]; width?: number }
export type FilterState = Record<string, string[]> & { q?: string[] };

export function useFilters(keys: string[]) {
  const [sp, setSp] = useSearchParams();
  const state = useMemo(() => { const o: FilterState = {}; [...keys, 'q'].forEach(k => { const v = sp.get(k); if (v) o[k] = k === 'q' ? [v] : v.split(','); }); return o; }, [sp, keys.join()]);
  const set = (k: string, v: string[]) => { const n = new URLSearchParams(sp); if (v.length && v.join('')) n.set(k, k === 'q' ? v[0] : v.join(',')); else n.delete(k); setSp(n, { replace: true }); };
  const rest = () => { const n = new URLSearchParams(sp); [...keys, 'q'].forEach(k => n.delete(k)); return n; }; /* what is not a filter (the open step) stays */
  const clear = () => setSp(rest(), { replace: true });
  return { state, set, clear, setAll: (o: FilterState) => { const n = rest(); Object.entries(o).forEach(([k, v]) => v && v.length && n.set(k, k === 'q' ? v[0] : v.join(','))); setSp(n, { replace: true }); } };
}

export function match<T>(rows: T[], f: FilterState, get: Record<string, (r: T) => string>, text: (r: T) => string) {
  const q = (f.q?.[0] || '').toLowerCase().replace(/[\s.\-]/g, '');
  return rows.filter(r => Object.entries(get).every(([k, g]) => !f[k] || !f[k].length || f[k].includes(g(r))) && (!q || text(r).toLowerCase().replace(/[\s.\-]/g, '').includes(q)));
}

export function FilterBar({ screen, defs, f, total, shown }: { screen: string; defs: FilterDef[]; f: ReturnType<typeof useFilters>; total: number; shown: number }) {
  const lists = useLists();
  const [q, setQ] = useState(f.state.q?.[0] || ''); const phone = Grid.useBreakpoint().md === false; const [open, setOpen] = useState(false);
  const now = useRef(f); now.current = f; /* a filter pressed while this waited was thrown away before (28-12) */
  useEffect(() => { if ((now.current.state.q?.[0] || '') === q) return; const t = setTimeout(() => now.current.set('q', q ? [q] : []), 250); return () => clearTimeout(t); }, [q]);
  const viewsKey = 'ad4-views-' + screen;
  const views: { name: string; f: FilterState }[] = (() => { try { return JSON.parse(localStorage.getItem(viewsKey) || '[]'); } catch { return []; } })();
  const save = () => { const name = window.prompt('Name for this view (for example “Vzoope mistakes”)'); if (!name) return; try { localStorage.setItem(viewsKey, JSON.stringify([...views.filter(v => v.name !== name), { name, f: f.state }])); message.success('View saved: ' + name); } catch { message.warning('This browser does not keep saved views.'); } };
  const chips = Object.entries(f.state).flatMap(([k, v]) => (v || []).map(x => ({ k, x, label: k === 'q' ? `“${x}”` : `${defs.find(d => d.key === k)?.label ?? k}: ${defs.find(d => d.key === k)?.options.find(o => o.value === x)?.label ?? x}` })));
  return (
    <div data-tour="filters" style={{ marginBottom: 14 }}>
      <Space wrap size={[10, 10]} style={{ width: '100%' }}>
        <Input allowClear prefix={<SearchOutlined />} placeholder="Search any word, order, account…" value={q} onChange={e => setQ(e.target.value)} style={{ width: phone ? 'calc(100vw - 150px)' : 300, maxWidth: '100%' }} aria-label="Search" />
        {phone && <Badge count={Object.keys(f.state).filter(k => k !== 'q').length}><Button icon={<FilterOutlined />} onClick={() => setOpen(!open)} aria-expanded={open}>Filters</Button></Badge>}
        {(!phone || open) && defs.map(d => (
          <SmartSelect key={d.key} multiple list={LIST_OF[d.key]} addable={!!LIST_OF[d.key]} placeholder={d.label} aria-label={d.label} width={undefined} style={{ minWidth: phone ? 'calc(100vw - 70px)' : d.width ?? 170, width: 'auto' }}
            value={f.state[d.key] || []} onChange={(v: string[]) => f.set(d.key, v)}
            options={withLists(d, lists).map(o => ({ value: o.value, label: o.label, text: o.label, count: o.count }))} />
        ))}
        {(!phone || open) && <Tooltip title="Keep this filter as a named view on this device"><Button icon={<SaveOutlined />} onClick={save}>Save view</Button></Tooltip>}
        {views.length > 0 && <Dropdown menu={{ items: views.map(v => ({ key: v.name, label: v.name })), onClick: e => { const v = views.find(x => x.name === e.key); if (v) { f.setAll(v.f); setQ(v.f.q?.[0] || ''); } } }}><Button>My views ▾</Button></Dropdown>}
      </Space>
      <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 15 }}>
        <span style={{ fontWeight: 600 }}>{shown === total ? `${total} row${total === 1 ? '' : 's'}` : `${shown} of ${total} row${total === 1 ? '' : 's'}`}</span>
        {chips.map(c => <Tag key={c.k + c.x} closable onClose={e => { e.preventDefault(); if (c.k === 'q') setQ(''); f.set(c.k, (f.state[c.k] || []).filter(y => y !== c.x)); }} style={{ fontSize: 14, padding: '2px 8px' }}>{c.label}</Tag>)}
        {chips.length > 0 && <Button size="small" type="link" icon={<ClearOutlined />} onClick={() => { setQ(''); f.clear(); }}>Clear all</Button>}
      </div>
    </div>
  );
}

export const optionsOf = <T,>(rows: T[], get: (r: T) => string, label?: (v: string) => string) => {
  const m = new Map<string, number>(); rows.forEach(r => { const v = get(r); if (v) m.set(v, (m.get(v) || 0) + 1); });
  return [...m.entries()].sort((a, b) => (label ? label(a[0]) : a[0]).localeCompare(label ? label(b[0]) : b[0])).map(([value, count]) => ({ value, label: label ? label(value) : value, count }));
};

// every VA, team, company and platform known to the tool is in its filter (with 0 when no row has it yet), not only the ones in the table
function withLists(d: FilterDef, lists: ReturnType<typeof useLists>) {
  const k = KEY_KIND[d.key]; if (!k || k === 'account' || !lists) return d.options;
  const have = new Set(d.options.map(o => o.value)); return [...d.options, ...listValues(lists, k).filter(v => v && !have.has(v)).map(v => ({ value: v, label: v, count: 0 }))];
}
