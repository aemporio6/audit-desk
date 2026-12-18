import { useEffect, useState } from 'react';
import { Alert, Button, Drawer, Form, Select, Table, Typography, message } from 'antd';
import { getMapInfo, guessMap, applyMapping, type MapInfo } from '../engine/bridge';

// Map a new layout once: the tool shows the first rows, its guess for every column, and remembers the map for next time.
export function MapDrawer({ target, onClose, onDone }: { target: { fid: string; i: number } | null; onClose: () => void; onDone: () => void }) {
  const [M, setM] = useState<MapInfo | null>(null); const [kind, setKind] = useState(''); const [hrow, setHrow] = useState(0); const [cols, setCols] = useState<Record<string, number>>({}); const [busy, setBusy] = useState(false);
  useEffect(() => { setM(null); if (!target) return; getMapInfo(target.fid, target.i).then(m => { setM(m); if (m) { const k = m.kinds[0]?.k || ''; setKind(k); setHrow(m.hrow); setCols(m.kinds[0]?.guess || {}); } }); }, [target?.fid, target?.i]);
  const pick = async (k: string, h: number) => { setKind(k); setHrow(h); if (target) setCols(await guessMap(target.fid, target.i, k, h)); };
  const K = M?.kinds.find(k => k.k === kind); const H = M?.rows[hrow] ?? [];
  const colOpts = H.map((h, i) => ({ value: i, label: `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''} · ${h || '(no heading)'} · e.g. ${(M?.rows[hrow + 1] ?? [])[i] ?? ''}`.slice(0, 90) }));
  const apply = async () => { if (!target) return; setBusy(true); const r = await applyMapping(target.fid, target.i, kind, hrow, cols); setBusy(false);
    if (r.ok) { message.success(`Done: ${r.count} rows read as ${r.label}. Next time this layout is read by itself.`); onDone(); onClose(); } else message.error((r.why || []).join(' ')); };
  const used = new Set(Object.values(cols).filter(v => v > -1));
  return (
    <Drawer open={!!target} onClose={onClose} width={Math.min(1100, window.innerWidth)} title={M ? `Map the columns · ${M.name}${M.sheet && M.sheet !== M.name ? ' · ' + M.sheet : ''}` : 'Map the columns'} destroyOnClose
      extra={<Button type="primary" loading={busy} disabled={!M} onClick={apply}>Read it this way</Button>}>
      {!M ? <Alert type="info" message="Reading the file…" /> : <>
        <Typography.Paragraph type="secondary">Say what this file is and which column holds what. The tool has guessed already – check and change if needed. If you press “Read it this way”: the rows are read and the audit is worked out again, and the same layout is read by itself next time. If you don't: the file stays kept aside, nothing is lost.</Typography.Paragraph>
        <Form layout="vertical" size="large">
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <Form.Item label="This file is" style={{ minWidth: 280 }}><Select value={kind} onChange={k => pick(k, hrow)} options={M.kinds.map(k => ({ value: k.k, label: k.l }))} /></Form.Item>
            <Form.Item label="Headings are in row" style={{ minWidth: 160 }}><Select value={hrow} onChange={h => pick(kind, h)} options={M.rows.slice(0, 30).map((_, i) => ({ value: i, label: 'Row ' + (i + 1) }))} /></Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '0 16px' }}>
            {K?.fields.map(fl => <Form.Item key={fl.k} label={<span>{fl.l}{fl.req ? <b style={{ color: '#b4271f' }}> *</b> : <Typography.Text type="secondary"> (if there)</Typography.Text>}</span>}>
              <Select allowClear value={cols[fl.k] > -1 ? cols[fl.k] : undefined} placeholder={fl.req ? 'Needed – choose the column' : 'Not in this file'} status={fl.req && !(cols[fl.k] > -1) ? 'error' : undefined}
                options={colOpts} onChange={v => setCols({ ...cols, [fl.k]: v ?? -1 })} /></Form.Item>)}
          </div>
        </Form>
        <Typography.Title level={5}>First rows of the file ({M.total} rows)</Typography.Title>
        <Table size="small" pagination={false} scroll={{ x: Math.max(800, H.length * 140), y: 360 }} rowKey={(_, i) => String(i)} dataSource={M.rows.slice(0, 25).map((r, i) => ({ r, i }))}
          rowClassName={x => x.i === hrow ? 'map-head' : x.i < hrow ? 'map-skip' : ''}
          columns={[{ title: '#', key: 'n', width: 50, fixed: 'left', render: (_, x) => x.i + 1 }, ...H.map((_, c) => ({ title: <span style={{ color: used.has(c) ? '#1d4f91' : undefined }}>{String.fromCharCode(65 + (c % 26))}{used.has(c) ? ' ✓' : ''}</span>, key: 'c' + c, width: 140, ellipsis: true, render: (_: unknown, x: { r: string[] }) => x.r[c] ?? '' }))]} />
        <style>{'.map-head td{background:#e6eefa!important;font-weight:700}.map-skip td{color:#a9b4c0}'}</style>
      </>}
    </Drawer>
  );
}
