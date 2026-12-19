import { useEffect, useState } from 'react';
import { Alert, Card, Select, Table, Tag, Typography } from 'antd';
import { getBoard, money, monthName, type Board } from '../engine/bridge';
import { useData } from '../engine/data';
import { SmartSelect } from '../ui/SmartSelect';
import { Page } from './common';

// Trends: profit per account month by month (older months too), with an alert when profit falls hard or turns to a loss.
export default function Trends() {
  const { board } = useData(); const [B, setB] = useState<Board | null>(null); const [pick, setPick] = useState<string[]>([]);
  useEffect(() => { getBoard(true).then(setB).catch(() => setB(null)); }, [board?.at]);
  if (!B) return <Page title="Trends" help="Trends"><Card loading /></Page>;
  const months = B.months; const cell = new Map(B.cells.map(c => [c.acct + '|' + c.month, c.profit]));
  const accs = B.accounts.filter(a => months.some(m => cell.has(a.id + '|' + m)));
  const total = months.map(m => accs.reduce((s, a) => s + (cell.get(a.id + '|' + m) ?? 0), 0));
  const shown = pick.length ? accs.filter(a => pick.includes(a.id)) : [];
  const series = [{ name: 'All accounts', v: total, c: '#1d4f91' }, ...shown.map((a, i) => ({ name: a.name, v: months.map(m => cell.get(a.id + '|' + m) ?? null), c: ['#0f7c8a', '#b26a00', '#6b4fbb', '#1c7a44', '#b4271f'][i % 5] }))];
  const all = series.flatMap(s => s.v.filter((x): x is number => x != null)); const max = Math.max(1, ...all), min = Math.min(0, ...all);
  const Wd = 900, Ht = 280, P = 56, x = (i: number) => P + 20 + (months.length < 2 ? 0 : i * (Wd - P - 80) / (months.length - 1)), y = (v: number) => 20 + (Ht - 50) * (1 - (v - min) / (max - min || 1));
  const alerts = accs.flatMap(a => { const v = months.map(m => cell.get(a.id + '|' + m)); const L: { a: string; m: string; t: string; bad: boolean }[] = [];
    for (let i = 1; i < v.length; i++) { const p = v[i - 1], c = v[i]; if (p == null || c == null) continue; if (c < 0 && p >= 0) L.push({ a: a.name, m: months[i], t: `Turned to a loss: ${money(p)} → ${money(c)}`, bad: true }); else if (p > 5000 && c < p * 0.7) L.push({ a: a.name, m: months[i], t: `Profit down ${Math.round(100 - 100 * c / p)}%: ${money(p)} → ${money(c)}`, bad: false }); }
    return L; });
  return (
    <Page title="Trends" help="Trends" sub="Profit month by month. Pick accounts to compare them with the total.">
      {alerts.length > 0 && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`${alerts.length} account-month${alerts.length > 1 ? 's' : ''} where profit fell hard or turned to a loss`} description={<ul style={{ margin: 0, paddingLeft: 18 }}>{alerts.slice(0, 8).map((x, i) => <li key={i}><b>{x.a}</b> · {monthName(x.m)}: {x.t}</li>)}</ul>} />}
      <Card style={{ marginBottom: 16 }} extra={<SmartSelect multiple maxCount={5} addable={false} placeholder="Compare accounts (up to 5)" width="min(320px, 55vw)" value={pick} onChange={(v: string[]) => setPick((v || []).slice(0, 5))} options={accs.map(a => ({ value: a.id, label: a.name, text: a.name }))} />} title="Profit per month">
        <svg viewBox={`0 0 ${Wd} ${Ht}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="Profit per month">
          {[0, 0.25, 0.5, 0.75, 1].map(t => { const v = min + t * (max - min); return <g key={t}><line x1={P} x2={Wd - 10} y1={y(v)} y2={y(v)} stroke="#e3e8ee" /><text x={P - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#5b6877">{money(Math.round(v)).replace('.00', '')}</text></g>; })}
          {min < 0 && <line x1={P} x2={Wd - 10} y1={y(0)} y2={y(0)} stroke="#5b6877" />}
          {months.map((m, i) => <text key={m} x={x(i)} y={Ht - 8} textAnchor="middle" fontSize="12" fill="#5b6877">{monthName(m)}</text>)}
          {series.map(s => { const pts = s.v.map((v, i) => v == null ? null : [x(i), y(v)] as const).filter(Boolean) as (readonly [number, number])[];
            return <g key={s.name}><polyline fill="none" stroke={s.c} strokeWidth={s.name === 'All accounts' ? 3 : 2} points={pts.map(p => p.join(',')).join(' ')} />{pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={4} fill={s.c}><title>{s.name}: {money(s.v.filter(v => v != null)[i] as number)}</title></circle>)}</g>; })}
        </svg>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>{series.map(s => <span key={s.name}><span style={{ display: 'inline-block', width: 14, height: 4, background: s.c, marginRight: 6, verticalAlign: 'middle' }} />{s.name}</span>)}</div>
      </Card>
      <Card title="Every account, month by month">
        <Table rowKey="id" dataSource={accs} pagination={false} scroll={{ x: 200 + months.length * 130 }} size="middle"
          columns={[{ title: 'Account', dataIndex: 'name', fixed: 'left', width: 200, render: (v: string) => <b>{v}</b> },
            ...months.map((m, i) => ({ title: monthName(m), key: m, width: 130, align: 'right' as const, render: (_: unknown, a: { id: string }) => { const v = cell.get(a.id + '|' + m); const p = i ? cell.get(a.id + '|' + months[i - 1]) : undefined; if (v == null) return <Typography.Text type="secondary">–</Typography.Text>;
              return <span style={{ fontVariantNumeric: 'tabular-nums', color: v < 0 ? '#b4271f' : undefined, fontWeight: 600 }}>{money(v)}{p != null && p > 0 && v < p * 0.7 ? <Tag color="warning" style={{ marginLeft: 4 }}>↓</Tag> : null}</span>; } }))]} />
      </Card>
    </Page>
  );
}
