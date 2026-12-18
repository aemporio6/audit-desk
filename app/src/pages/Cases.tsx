import { useState } from 'react';
import { Button, Card, Table, Tag, Typography } from 'antd';
import { useData } from '../engine/data';
import { money, monthName, type Case } from '../engine/bridge';
import { Page } from './common';
import { FilterBar, match, optionsOf, useFilters } from '../ui/Filters';
import { CaseDrawer, type CaseSeed } from '../ui/CaseDrawer';

export default function Cases() {
  const { board } = useData(); const f = useFilters(['status', 'acct', 'decision']); const [seed, setSeed] = useState<CaseSeed | null>(null);
  const rows = board?.cases ?? []; const names = Object.fromEntries((board?.accounts ?? []).map(a => [a.id, a.name]));
  const get = { status: (c: Case) => c.status || 'open', acct: (c: Case) => c.acct, decision: (c: Case) => c.decision || '(none yet)' };
  const shown = match(rows, f.state, get, c => [c.title, names[c.acct], c.decision, ...c.notes.map(n => n.t)].join(' '));
  return (
    <Page title="Cases" help="Cases" sub="Items that needed a decision: what was found, what was decided, who and when. Kept with the month for ever.">
      <Card>
        <FilterBar screen="cases" f={f} total={rows.length} shown={shown.length} defs={[
          { key: 'status', label: 'Open or closed', options: optionsOf(rows, get.status, v => v === 'closed' ? 'Closed' : 'Open') },
          { key: 'acct', label: 'Account', options: optionsOf(rows, get.acct, v => names[v] ?? v), width: 200 },
          { key: 'decision', label: 'Decision', options: optionsOf(rows, get.decision), width: 220 },
        ]} />
        <Table rowKey="id" dataSource={shown} pagination={{ pageSize: 25 }} scroll={{ x: 900 }} locale={{ emptyText: 'No cases yet. Open one from a To do line with “Case”.' }}
          columns={[
            { title: 'Status', key: 's', width: 110, render: (_, c) => c.status === 'closed' ? <Tag color="success">Closed</Tag> : <Tag color="warning">Open</Tag> },
            { title: 'Account · month', key: 'a', width: 220, render: (_, c) => <><b>{names[c.acct] ?? c.acct}</b><br /><Typography.Text type="secondary">{monthName(c.month)}</Typography.Text></> },
            { title: 'Item', dataIndex: 'title' },
            { title: 'Money', dataIndex: 'money', width: 110, align: 'right', render: v => v ? money(v) : '' },
            { title: 'Decision', dataIndex: 'decision', width: 200 },
            { title: 'Last change', key: 'u', width: 150, sorter: (a, b) => (a.updated || '').localeCompare(b.updated || ''), render: (_, c) => (c.updated || c.created).slice(0, 10) },
            { title: '', key: 'o', width: 90, render: (_, c) => <Button onClick={() => setSeed({ key: c.key, caseId: c.id, acct: c.acct, acctName: names[c.acct] ?? c.acct, month: c.month, title: c.title, money: c.money })}>Open</Button> },
          ]} />
      </Card>
      <CaseDrawer seed={seed} onClose={() => setSeed(null)} />
    </Page>
  );
}
