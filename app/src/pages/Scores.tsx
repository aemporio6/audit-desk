import { Card, Progress, Table, Tag, Typography } from 'antd';
import { useData } from '../engine/data';
import { Page } from './common';

// VA report card: one score out of 100 per VA from what the tool sees in the months shown.
// 100 − 10 per mistake − 5 per late file − 2 per item to check − 5 per open case (never below 0). Weights are shown.
export const W = { bad: 10, late: 5, warn: 2, cases: 5 };
export default function Scores() {
  const { board } = useData();
  const B = board; if (!B) return <Page title="VA scores" help="VA scores">{null}</Page>;
  const vas = [...new Set(B.accounts.map(a => a.va || '(no VA)'))];
  const accVa = Object.fromEntries(B.accounts.map(a => [a.id, a.va || '(no VA)']));
  const rows = vas.map(va => { const shops = B.accounts.filter(a => (a.va || '(no VA)') === va); const ids = new Set(shops.map(a => a.id));
    const bad = B.todo.filter(x => ids.has(x.acct) && x.type === 'bad').length, warn = B.todo.filter(x => ids.has(x.acct) && x.type === 'warn').length, cannot = B.todo.filter(x => ids.has(x.acct) && x.type === 'cannot').length;
    const miss = B.missing.filter(x => ids.has(x.acct)), late = miss.filter(x => (x.lateDays ?? 0) > 0).length; const cases = (B.cases ?? []).filter(c => accVa[c.acct] === va && c.status !== 'closed').length;
    const clean = B.cells.filter(c => ids.has(c.acct) && (c.status === 'green' || c.status === 'lock')).length, cells = B.cells.filter(c => ids.has(c.acct)).length;
    const score = Math.max(0, 100 - W.bad * (bad + cannot) - W.late * late - W.warn * warn - W.cases * cases);
    return { va, shops: shops.map(s => s.name), bad: bad + cannot, warn, late, miss: miss.length, cases, clean, cells, score, worst: bad + cannot ? 'Mistakes in the files' : late ? 'Files sent late' : warn ? 'Things to check' : cases ? 'Open cases' : '' }; })
    .sort((a, b) => a.score - b.score);
  const col = (s: number) => s >= 90 ? '#1c7a44' : s >= 70 ? '#b26a00' : '#b4271f';
  return (
    <Page title="VA scores" help="VA scores" sub={`One score out of 100 per VA for the months shown. 100 − ${W.bad} per mistake − ${W.late} per late file − ${W.warn} per thing to check − ${W.cases} per open case.`}>
      <Card>
        <Table rowKey="va" dataSource={rows} pagination={false} scroll={{ x: 1000 }}
          columns={[
            { title: 'VA', dataIndex: 'va', width: 180, render: (v: string) => <b>{v}</b> },
            { title: 'Score', dataIndex: 'score', width: 200, sorter: (a, b) => a.score - b.score, render: (s: number) => <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><b style={{ fontSize: 22, color: col(s), minWidth: 40 }}>{s}</b><Progress percent={s} showInfo={false} strokeColor={col(s)} style={{ margin: 0 }} /></div> },
            { title: 'Shops', key: 'sh', render: (_, r) => <>{r.shops.slice(0, 6).map(n => <Tag key={n}>{n}</Tag>)}{r.shops.length > 6 ? <Tag>+{r.shops.length - 6}</Tag> : null}</> },
            { title: 'Mistakes', dataIndex: 'bad', width: 100, align: 'right', render: (v: number) => v ? <b style={{ color: '#b4271f' }}>{v}</b> : 0 },
            { title: 'Late files', dataIndex: 'late', width: 100, align: 'right', render: (v: number, r) => v ? <b style={{ color: '#b4271f' }}>{v}</b> : r.miss ? `0 (${r.miss} due)` : 0 },
            { title: 'To check', dataIndex: 'warn', width: 100, align: 'right' },
            { title: 'Open cases', dataIndex: 'cases', width: 110, align: 'right' },
            { title: 'Clean months', key: 'c', width: 130, render: (_, r) => `${r.clean} of ${r.cells}` },
            { title: 'Work on first', dataIndex: 'worst', width: 180, render: (v: string) => v ? <Tag color="warning">{v}</Tag> : <Tag color="success">Keep it up</Tag> },
          ]} />
        <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>The score only uses what the tool can see: the To do list, late files, and open cases. It changes as soon as something is fixed.</Typography.Paragraph>
      </Card>
    </Page>
  );
}
