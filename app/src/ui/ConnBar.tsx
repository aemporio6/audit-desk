import { useEffect, useState } from 'react';
import { Alert, Button, Popover, Progress, Space, Typography } from 'antd';
import { CheckCircleFilled, CloseCircleFilled, GoogleOutlined, LoadingOutlined, WarningFilled } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { call, whyOf, type Ans } from '../engine/bridge';
import { ago, useConn, when } from '../engine/conn';

export function ConnectButton({ size, block }: { size?: 'large' | 'small'; block?: boolean }) {
  const { c, busy, connect } = useConn();
  return <Button type="primary" size={size} block={block} icon={<GoogleOutlined />} loading={busy} onClick={() => connect(true)}>{c?.google.email ? 'Connect Google again' : 'Connect Google'}</Button>;
}

// the loud one: Google is off, so nothing new is being read. Never silent again (27-12: eight days without a word).
export function ConnBar() {
  const { c, note, connect, busy } = useConn(); const [msg, setMsg] = useState('');
  const take = async () => { const r = await call<Ans>('takeOver'); setMsg(r.ok ? 'Taking over… this takes a few seconds.' : whyOf(r)); if (r.ok) setTimeout(() => setMsg(m => m ? 'The other tab does not let go – it runs an older version. Close the other Audit Desk tab (or window); this one then goes on by itself.' : m), 25000); };
  useEffect(() => { if (c && !c.ro) setMsg(''); }, [c?.ro]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return null;
  return <>
    {c.ro && <Alert type="warning" showIcon style={{ marginBottom: 16, fontSize: 15 }} message="Audit Desk is open in another tab" description={<>Only one tab saves, so an old copy can never overwrite your work. You can move the work to this tab. {msg && <b>{msg}</b>}</>} action={<Button type="primary" onClick={take}>Work in this tab</Button>} />}
    {!c.ro && c.web && !c.google.on && <Alert type="error" showIcon data-conn="off" style={{ marginBottom: 16, fontSize: 15 }} message={<b>Google Drive is not connected – new files are not being read</b>}
      description={<>Last check: {c.drive.last ? `${when(c.drive.last)} (${ago(c.drive.last)})` : 'never'}. Press the button once, choose {c.google.mine || 'the Google account of this tool'} and press Allow.{c.google.canKeep ? ' It then stays connected on this device.' : ''}{note && <div style={{ marginTop: 6, fontWeight: 600 }}>{note}</div>}</>}
      action={<Space direction="vertical"><ConnectButton />{c.google.canKeep && note && <Button size="small" loading={busy} onClick={() => connect(false)}>Only for now (1 hour)</Button>}</Space>} />}
    {!c.ro && c.google.on && c.google.canKeep && !c.google.keep && <Alert type="warning" showIcon data-conn="short" style={{ marginBottom: 16, fontSize: 15 }} message={`Google is connected only until ${new Date(c.google.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`} description={<>After that nothing new is read by itself. Make it stay with one click.{note && <div style={{ marginTop: 6, fontWeight: 600 }}>{note}</div>}</>} action={<Button type="primary" icon={<GoogleOutlined />} loading={busy} onClick={() => connect(true)}>Stay connected</Button>} />}
    {!c.ro && c.google.on && c.drive.err && c.drive.err !== 'needs_reauth' && !c.drive.busy && <Alert type="warning" showIcon style={{ marginBottom: 16, fontSize: 15 }} message="The last look in Google Drive did not finish" description={`${c.drive.msg} The tool tries again by itself in a few minutes.`} action={<Button onClick={() => call('checkNow')}>Try now</Button>} />}
  </>;
}

// the quiet one in the header: always says how fresh the numbers are
export function ConnChip({ phone }: { phone?: boolean }) {
  const { c } = useConn(); const nav = useNavigate(); if (!c || !c.web) return null; const d = c.drive;
  const st = !c.google.on ? 'off' : d.busy ? 'busy' : d.err || !d.last ? 'warn' : 'ok';
  const icon = { off: <CloseCircleFilled style={{ color: '#b4271f' }} />, busy: <LoadingOutlined style={{ color: '#1d4f91' }} />, warn: <WarningFilled style={{ color: '#b26a00' }} />, ok: <CheckCircleFilled style={{ color: '#1c7a44' }} /> }[st];
  const text = st === 'off' ? 'Drive off' : st === 'busy' ? (d.total ? `Reading ${d.n} of ${d.total}` : 'Looking in Drive…') : d.last ? `Drive: ${ago(d.last)}` : 'Drive: not checked yet';
  return <Popover trigger="click" placement="bottomRight" title="Google Drive" content={<div style={{ maxWidth: 320 }}>
    <div>{c.google.on ? <>Connected as <b>{c.google.email}</b>{c.google.keep ? ' · stays connected' : ''}</> : <b>Not connected</b>}</div>
    <div>Last check: {d.last ? `${when(d.last)} (${ago(d.last)})` : 'never'}</div><div>Last new file: {d.lastNew ? when(d.lastNew) : '–'}</div>
    <div>{d.folders} folders and files read by themselves · {d.files} files in the tool{d.bad ? ` · ${d.bad} cannot be opened` : ''}</div>
    {d.busy && <><Progress percent={d.total ? Math.round(100 * d.n / d.total) : 3} size="small" status="active" /><Typography.Text type="secondary">{d.msg}</Typography.Text></>}
    <Space style={{ marginTop: 10 }}>{c.google.on ? <Button type="primary" disabled={d.busy || c.ro} onClick={() => call('checkNow')}>Check now</Button> : <ConnectButton />}<Button onClick={() => nav('/drive')}>Open Google Drive page</Button></Space></div>}>
    <Button aria-label={`Google Drive: ${text}`} data-conn-chip={st} icon={icon}>{phone ? '' : text}</Button></Popover>;
}
