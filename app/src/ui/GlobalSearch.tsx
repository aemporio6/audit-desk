import { AutoComplete, Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../engine/data';
import { useReg } from './SmartSelect';
import { call } from '../engine/bridge';
type Hit = { g: string; t: string; s: string; go: { view: string; acct?: string; month?: string; oq?: string }; close?: boolean };
const goTo = (h: Hit) => h.go.view === 'audit' ? `/audit/${encodeURIComponent(h.go.acct || '')}/${h.go.month}${h.go.oq ? '?q=' + encodeURIComponent(h.go.oq) : ''}` : h.go.view === 'stock' ? '/stock?q=' + encodeURIComponent(h.t) : h.go.view === 'issues' ? '/todo' : '/import?q=' + encodeURIComponent(h.t);
import { BrandLabel } from './Brand';

// v3.44.0 – one search box at the top of every screen: screens, accounts (shops), VAs, platforms, teams, companies, suppliers and
// every list value the tool knows. A value added in any dropdown shows here at once. Press "/" to jump into it.
const LIST_ROUTE: Record<string, (v: string) => string> = {
  VA: v => '/accounts?va=' + encodeURIComponent(v), Team: v => '/accounts?team=' + encodeURIComponent(v),
  Platform: v => '/accounts?platform=' + encodeURIComponent(v), Company: v => '/accounts?q=' + encodeURIComponent(v),
  Supplier: () => '/stock', Type: v => '/accounts?type=' + encodeURIComponent(v),
};
const norm = (s: string) => s.toLowerCase().replace(/[\s.\-_]/g, '');

export function GlobalSearch({ screens, width = 300 }: { screens: Record<string, string>; width?: number | string }) {
  const { board } = useData(); const reg = useReg(); const nav = useNavigate(); const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[]>([]); const ref = useRef<any>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); ref.current?.focus(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  useEffect(() => { if (q.trim().length < 2) { setHits([]); return; } const t = setTimeout(() => call<Hit[]>('search', q).then(setHits).catch(() => setHits([])), 220); return () => clearTimeout(t); }, [q]);
  const all = useMemo(() => {
    const out: { group: string; text: string; sub?: string; to: string; brand?: string }[] = [];
    Object.entries(screens).forEach(([to, t]) => to !== '/audit' && out.push({ group: 'Screens', text: t, to }));
    (board?.accounts ?? []).forEach(a => out.push({ group: 'Accounts (shops)', text: a.name, sub: [a.platform, a.va].filter(Boolean).join(' · '), to: '/accounts?q=' + encodeURIComponent(a.name), brand: a.platform }));
    const seen = new Set(out.map(o => o.group + o.text));
    Object.entries(reg?.lists ?? {}).forEach(([l, vals]) => vals.forEach(v => { const g = l === 'VA' ? 'VAs' : l; if (!v || seen.has(g + v)) return; seen.add(g + v); out.push({ group: g, text: v, to: (LIST_ROUTE[l] ?? (() => '/lists'))(v), brand: l === 'Platform' ? v : undefined }); }));
    [...new Set((board?.accounts ?? []).map(a => a.va).filter(Boolean))].forEach(v => { if (!seen.has('VAs' + v)) { seen.add('VAs' + v); out.push({ group: 'VAs', text: v, to: LIST_ROUTE.VA(v) }); } });
    return out;
  }, [board, reg, screens]);
  const options = useMemo(() => {
    const n = norm(q); if (!n) return [];
    const hit = all.filter(o => norm(o.text + ' ' + (o.sub ?? '')).includes(n)).sort((a, b) => Number(!norm(a.text).startsWith(n)) - Number(!norm(b.text).startsWith(n)));
    const groups = new Map<string, typeof hit>(); hit.forEach(o => { const g = groups.get(o.group) ?? []; if (g.length < 6) g.push(o); groups.set(o.group, g); });
    const res = [...groups.entries()].map(([g, list]) => ({ label: <b>{g}</b>, options: list.map(o => ({ value: o.group + '\u0001' + o.text + '\u0001' + o.to,
      label: <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><BrandLabel text={o.brand ?? o.text}>{o.text}</BrandLabel>{o.sub && <span style={{ color: '#7a8796' }}>{o.sub}</span>}</div> })) }));
    const eg = new Map<string, Hit[]>(); hits.forEach(h => { const g = eg.get(h.g) ?? []; if (g.length < 6) g.push(h); eg.set(h.g, g); });
    const er = [...eg.entries()].map(([g, list]) => ({ label: <b>{g}</b>, options: list.map(h => ({ value: 'E\u0001' + h.t + '\u0001' + goTo(h),
      label: <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span>{h.close ? '≈ ' : ''}{h.t}</span><span style={{ color: '#7a8796', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{h.s}</span></div> })) }));
    if (res.length || er.length) return [...res, ...er];
    return [{ label: <b>Nothing found</b>, options: [{ value: 'N\u0001\u0001' + window.location.hash.slice(1), disabled: true, label: <span>Nothing found for “{q}”. Try fewer letters.</span> }] }];
  }, [q, all, hits]);
  return <AutoComplete ref={ref} value={q} options={options} onSearch={setQ} popupMatchSelectWidth={420} style={{ width }}
    onSelect={(v: string) => { const to = v.split('\u0001')[2]; setQ(''); nav(to); }}>
    <Input prefix={<SearchOutlined />} allowClear placeholder="Search anything  ( / )" aria-label="Search the whole tool" />
  </AutoComplete>;
}
