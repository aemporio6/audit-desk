import { useEffect, useState } from 'react';
import { Button, Drawer, Form, Input, Select, Space, Timeline, Typography, message } from 'antd';
import { saveCase, monthName, money, type Case } from '../engine/bridge';
import { SmartSelect } from './SmartSelect';
import { useData } from '../engine/data';

// A case file: for an item that needs a decision (e.g. one AliExpress order used on 8 sales). Evidence notes, decision,
// who decided and when – kept for ever with the month.
export const DECISIONS = ['Fixed in the files', 'Not a mistake – explained', 'Asked the VA', 'Adjustment made', 'Money to claim back', 'Written off'];
export interface CaseSeed { key?: string; acct: string; acctName: string; month: string; title: string; money?: number; caseId?: string }

export function CaseDrawer({ seed, onClose }: { seed: CaseSeed | null; onClose: () => void }) {
  const { board, reload } = useData(); const [form] = Form.useForm(); const [busy, setBusy] = useState(false);
  const existing: Case | undefined = seed?.caseId ? board?.cases?.find(c => c.id === seed.caseId) : seed?.key ? board?.cases?.find(c => c.key === seed.key) : undefined;
  useEffect(() => { form.resetFields(); if (existing) form.setFieldsValue({ decision: existing.decision, owner: existing.owner }); }, [seed?.key, existing?.id]);
  const submit = async (close: boolean) => { const v = await form.validateFields(); if (close && !v.decision) { message.warning('Choose the decision before closing the case.'); return; }
    setBusy(true); try { await saveCase({ id: existing?.id, key: seed!.key, acct: seed!.acct, month: seed!.month, title: seed!.title, money: seed!.money, decision: v.decision, owner: v.owner, note: v.note, status: close ? 'closed' : 'open' });
      message.success(close ? 'Case closed and kept with the month.' : 'Saved.'); reload(); onClose(); } catch (e) { message.error(String((e as Error).message)); } finally { setBusy(false); } };
  return (
    <Drawer open={!!seed} onClose={onClose} width={520} title={existing ? 'Case file' : 'Open a case'} destroyOnClose
      extra={<Space><Button onClick={() => submit(false)} loading={busy}>Save</Button><Button type="primary" onClick={() => submit(true)} loading={busy}>Close with decision</Button></Space>}>
      {seed && <>
        <Typography.Title level={4} style={{ marginTop: 0 }}>{seed.acctName} · {monthName(seed.month)}</Typography.Title>
        <Typography.Paragraph strong>{seed.title}</Typography.Paragraph>
        {seed.money ? <Typography.Paragraph>Money: <b>{money(seed.money)}</b></Typography.Paragraph> : null}
        <Form form={form} layout="vertical" size="large" requiredMark={false}>
          <Form.Item name="note" label="What you found (evidence, who you asked, what they said)" extra="Saved with your name and the time. Notes are never deleted.">
            <Input.TextArea rows={4} maxLength={2000} showCount /></Form.Item>
          <Form.Item name="decision" label="Decision" extra="Needed to close the case. If you close it, the item stays explained in the month's file; if you don't, it stays on the list and gets older.">
            <SmartSelect placeholder="Choose…" options={DECISIONS} list="Decision" noun="decision" /></Form.Item>
          <Form.Item name="owner" label="Who follows it up"><SmartSelect placeholder="Choose…" options={['Owner', 'Sajjad Sheikh', 'Omer Khan', ...new Set((board?.accounts ?? []).map(a => a.va).filter(Boolean))] as string[]} list="Person" noun="person" /></Form.Item>
        </Form>
        {existing && existing.notes.length > 0 && <><Typography.Title level={5}>History</Typography.Title>
          <Timeline items={[{ children: `Opened by ${existing.by} · ${existing.created.slice(0, 16).replace('T', ' ')}` }, ...existing.notes.map(n => ({ children: <><b>{n.by}</b> · {n.at.slice(0, 16).replace('T', ' ')}<br />{n.t}</> })),
            ...(existing.status === 'closed' ? [{ color: 'green', children: `Closed: ${existing.decision}` }] : [])]} /></>}
      </>}
    </Drawer>
  );
}
