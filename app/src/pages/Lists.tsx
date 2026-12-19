import { Button, Card, Col, Empty, Input, List, Popconfirm, Row, Select, Space, Table, Tabs, Tag, Typography, message, Form } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { call, type ListsData, type Res } from '../engine/bridge';
import { useData } from '../engine/data';
import { Page } from './common';

// Lists & fields (old screen "Lists & fields", improved): every dropdown and filter uses these lists. Add, rename
// (renamed everywhere it is used) and remove (refused while an account still uses it, with how many), plus custom fields.
export default function Lists() {
  const { board, reload } = useData(); const [d, setD] = useState<ListsData | null>(null); const [tab, setTab] = useState('Team'); const [add, setAdd] = useState(''); const [q, setQ] = useState('');
  const load = () => call<ListsData>('lists').then(setD).catch(() => setD(null));
  useEffect(() => { load(); }, [board?.at]);
  const done = async (p: Promise<Res>, ok: string) => { const r = await p; if (!r.ok) { message.error((r.why || ['Not done']).join(' ')); return false; } message.success(ok); load(); reload(); return true; };
  const [ff] = Form.useForm();
  if (!d) return <Page title="Lists & fields" help="Lists">{null}</Page>;
  const names = Object.keys(d.lists);
  const listTab = (l: string) => { const L = d.lists[l].map((v, i) => ({ v, i, used: d.used[l]?.[v] ?? 0 })).filter(x => !q || x.v.toLowerCase().includes(q.toLowerCase()));
    return <>
      <Space.Compact style={{ width: '100%', maxWidth: 520, marginBottom: 12 }}>
        <Input size="large" placeholder={`Add to ${l}…`} value={add} onChange={e => setAdd(e.target.value)} onPressEnter={async () => { if (add.trim() && await done(call<Res>('listEdit', l, 'add', -1, add), `Added “${add.trim()}”`)) setAdd(''); }} />
        <Button size="large" type="primary" icon={<PlusOutlined />} onClick={async () => { if (add.trim() && await done(call<Res>('listEdit', l, 'add', -1, add), `Added “${add.trim()}”`)) setAdd(''); }}>Add</Button>
      </Space.Compact>
      <Input.Search allowClear placeholder="Find in this list" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 320, marginBottom: 12, display: 'block' }} />
      <List bordered dataSource={L} locale={{ emptyText: <Empty description="Nothing in this list yet" /> }} renderItem={x => (
        <List.Item actions={[x.used ? <Tag key="u">{x.used} account{x.used > 1 ? 's' : ''}</Tag> : <Tag key="u" color="default">not used</Tag>,
          <Popconfirm key="d" title={`Remove “${x.v}”?`} okText="Remove" onConfirm={() => done(call<Res>('listEdit', l, 'del', x.i, ''), `Removed “${x.v}”`)}><Button danger icon={<DeleteOutlined />} aria-label={`Remove ${x.v}`} /></Popconfirm>]}>
          <Typography.Text editable={{ tooltip: 'Rename (changes it everywhere)', onChange: v => { if (v.trim() && v !== x.v) done(call<Res>('listEdit', l, 'ren', x.i, v), `Renamed to “${v.trim()}” everywhere`); } }} style={{ fontSize: 16 }}>{x.v}</Typography.Text>
        </List.Item>)} />
    </>; };
  const fields = <Row gutter={[16, 16]}>
    <Col xs={24} lg={10}><Card title="Add a field" size="small"><Form form={ff} layout="vertical" initialValues={{ type: 'Dropdown', on: 'Accounts' }} onFinish={async v => { if (await done(call<Res>('fieldEdit', 'add', JSON.stringify({ ...v, options: String(v.options || '').split(',').map((s: string) => s.trim()).filter(Boolean) })), `Field “${v.name}” added`)) ff.resetFields(); }}>
      <Form.Item name="name" label="Field name" rules={[{ required: true, message: 'Give it a name' }]}><Input placeholder="e.g. Warehouse" /></Form.Item>
      <Form.Item name="type" label="Type"><Select options={['Text', 'Number', 'Date', 'Dropdown', 'Multi-select'].map(v => ({ value: v, label: v }))} /></Form.Item>
      <Form.Item name="on" label="Used on"><Select options={['Accounts', 'Issues'].map(v => ({ value: v, label: v }))} /></Form.Item>
      <Form.Item name="options" label="Options (for dropdowns, comma separated)"><Input placeholder="e.g. Manchester, London" /></Form.Item>
      <Button type="primary" htmlType="submit" icon={<PlusOutlined />}>Add field</Button></Form></Card></Col>
    <Col xs={24} lg={14}><Table rowKey="i" dataSource={d.fields} pagination={false} locale={{ emptyText: <Empty description="No custom fields yet" /> }} columns={[
      { title: 'Field', dataIndex: 'name', render: (v: string) => <b>{v}</b> }, { title: 'Type', dataIndex: 'type' }, { title: 'Used on', dataIndex: 'on' },
      { title: 'Options', dataIndex: 'options', render: (v: string[]) => v.map(o => <Tag key={o}>{o}</Tag>) },
      { title: '', key: 'x', render: (_, r) => <Popconfirm title={`Remove field “${r.name}”?`} okText="Remove" onConfirm={() => done(call<Res>('fieldEdit', 'del', JSON.stringify({ i: r.i })), 'Removed')}><Button danger>Remove</Button></Popconfirm> }]} /></Col>
  </Row>;
  return (
    <Page title="Lists & fields" help="Lists" sub="Every dropdown, filter and form uses these lists. Add here (or with “+ Add” in any dropdown) and it shows everywhere at once. A rename changes it on every account.">
      <Card><Tabs activeKey={tab} onChange={k => { setTab(k); setAdd(''); setQ(''); }} items={[...names.map(l => ({ key: l, label: `${l} (${d.lists[l].length})`, children: listTab(l) })), { key: '__fields', label: `Custom fields (${d.fields.length})`, children: fields }]} /></Card>
    </Page>
  );
}
