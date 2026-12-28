import { useEffect, useState } from 'react';
import { Button, Card, Col, List, Popconfirm, Row, Space, Tag, Typography, message } from 'antd';
import { CheckCircleFilled, CloseCircleFilled, ExportOutlined, MinusCircleFilled, ReloadOutlined } from '@ant-design/icons';
import { useData } from '../engine/data';
import { ago, useConn, when } from '../engine/conn';
import { call, getStatus, classicUrl, whyOf, type Ans, type Auto, type Status } from '../engine/bridge';
import { ConnectButton } from '../ui/ConnBar';
import { Page } from './common';

// Settings: every connection and safety item at a glance, green or red, with the button that fixes it.
interface Item { ok: boolean | null; t: string; d: string; act?: React.ReactNode }
const hrs = (iso?: string) => iso ? (Date.now() - Date.parse(iso)) / 36e5 : 1e9;
export default function Settings() {
  const { board } = useData(); const { c } = useConn(); const [S, setS] = useState<Status | null>(null); const [A, setA] = useState<Auto | null>(null); const [busy, setBusy] = useState('');
  useEffect(() => { getStatus().then(setS).catch(() => setS(null)); }, [board?.at]);
  const ask = async () => { setBusy('ask'); try { setA(await call<Auto>('autoRuns')); } catch { setA(null); } finally { setBusy(''); } };
  useEffect(() => { ask(); }, [c?.google.on, c?.google.keep]); // eslint-disable-line react-hooks/exhaustive-deps
  const fix = async (what: string, ok: string) => { setBusy(what); try { const r = await call<Ans>('autoFix', what); if (r.ok) message.success(`${ok}${whyOf(r) ? ` (${whyOf(r)})` : ''}`); else message.error(whyOf(r) || 'It did not work.', 6); await ask(); } finally { setBusy(''); } };
  const link = (h: string, t = 'Open') => <Button href={classicUrl(h)} icon={<ExportOutlined />}>{t}</Button>;
  const items: Item[] = S && c ? [
    { ok: c.google.on && (c.google.keep || !c.google.canKeep), t: 'Google sign-in', d: c.google.on ? `Connected as ${c.google.email}. ${c.google.keep ? 'It stays connected on this device.' : 'Only for about an hour – press the button to make it stay.'}` : 'Not connected. New files are not being read.', act: c.google.on && c.google.keep ? <Popconfirm title="Disconnect Google on this device?" description="Nothing new is read until you connect again." onConfirm={() => call('disconnect')}><Button>Disconnect</Button></Popconfirm> : <ConnectButton /> },
    { ok: c.google.on && !c.drive.err && hrs(c.drive.last) < 4 && !c.drive.bad, t: 'Google Drive is read by itself', d: `Last check ${c.drive.last ? `${when(c.drive.last)} (${ago(c.drive.last)})` : 'never'}. ${c.drive.folders} folders and files are watched, ${c.drive.files} files in the tool.${c.drive.bad ? ` ${c.drive.bad} cannot be opened – see the Google Drive page.` : ''} While the tool is open it looks every 5 minutes.`, act: <Button href="#/drive">Open</Button> },
    { ok: c.server.up !== false && hrs(c.server.at) < 48, t: 'Copy on your own server', d: c.server.at ? `Version ${c.server.version}, saved ${when(c.server.at)} (${ago(c.server.at)}). Every version is kept.` : 'No copy from this device yet.', act: link('v=settings') },
    { ok: S.errors.length ? null : true, t: 'Errors inside the tool', d: S.errors.length ? `${S.errors.length} noted. Last: ${when(S.errors[0].at)} – ${S.errors[0].m.split('\n')[0]}` : 'None.', act: link('v=settings') },
    { ok: true, t: 'Month close', d: `${S.locks} months locked · lock by the ${S.cutoffDay}th of the next month`, act: <Button href="#/rules">Rules</Button> },
  ] : [];
  const H = A?.helper, N = A?.night, B = A?.backups; const wait = !c?.google.on ? 'Connect Google to see it.' : 'No answer.';
  const auto: Item[] = [
    { ok: H ? !!H.lastRun?.ok && hrs(H.lastRun.at) < 3 : null, t: 'Every hour: looks in Google Drive', d: !H ? (c?.google.keep ? wait : 'Works after “Connect Google” (stays connected).') : H.down ? 'The helper does not answer.' : H.lastRun ? `Last run ${when(H.lastRun.at)} (${ago(H.lastRun.at)})${H.lastRun.ok ? ` · ${H.lastRun.folders ?? 0} folders · ${H.lastRun.fresh ?? 0} new files` : ` – did not work: ${H.lastRun.why || 'unknown'}`}` : 'Has not run yet.', act: H && !H.down ? <Button loading={busy === 'helper'} onClick={() => fix('helper', 'Checked now')}>Run now</Button> : undefined },
    { ok: N ? !!N.ok && hrs(N.at) < 36 : null, t: 'Every night about 01:15: audits every account on your server', d: !N ? wait : N.down ? `The server did not answer (${N.why}).` : N.none ? 'Has not run yet.' : `Last run ${when(N.at)} (${ago(N.at)})${N.ok ? ` · ${N.files} files · ${N.rows} account-months · ${N.mistakes} mistakes` : ` – did not work: ${N.why}`}`, act: H && !H.down && N ? <Button loading={busy === 'night'} onClick={() => fix('night', 'Started. The result is here in a few minutes')}>Run now</Button> : undefined },
    { ok: B ? !!B.n && hrs(B.newest) < 60 : null, t: 'Every night: backup on your server', d: !B ? wait : B.down ? 'The server did not answer.' : B.n ? `${B.n} backups kept, newest ${B.newest}` : 'No backup yet.', act: link('v=settings') },
    { ok: H && !H.down ? !!H.bk && !H.bk.error && hrs(H.bk.at) < 36 : null, t: 'Every night 03:00: backup copied into Google Drive', d: !H ? 'Works after “Connect Google” (stays connected).' : H.down ? 'The helper does not answer.' : H.bk ? (H.bk.error ? `Did not work: ${H.bk.error}` : `Last copy ${when(H.bk.at)} (${ago(H.bk.at)}) · folder “Audit Desk – Backups”`) : H.server ? 'Has not run yet.' : 'The helper is not linked to the server.', act: H && !H.down ? (H.server ? <Button loading={busy === 'backup'} onClick={() => fix('backup', 'Copied to Google Drive')}>Copy now</Button> : <Button type="primary" loading={busy === 'link'} onClick={() => fix('link', 'Linked')}>Link them</Button>) : undefined },
    { ok: H && !H.down ? !!H.lastMail?.ok && hrs(H.lastMail.at) < 30 : null, t: 'Every morning 08:00: message by e-mail', d: !H ? 'Works after “Connect Google” (stays connected).' : H.down ? 'The helper does not answer.' : H.lastMail ? `Last e-mail ${when(H.lastMail.at)}${H.lastMail.ok ? '' : ' – was not sent'}` : 'None sent yet.', act: link('v=settings') },
  ];
  const list = (L: Item[]) => <List dataSource={L} renderItem={x => <List.Item actions={x.act ? [x.act] : []}><List.Item.Meta avatar={x.ok === false ? <CloseCircleFilled style={{ color: '#b4271f', fontSize: 22 }} /> : x.ok === null ? <MinusCircleFilled style={{ color: '#7a8796', fontSize: 22 }} /> : <CheckCircleFilled style={{ color: '#1c7a44', fontSize: 22 }} />} title={<span style={{ fontSize: 17 }}>{x.t}</span>} description={<span style={{ fontSize: 15, overflowWrap: 'anywhere' }}>{x.d}</span>} /></List.Item>} />;
  return (
    <Page title="Settings" help="Settings" sub={S ? `Engine ${S.version} · viewing as ${S.viewAs}` : ''}>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={15}><Card title="Connections and safety" loading={!S || !c}>{list(items)}</Card>
          <Card title="Works while the tool is closed" style={{ marginTop: 16 }} data-auto extra={<Button icon={<ReloadOutlined />} loading={busy === 'ask'} onClick={ask}>Ask again</Button>}><Typography.Paragraph type="secondary">These are the real last runs, asked from the helper and your server just now. Red means it did not run when it should.</Typography.Paragraph>{list(auto)}</Card></Col>
        <Col xs={24} lg={9}><Card title="This device">
          <Typography.Paragraph>Size, light/dark and saved views are kept on this device only.</Typography.Paragraph>
          <Button block style={{ marginBottom: 8 }} onClick={() => { try { Object.keys(localStorage).filter(k => k.startsWith('ad4-views-')).forEach(k => localStorage.removeItem(k)); message.success('Saved views removed.'); } catch { message.warning('This browser keeps nothing.'); } }}>Remove my saved views</Button>
          <Button block onClick={() => { try { localStorage.setItem('ad4-zoom', '1'); localStorage.setItem('ad4-theme', 'light'); } catch { /* */ } location.reload(); }}>Normal size and light screen</Button>
          <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>Team, saved versions, backups and phone notifications are set in the classic Settings (Open buttons on the left).</Typography.Paragraph>
          <Space wrap><Tag color="processing">Version 4 screens</Tag><Tag>engine {S?.version ?? '…'}</Tag></Space>
        </Card></Col>
      </Row>
    </Page>
  );
}
