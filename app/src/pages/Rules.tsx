import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, InputNumber, Row, Switch, Typography, message } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { useData } from '../engine/data';
import { setRules, money } from '../engine/bridge';
import { Page } from './common';

// Rules the owner sets once: small-amount limit (materiality) and the month-end calendar. Every change is logged.
export default function Rules() {
  const { board, reload } = useData(); const [form] = Form.useForm(); const [busy, setBusy] = useState(false);
  useEffect(() => { if (board?.mat && board?.cal) form.setFieldsValue({ on: board.mat.on, line: board.mat.line / 100, monthPct: board.mat.monthPct, files: board.cal.files, review: board.cal.review, lock: board.cal.lock }); }, [board?.at]);
  const save = async () => { const v = await form.validateFields(); setBusy(true);
    const r = await setRules({ mat: { on: v.on, line: Math.round(v.line * 100), monthPct: v.monthPct }, cal: { files: v.files, review: v.review, lock: v.lock } });
    setBusy(false); if (r.ok) { message.success('Saved. The lists are worked out again.'); reload(); } else message.error((r.why || []).join(' '));
  };
  const day = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
  const v = Form.useWatch([], form) || {};
  return (
    <Page title="Rules" help="Rules" sub="Set these once. Every change is kept in the change log with who and when."
      extra={<Button type="primary" icon={<SaveOutlined />} loading={busy} onClick={save}>Save rules</Button>}>
      <Form form={form} layout="vertical" requiredMark={false} size="large">
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={12}><Card title="Small amounts clear by themselves">
            <Typography.Paragraph type="secondary">A “to check” item below the limit is cleared with a note, so you only look at what matters. <b>Mistakes are never cleared.</b> Cleared items stay visible under To do › Cleared by the rule.</Typography.Paragraph>
            <Form.Item name="on" label="Use the rule" valuePropName="checked" tooltip="Off: every small difference stays on the To do list."><Switch /></Form.Item>
            <Form.Item name="line" label="Limit per item (£)" rules={[{ required: true, type: 'number', min: 0, max: 100 }]} extra="Example: 2 = items of £2.00 or less clear. If you raise it, more items clear; if you lower it, more stay on the list.">
              <InputNumber min={0} max={100} step={0.5} precision={2} prefix="£" style={{ width: 180 }} /></Form.Item>
            <Form.Item name="monthPct" label="Most for one month (% of its sales)" rules={[{ required: true, type: 'number', min: 0, max: 5 }]} extra="Many small items can add up. Above this share of the month's sales, the rest stay on the list.">
              <InputNumber min={0} max={5} step={0.1} precision={1} suffix="%" style={{ width: 180 }} /></Form.Item>
            {board?.cleared && <Alert type="info" showIcon message={`Now: ${board.cleared.length} item${board.cleared.length === 1 ? '' : 's'} cleared by the rule, together ${money(board.cleared.reduce((s, x) => s + x.money, 0))}.`} />}
          </Card></Col>
          <Col xs={24} lg={12}><Card title="Month-end calendar">
            <Typography.Paragraph type="secondary">The day of the next month by which each step is due. Late steps show in red on Today and in the lists.</Typography.Paragraph>
            <Form.Item name="files" label="Files from the VAs by day" rules={[{ required: true, type: 'number', min: 1, max: 28 }]}><InputNumber min={1} max={28} style={{ width: 140 }} /></Form.Item>
            <Form.Item name="review" label="Review done by day" rules={[{ required: true, type: 'number', min: 1, max: 28 }]}><InputNumber min={1} max={28} style={{ width: 140 }} /></Form.Item>
            <Form.Item name="lock" label="Month locked by day" rules={[{ required: true, type: 'number', min: 1, max: 28 }]}><InputNumber min={1} max={28} style={{ width: 140 }} /></Form.Item>
            {v.files && <Alert type="success" showIcon message={`For November: files by ${day(v.files)} Dec, review by ${day(v.review)} Dec, locked by ${day(v.lock)} Dec.`} />}
          </Card></Col>
        </Row>
      </Form>
    </Page>
  );
}
