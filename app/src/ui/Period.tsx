import { DatePicker, Select, Space } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { presets, perText, type Per } from '../engine/hisab';

const KEY = 'ad4-period';
// the period is remembered on this device and is the same on the tiles and inside an account
export function usePeriod(): [Per, (p: Per) => void] {
  const [p, setP] = useState<Per>(() => { try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); return x && typeof x.from === 'string' && typeof x.to === 'string' ? x : { from: '', to: '' }; } catch { return { from: '', to: '' }; } });
  return [p, n => { setP(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* fine */ } }];
}

export function Period({ value, onChange, have, days, closed, phone }: { value: Per; onChange: (p: Per) => void; have: string[]; days: { first: string; last: string }; closed: string; phone?: boolean }) {
  const L = useMemo(() => presets(have, days, closed), [have.join(), days.last, closed]); const hit = L.find(x => x.p.from === value.from && x.p.to === value.to);
  const groups = [...new Set(L.map(x => x.g))];
  return <Space wrap size={[10, 10]} data-tour="period" style={{ width: phone ? '100%' : undefined }}>
    <Select showSearch optionFilterProp="label" aria-label="Period" style={{ width: phone ? 'calc(100vw - 48px)' : 330 }} value={hit ? hit.k : 'own'} popupMatchSelectWidth={false} listHeight={420}
      onChange={k => { const x = L.find(y => y.k === k); if (x) onChange(x.p); }} options={[...(hit ? [] : [{ label: 'Your own dates', options: [{ value: 'own', label: perText(value) }] }]), ...groups.map(g => ({ label: g, options: L.filter(x => x.g === g).map(x => ({ value: x.k, label: x.l })) }))]} />
    <DatePicker.RangePicker aria-label="Your own dates" allowClear inputReadOnly={phone} style={{ width: phone ? 'calc(100vw - 48px)' : 320 }} format="D MMM YYYY" placeholder={['From any day', 'To any day']}
      value={value.from && value.to ? [dayjs(value.from), dayjs(value.to)] : null} onChange={v => onChange(v && v[0] && v[1] ? { from: v[0].format('YYYY-MM-DD'), to: v[1].format('YYYY-MM-DD') } : { from: '', to: '' })} />
  </Space>;
}
