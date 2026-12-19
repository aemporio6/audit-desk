import { useEffect, useState } from 'react';
import { Button, Card, Col, List, Row, Tag, Typography, message } from 'antd';
import { CheckCircleFilled, CloseCircleFilled, ExportOutlined } from '@ant-design/icons';
import { useData } from '../engine/data';
import { getStatus, classicUrl, type Status } from '../engine/bridge';
import { Page } from './common';

// Settings: every connection and safety item at a glance, green or red, with the place to fix it.
export default function Settings() {
  const { board } = useData(); const [S, setS] = useState<Status | null>(null);
  useEffect(() => { getStatus().then(setS).catch(() => setS(null)); }, [board?.at]);
  const row = (ok: boolean | null, t: string, d: string, href?: string, btn = 'Open') => ({ ok, t, d, href, btn });
  const items = S ? [
    row(S.google.on, 'Google sign-in', S.google.on ? `Signed in as ${S.google.email}` : 'Not signed in on this page – Drive files and the server copy wait until you sign in.', classicUrl('v=settings'), S.google.on ? 'Open' : 'Sign in'),
    row(S.drive.folders > 0, 'Google Drive folders', `${S.drive.folders} folder${S.drive.folders === 1 ? '' : 's'} watched · ${S.drive.files} files in the tool${S.drive.msg ? ' · ' + S.drive.msg : ''}`, classicUrl('v=drive')),
    (() => { const L = S.server.last; const days = L ? (Date.now() - Date.parse(L.at)) / 864e5 : null; const age = days == null ? '' : days < 1 / 24 ? 'a few minutes ago' : days < 1 ? `${Math.round(days * 24)} hours ago` : `${Math.floor(days)} day${Math.floor(days) === 1 ? '' : 's'} ago`; return row(S.server.up !== false && (days == null || days < 2), 'Own server (audit.moreorderz.com)', L ? `Last copy saved ${age} – ${L.at.slice(0, 16).replace('T', ' ')} (version ${L.version})${days != null && days >= 2 ? '. Older than 2 days: open the tool signed in with Google, or press Copy to the server now.' : ''}` : S.server.err || 'Copies after sign-in.', classicUrl('v=settings')); })(),
    row(S.helper.on, 'Night helper (works while the tool is closed)', S.helper.on ? 'Connected: night backups, night audit pass, morning email.' : 'Not connected on this device.', classicUrl('v=settings')),
    row(true, 'Month close', `${S.locks} months locked · lock by the ${S.cutoffDay}th of the next month`, '#/rules', 'Rules'),
    row(S.errors.length === 0, 'Errors inside the tool', S.errors.length ? `${S.errors.length} recent: ${S.errors[0].m}` : 'None recently.', classicUrl('v=settings')),
  ] : [];
  return (
    <Page title="Settings" help="Settings" sub={S ? `Engine ${S.version} · viewing as ${S.viewAs}` : ''}>
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={15}><Card title="Connections and safety" loading={!S}>
          <List dataSource={items} renderItem={x => (
            <List.Item actions={[x.href ? <Button key="o" href={x.href} icon={x.href.startsWith('#') ? undefined : <ExportOutlined />}>{x.btn}</Button> : null]}>
              <List.Item.Meta avatar={x.ok === false ? <CloseCircleFilled style={{ color: '#b4271f', fontSize: 22 }} /> : <CheckCircleFilled style={{ color: '#1c7a44', fontSize: 22 }} />} title={<span style={{ fontSize: 17 }}>{x.t}</span>} description={<span style={{ fontSize: 15 }}>{x.d}</span>} />
            </List.Item>)} />
        </Card></Col>
        <Col xs={24} lg={9}><Card title="This device">
          <Typography.Paragraph>Size, light/dark and saved views are kept on this device only.</Typography.Paragraph>
          <Button block style={{ marginBottom: 8 }} onClick={() => { try { Object.keys(localStorage).filter(k => k.startsWith('ad4-views-')).forEach(k => localStorage.removeItem(k)); message.success('Saved views removed.'); } catch { message.warning('This browser keeps nothing.'); } }}>Remove my saved views</Button>
          <Button block onClick={() => { try { localStorage.setItem('ad4-zoom', '1'); localStorage.setItem('ad4-theme', 'light'); } catch { /* */ } location.reload(); }}>Normal size and light screen</Button>
          <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>Team, backups, night audit, morning email and phone notifications are set in the classic Settings (Open buttons on the left).</Typography.Paragraph>
          <Tag color="processing">Version 4 screens</Tag> <Tag>engine {S?.version ?? '…'}</Tag>
        </Card></Col>
      </Row>
    </Page>
  );
}
