import { AutoComplete, Button, Card, Col, DatePicker, Form, Input, InputNumber, Modal, Row, Select, Statistic, Table, Tabs, Tag, Typography, message, Popconfirm } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import { call, money, type Res, type StockData } from '../engine/bridge';
import { useData } from '../engine/data';
import { Page } from './common';
import { SmartSelect } from '../ui/SmartSelect';
import { FilterBar, match, useFilters } from '../ui/Filters';

// Stock (old screen, improved): own stock = stock in − sold on eBay (sold units come from the eBay reports by themselves),
// value left and cost of sold by FIFO, negative stock flagged, stock-in entries with add (+ new supplier) and remove.
export default function Stock() {
  const { board, reload } = useData(); const [d, setD] = useState<StockData | null>(null); const [open, setOpen] = useState(false); const [form] = Form.useForm();
  const load = () => call<StockData>('stock').then(setD).catch(() => setD({ rows: [], ins: [], suppliers: [], skus: [] }));
  useEffect(() => { load(); }, [board?.at]);
  const f = useFilters(['state']); const st = (r: StockData['rows'][0]) => r.negative ? 'Negative' : r.left === 0 ? 'Sold out' : 'In stock';
  const rows = d?.rows ?? []; const shown = match(rows, f.state, { state: st }, r => r.sku).sort((a, b) => Number(b.negative) - Number(a.negative) || a.sku.localeCompare(b.sku));
  const val = rows.reduce((t, r) => t + Math.max(0, r.value), 0);
  const save = async () => { const v = await form.validateFields(); const r = await call<Res>('stockAdd', JSON.stringify({ ...v, date: v.date ? v.date.format('YYYY-MM-DD') : undefined, supplier: (Array.isArray(v.supplier) ? v.supplier[0] : v.supplier) || '' })); if (!r.ok) { message.error((r.why || ['Not saved']).join(' ')); return; } message.success(`Stock in saved: ${v.qty} × ${v.sku}`); setOpen(false); form.resetFields(); load(); reload(); };
  const del = async (i: number) => { const r = await call<Res>('stockDel', i); if (r.ok) { message.success('Removed'); load(); reload(); } };
  return (
    <Page title="Stock" help="Stock" sub="Own stock (SKUs like B4-…, B240-…, and everything an Own stock account sells). Stock in − sold on eBay = left. Sold units come from the eBay reports by themselves."
      extra={<Button type="primary" size="large" icon={<PlusOutlined />} onClick={() => setOpen(true)}>Stock in</Button>}>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={8}><Card><Statistic title="SKUs" value={rows.length} /></Card></Col>
        <Col xs={12} sm={8}><Card><Statistic title="Stock value left" value={money(val)} /></Card></Col>
        <Col xs={24} sm={8}><Card><Statistic title="Negative stock" value={rows.filter(r => r.negative).length} valueStyle={{ color: rows.some(r => r.negative) ? '#b4271f' : undefined }} /></Card></Col>
      </Row>
      <Card>
        <Tabs items={[
          { key: 'sku', label: 'By SKU', children: <>
            <FilterBar screen="stock" f={f} total={rows.length} shown={shown.length} defs={[{ key: 'state', label: 'State', options: ['Negative', 'Sold out', 'In stock'].map(v => ({ value: v, label: v, count: rows.filter(r => st(r) === v).length })) }]} />
            <Table rowKey="sku" loading={!d} dataSource={shown} pagination={{ pageSize: 100, hideOnSinglePage: true }} scroll={{ x: 760 }} columns={[
              { title: 'SKU', dataIndex: 'sku', render: (v: string) => <b>{v}</b> },
              { title: 'In', dataIndex: 'inQty', align: 'right', sorter: (a, b) => a.inQty - b.inQty },
              { title: 'Sold', dataIndex: 'soldQty', align: 'right', sorter: (a, b) => a.soldQty - b.soldQty },
              { title: 'Left', dataIndex: 'left', align: 'right', sorter: (a, b) => a.left - b.left, render: (v: number, r) => r.negative ? <Tag color="error" style={{ fontWeight: 700 }}>{v}</Tag> : v },
              { title: 'Value left', dataIndex: 'value', align: 'right', sorter: (a, b) => a.value - b.value, render: money },
              { title: 'Cost of sold (FIFO)', dataIndex: 'cogs', align: 'right', render: money },
            ]} />
            {rows.some(r => r.negative) && <Typography.Paragraph type="danger" style={{ marginTop: 10 }}>Negative stock means more was sold than came in: a stock-in entry is missing, or the SKU on eBay differs from the stock list.</Typography.Paragraph>}
          </> },
          { key: 'in', label: `Stock-in entries (${d?.ins.length ?? 0})`, children: <Table rowKey="i" dataSource={d?.ins ?? []} pagination={{ pageSize: 50, hideOnSinglePage: true }} scroll={{ x: 760 }} columns={[
            { title: 'Date', dataIndex: 'date', sorter: (a, b) => a.date.localeCompare(b.date), defaultSortOrder: 'descend' },
            { title: 'SKU', dataIndex: 'sku', render: (v: string) => <b>{v}</b> },
            { title: 'Qty', dataIndex: 'qty', align: 'right' },
            { title: 'Unit cost', dataIndex: 'cost', align: 'right', render: money },
            { title: 'Supplier', dataIndex: 'supplier' },
            { title: 'Invoice', dataIndex: 'inv', render: (v: string) => v ? <a href={v} target="_blank" rel="noopener noreferrer">Open</a> : '' },
            { title: '', key: 'x', render: (_, r) => <Popconfirm title={`Remove ${r.qty} × ${r.sku}?`} okText="Remove" onConfirm={() => del(r.i)}><Button danger>Remove</Button></Popconfirm> },
          ]} /> },
        ]} />
      </Card>
      <Modal open={open} title="Stock in" okText="Save" onOk={save} onCancel={() => setOpen(false)} destroyOnClose>
        <Typography.Paragraph type="secondary">Unit cost = item + VAT + shipping + packaging + warehouse fee, per unit.</Typography.Paragraph>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item name="sku" label="SKU" rules={[{ required: true, message: 'Write or pick the SKU' }]}><AutoComplete options={(d?.skus ?? []).map(s => ({ value: s }))} filterOption={(i, o) => String(o?.value).toLowerCase().includes(i.toLowerCase())} placeholder="B-…" /></Form.Item>
          <Row gutter={12}><Col span={12}><Form.Item name="qty" label="Quantity" rules={[{ required: true, message: 'How many?' }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="cost" label="Unit cost (£)" rules={[{ required: true, message: 'Cost per unit' }]}><InputNumber min={0} step={0.01} style={{ width: '100%' }} /></Form.Item></Col></Row>
          <Row gutter={12}><Col span={12}><Form.Item name="date" label="Date"><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="supplier" label="Supplier (pick or type a new one)"><SmartSelect options={d?.suppliers ?? []} list="Supplier" noun="supplier" /></Form.Item></Col></Row>
          <Form.Item name="inv" label="Invoice link (optional)"><Input placeholder="https://drive.google.com/…" /></Form.Item>
        </Form>
      </Modal>
    </Page>
  );
}
