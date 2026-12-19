import { Button, Divider, Input, Select, Space, Tag, Tooltip, message, type SelectProps } from 'antd';
import { CheckSquareOutlined, CloseSquareOutlined, PlusOutlined, StarFilled } from '@ant-design/icons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addListItem, call, type ListsData } from '../engine/bridge';
import { AddRow, KEY_KIND, type AddKind } from './AddNew';
import { BrandLabel } from './Brand';

// v3.44.0 (owner 19-12) – ONE dropdown for the whole app, so every dropdown works the same way:
//  · search inside it            · multi-select where more than one makes sense, with "All" and "None" buttons
//  · "Suggested" = the values this person picks most, shown first with a star
//  · "Add new" inside the list: the new value is saved in the tool's lists (the back end), selected at once, and from then
//    on shows in every dropdown, filter, the search and the Lists screen – one list, connected everywhere
//  · marketplace and service names carry their own logo
export type Opt = { value: string; label?: ReactNode; text?: string; count?: number };

let regCache: ListsData | null = null;
export function useReg() {
  const [d, setD] = useState<ListsData | null>(regCache);
  useEffect(() => { const load = () => call<ListsData>('lists').then(x => { regCache = x; setD(x); }).catch(() => { }); load(); window.addEventListener('ad-lists-changed', load); return () => window.removeEventListener('ad-lists-changed', load); }, []);
  return d;
}

const useKey = (list: string) => 'ad4-use-' + list;
const readUse = (list: string): Record<string, number> => { try { return JSON.parse(localStorage.getItem(useKey(list)) || '{}'); } catch { return {}; } };
const noteUse = (list: string, vals: string[]) => { try { const u = readUse(list); vals.forEach(v => { u[v] = (u[v] || 0) + 1; }); localStorage.setItem(useKey(list), JSON.stringify(u)); } catch { /* fine */ } };

interface Props extends Omit<SelectProps, 'options' | 'value' | 'onChange' | 'mode'> {
  /** the tool's list this dropdown reads from and adds to (VA, Team, Company, Platform, account, Supplier, Person, Decision, Type, VAT …) */
  list?: string;
  options?: (Opt | string)[];
  value?: string | string[] | null;
  onChange?: (v: any) => void;
  multiple?: boolean;
  /** false = a fixed system list (months, file columns): no "Add new" */
  addable?: boolean;
  width?: number | string;
  /** what "Add new" says, e.g. "supplier" */
  noun?: string;
}

export function SmartSelect({ list, options = [], value, onChange, multiple, addable = !!list, width, noun, placeholder, style, ...rest }: Props) {
  const reg = useReg(); const [nv, setNv] = useState(''); const [busy, setBusy] = useState(false); const [use, setUse] = useState(() => list ? readUse(list) : {});
  const kind: AddKind | undefined = list ? (KEY_KIND[list] ?? KEY_KIND[list.toLowerCase()]) : undefined;
  const all = useMemo(() => {
    const m = new Map<string, Opt>();
    options.forEach(o => { const x = typeof o === 'string' ? { value: o } : o; if (x.value != null && x.value !== '') m.set(String(x.value), x); });
    if (list && reg?.lists) { const name = Object.keys(reg.lists).find(k => k.toLowerCase() === list.toLowerCase()); (name ? reg.lists[name] : []).forEach(v => { if (v && !m.has(v)) m.set(v, { value: v }); }); }
    const arr = [...m.values()];
    const top = Object.entries(use).filter(([v]) => m.has(v)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([v]) => v);
    return arr.map(o => ({ ...o, star: top.includes(o.value) })).sort((a, b) => (Number(b.star) - Number(a.star)));
  }, [options, reg, list, use]);
  const vals = multiple ? (Array.isArray(value) ? value : value ? [value] : []) : value;
  const change = (v: any) => { if (list) { noteUse(list, (Array.isArray(v) ? v : [v]).filter(Boolean)); setUse(readUse(list)); } onChange?.(v); };
  const picked = (name: string) => { if (multiple) change([...new Set([...(vals as string[]), name])]); else change(name); };
  const addGeneric = async () => {
    const name = nv.trim(); if (!name || busy || !list) return; setBusy(true);
    try { const r = await addListItem(list, name); if (!r.ok) { message.error((r.why || ['Not added']).join(' ')); return; }
      message.success(`Added: ${name}`); setNv(''); window.dispatchEvent(new Event('ad-lists-changed')); picked(name);
    } finally { setBusy(false); }
  };
  const label = (o: Opt & { star?: boolean }) => <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>{o.star && <Tooltip title="You pick this often"><StarFilled style={{ color: '#d4a017', fontSize: 12 }} /></Tooltip>}
      {typeof o.label === 'string' || o.label == null ? <BrandLabel text={String(o.label ?? o.value)} /> : o.label}</span>
    {o.count != null && <span style={{ color: '#7a8796' }}>{o.count}</span>}</span>;
  return <Select {...rest} mode={multiple ? 'multiple' : undefined} showSearch allowClear={rest.allowClear ?? true} maxTagCount={multiple ? 'responsive' : undefined}
    placeholder={placeholder} style={{ width: width ?? '100%', ...style }} value={vals ?? undefined} onChange={change}
    optionFilterProp="text" popupMatchSelectWidth={false} dropdownStyle={{ minWidth: Math.max(300, addable && kind === 'account' ? 420 : 300) }}
    options={all.map(o => ({ value: o.value, text: (o.text ?? (typeof o.label === 'string' ? o.label : o.value)) as string, label: label(o) }))}
    labelRender={p => <BrandLabel text={String(all.find(o => o.value === p.value)?.text ?? (typeof all.find(o => o.value === p.value)?.label === 'string' ? all.find(o => o.value === p.value)?.label : p.value))} size={16} />}
    dropdownRender={menu => <>
      {multiple && all.length > 1 && <div onMouseDown={e => e.preventDefault()} style={{ display: 'flex', gap: 6, padding: '4px 8px 6px' }}>
        <Button size="small" icon={<CheckSquareOutlined />} onClick={() => change(all.map(o => o.value))}>All ({all.length})</Button>
        <Button size="small" icon={<CloseSquareOutlined />} onClick={() => change([])}>None</Button>
        {(vals as string[]).length > 0 && <Tag style={{ marginLeft: 'auto', alignSelf: 'center' }}>{(vals as string[]).length} chosen</Tag>}</div>}
      {menu}
      {addable && list && (kind ? <AddRow kind={kind} onAdded={(n, id) => picked(kind === 'account' && id && all.some(o => /^[a-z0-9_-]{6,}$/i.test(o.value) && o.value !== o.text) ? id : n)} />
        : <div onMouseDown={e => e.stopPropagation()}><Divider style={{ margin: '6px 0' }} /><Space style={{ padding: '0 8px 8px' }}>
          <Input placeholder={`New ${noun ?? list.toLowerCase()}`} value={nv} onChange={e => setNv(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') addGeneric(); }} style={{ width: 200 }} aria-label={`New ${noun ?? list}`} />
          <Button type="primary" icon={<PlusOutlined />} onClick={addGeneric} disabled={!nv.trim()} loading={busy}>Add</Button></Space></div>)}
    </>} />;
}
