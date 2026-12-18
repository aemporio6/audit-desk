import { useEffect, useState } from 'react';
import { Alert, Button, Card, Collapse, Popconfirm, Progress, Space, Table, Tag, Typography, message } from 'antd';
import { CheckOutlined, CloseOutlined, ThunderboltOutlined, UndoOutlined } from '@ant-design/icons';
import { useData } from '../engine/data';
import { getFixes, fixUse, fixNo, fixUndo, money, monthName, type Fix, type Fixes as FX } from '../engine/bridge';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';

// Fix it for me: for every sold order without a cost the tool finds the most likely answer (the AliExpress order with the
// same postcode / buyer / date, or what the same product cost before). One tap uses it; Undo takes it back. Nothing is hidden.
export default function Fixes() {
  const { board, reload } = useData(); const f = useFilters(['acct', 'kind', 'sure']); const [D, setD] = useState<FX | null>(null); const [busy, setBusy] = useState(false);
  const load = () => getFixes().then(setD).catch(() => setD({ list: [], mine: [] }));
  useEffect(() => { load(); }, [board?.at]);
  const rows = D?.list ?? [];
  const get = { acct: (x: Fix) => x.acct, kind: (x: Fix) => x.kind, sure: (x: Fix) => x.sure >= 90 ? 'high' : x.sure >= 70 ? 'mid' : 'low' };
  const shown = match(rows, f.state, get, x => [x.order, x.acctName, x.title, x.why, x.ae].join(' '));
  const after = () => { load(); reload(); };
  const use = async (x: Fix) => { await fixUse(x); message.success({ content: <span>Cost {money(x.cost)} set for {x.order}. <Button size="small" type="link" onClick={async () => { await fixUndo(x.order); after(); }}>Undo</Button></span>, duration: 6 }); after(); };
  const high = shown.filter(x => x.sure >= 90);
  const useAll = async () => { setBusy(true); for (const x of high) await fixUse(x); setBusy(false); message.success(`${high.length} costs set. Each can be taken back below.`); after(); };
  const names = Object.fromEntries(rows.map(x => [x.acct, x.acctName]));
  return (
    <Page title="Fix it for me" help="Fix it for me" sub="Orders without a cost, with the most likely answer. Use it with one tap – the audit is worked out again at once. Undo any time."
      extra={<Popconfirm title={`Use all ${high.length} suggestions that are 90% sure or more?`} description="Each one is logged and can be taken back." onConfirm={useAll} okText="Use them" disabled={!high.length}>
        <Button type="primary" icon={<ThunderboltOutlined />} loading={busy} disabled={!high.length}>Use all 90%+ sure ({high.length})</Button></Popconfirm>}>
      {D && !rows.length && <Alert type="success" showIcon message="Nothing to fix here – every sold order has a cost, or no likely answer was found." style={{ marginBottom: 16 }} />}
      <Card>
        <FilterBar screen="fixes" f={f} total={rows.length} shown={shown.length} defs={[
          { key: 'acct', label: 'Account', options: optionsOf(rows, get.acct, v => names[v] ?? v), width: 200 },
          { key: 'kind', label: 'Found by', options: optionsOf(rows, get.kind, v => v === 'ae' ? 'AliExpress order' : 'Same product before') },
          { key: 'sure', label: 'How sure', options: optionsOf(rows, get.sure, v => ({ high: '90% or more', mid: '70–89%', low: 'Below 70%' } as Record<string, string>)[v]) },
        ]} />
        <Table rowKey={x => x.order + x.ae} dataSource={shown} loading={!D} pagination={{ pageSize: 25 }} scroll={{ x: 1250 }}
          columns={[
            { title: 'Order · item', key: 'o', width: 320, render: (_, x) => <><Typography.Text strong copyable>{x.order}</Typography.Text> <Typography.Text type="secondary">{x.acctName} · {x.month ? monthName(x.month) : x.date}</Typography.Text><br /><Typography.Text style={{ fontSize: 14 }} ellipsis={{ tooltip: x.title }}>{x.title}</Typography.Text></> },
            { title: 'Sale', dataIndex: 'sale', width: 100, align: 'right', render: money },
            { title: 'Suggested cost', dataIndex: 'cost', width: 130, align: 'right', render: (v: number, x) => <b style={{ color: v > x.sale ? '#b4271f' : undefined }}>{money(v)}</b> },
            { title: 'How sure', dataIndex: 'sure', width: 140, sorter: (a, b) => a.sure - b.sure, defaultSortOrder: 'descend', render: (v: number) => <Progress percent={v} size="small" strokeColor={v >= 90 ? '#1c7a44' : v >= 70 ? '#b26a00' : '#b4271f'} /> },
            { title: 'Why', dataIndex: 'why', width: 320, render: (v: string, x) => <><Tag>{x.kind === 'ae' ? 'AliExpress order' : 'Same product before'}</Tag> <Typography.Text type="secondary">{v}</Typography.Text></> },
            { title: '', key: 'a', width: 200, fixed: 'right', render: (_, x) => <Space><Button type="primary" icon={<CheckOutlined />} onClick={() => use(x)}>Use it</Button><Button icon={<CloseOutlined />} onClick={async () => { await fixNo(x); message.info('Not suggested again.'); after(); }} aria-label="Not right" /></Space> },
          ]} />
      </Card>
      {(D?.mine.length ?? 0) > 0 && <Collapse style={{ marginTop: 16 }} items={[{ key: 'm', label: <b>Costs you chose ({D!.mine.length}) – take any back</b>, children:
        <Table size="small" rowKey="order" dataSource={D!.mine} pagination={{ pageSize: 20, hideOnSinglePage: true }} columns={[{ title: 'Order', dataIndex: 'order' }, { title: 'Cost', dataIndex: 'cost', align: 'right', render: money }, { title: 'Why', dataIndex: 'why' }, { title: 'By', key: 'b', render: (_, x) => `${x.by} · ${x.at.slice(0, 10)}` },
          { title: '', key: 'u', render: (_, x) => <Button size="small" icon={<UndoOutlined />} onClick={async () => { await fixUndo(x.order); message.success('Taken back.'); after(); }}>Take back</Button> }]} /> }]} />}
    </Page>
  );
}
