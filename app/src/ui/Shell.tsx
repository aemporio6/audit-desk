import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Layout, Menu, Button, Tooltip, Breadcrumb, Space, Tour, Drawer, Grid, Typography, Badge, Dropdown, Tag, type TourProps, type MenuProps } from 'antd';
import { GoogleOutlined, HeartOutlined, PauseCircleOutlined, HistoryOutlined, InboxOutlined, OrderedListOutlined, ArrowLeftOutlined, ArrowRightOutlined, ZoomInOutlined, ZoomOutOutlined, PlayCircleOutlined, HomeOutlined, AppstoreOutlined, UnorderedListOutlined, FileSearchOutlined, LockOutlined, AppstoreAddOutlined, MenuOutlined, MoreOutlined, TeamOutlined, ControlOutlined, ThunderboltOutlined, ShopOutlined, CloudUploadOutlined, PieChartOutlined, LineChartOutlined, TrophyOutlined, SettingOutlined, FolderOpenOutlined, BankOutlined, MoonOutlined, SunOutlined, ReloadOutlined, WalletOutlined, CalendarOutlined } from '@ant-design/icons';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useData } from '../engine/data';
import { GlobalSearch } from './GlobalSearch';
import { APP_LOGO, MAIN_HOST } from './Brand';
import { classicUrl } from '../engine/bridge';
import { ConnBar, ConnChip } from './ConnBar';

const { Header, Sider, Content } = Layout;
const ZOOMS = [0.85, 0.9, 1, 1.1, 1.2, 1.3, 1.45];
const store = { get: (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

// tour steps per screen: what is where, and what to do (shown with a spotlight, one step at a time)
const TOURS: Record<string, { sel: string; title: string; text: string }[]> = {
  '/': [
    { sel: '[data-tour="kpis"]', title: 'The numbers that matter', text: 'Profit of the months shown, mistakes, things to check and files missing. Click a number to open its list.' },
    { sel: '[data-tour="next"]', title: 'Do this now', text: 'The most important jobs, in order. Press the button on a job – it takes you to the exact place.' },
    { sel: '[data-tour="nav"]', title: 'Where everything is', text: 'Board, To do, Files missing and Close months. The arrows on top take you back and forward.' },
    { sel: '[data-tour="zoom"]', title: 'Bigger or smaller', text: 'Make everything bigger or smaller. The tool remembers it on this device.' },
  ],
  '/board': [
    { sel: '[data-tour="legend"]', title: 'Colours', text: 'Green clean · amber to check · red mistakes · grey locked. The same colours everywhere.' },
    { sel: '[data-tour="grid"]', title: 'Accounts × months', text: 'Click any box to see every money line of that month, with its file and row.' },
  ],
  '/todo': [
    { sel: '[data-tour="filters"]', title: 'Filter the list', text: 'Pick a type, account, VA or month, or type any word. The chips show what is filtered; × clears one.' },
    { sel: '[data-tour="table"]', title: 'The work list', text: 'Each row says what is wrong and how to fix it. Click Open to go to that month.' },
  ],
  '/missing': [{ sel: '[data-tour="copyall"]', title: 'Ask for the files', text: 'Copies one WhatsApp message for all missing files. Files put in Drive are read by themselves.' }],
  '/close': [{ sel: '[data-tour="ready"]', title: 'Ready to lock', text: 'These months have no mistakes. Press Lock: the tool checks first and shows what passed.' }],
  '/import': [{ sel: '[data-tour="drop"]', title: 'Bring anything', text: 'Drop files, a whole folder or a zip – Excel, CSV, PDF, Word, pictures, e-mails. Or paste Drive links on the right.' }, { sel: '[data-tour="filters"]', title: 'What was read', text: 'Every file and tab with what it was read as. Change account or month, switch Use off, or press OK on guesses.' }],
  '/start': [{ sel: '[data-tour="who"]', title: 'Whose month?', text: 'Pick the account and month to see what is already in and what is missing. Or leave it empty: the files say it themselves.' }, { sel: '[data-tour="where"]', title: 'Which folder?', text: 'Choose it in Google Drive, or take one from the list under it. Then press Start audit.' }, { sel: '[data-tour="past"]', title: 'Audits you ran', text: 'Open an old result, or run the same folder again with one click.' }],
  '/drive': [{ sel: '[data-tour="places"]', title: 'My audit folders', text: 'The tool reads only these. The switch decides if a folder is read by itself. The eye button hides one again.' }, { sel: '[data-tour="browser"]', title: 'Look inside', text: 'Open a folder by its name and tick what to audit. The three dots set a folder to “never read”, for example salaries. “Add a folder” shows all of Google Drive to choose from.' }],
  '/run': [{ sel: '[data-tour="runstart"]', title: 'Start', text: 'Choose the month and press Start now. Tick accounts to run only those.' }, { sel: '[data-tour="runlist"]', title: 'One account after the other', text: 'Five steps and six proofs for each account. Final means: all six say yes.' }, { sel: '[data-tour="runauto"]', title: 'By itself', text: 'Switched on, an account starts by itself when its files are complete.' }],
  '/hisab': [{ sel: '[data-tour="period"]', title: 'Which dates?', text: 'A month, 15 days, a week, a year or any two days. Everything on the page follows it.' }, { sel: '[data-tour="hblegend"]', title: 'What the colours mean', text: 'Red: a mistake is open. Amber: something to look at. Green: clean. Blue: locked. Grey: not audited yet. Press a colour to see only those.' }, { sel: '[data-tour="hbtiles"]', title: 'One tile, one account', text: 'Press a tile: its full accounts open, one step on each page. Tick a page when you checked it.' }],
  '/group': [{ sel: '.ant-select', title: 'Month', text: 'Pick the month. Every company and account of that month shows with totals.' }, { sel: '.ant-collapse', title: 'Checks across all accounts', text: 'Mistakes that only show when all shops are seen together. Open a group to see where.' }],
  '/accounts': [{ sel: '[data-tour="filters"]', title: 'Accounts', text: 'Filter “VA: (no VA)” to see shops without a VA. Pick the VA right in the table, or tick several rows and press Set VA.' }],
  '/bank': [{ sel: '[data-tour="filters"]', title: 'Find a month', text: 'Filter by match state, account or VA. Open a row (+) to see each payout and the bank line it matched.' }],
  '/cases': [{ sel: '[data-tour="filters"]', title: 'Cases', text: 'Open cases first. Open a case to add a note or close it with a decision.' }],
  '/rules': [{ sel: '.ant-card', title: 'Rules', text: 'Set the small-amount limit and the month-end days once, then press Save rules.' }],
  '/audit': [{ sel: '.ant-progress', title: 'Close checklist', text: 'The 7 steps this month needs. Red steps say what is missing.' }, { sel: '[data-tour="filters"]', title: 'Every money line', text: 'Filter by kind or file, search an order. Each line shows the file row it came from.' }],
};

// the next job, always visible at the bottom (the tool never leaves you on a page without a next step)
function nextJob(b: NonNullable<ReturnType<typeof useData>['board']>): { step: number; t: string; to: string; btn: string } | null {
  const bad = b.todo.filter(x => x.type === 'bad').length, cannot = b.todo.filter(x => x.type === 'cannot').length, warn = b.todo.filter(x => x.type === 'warn').length;
  if (!b.accounts.length) return { step: 1, t: 'Bring this month\'s files', to: '/start', btn: 'Start audit' };
  if (cannot) return { step: 1, t: `${cannot} month${cannot > 1 ? 's' : ''} cannot be audited – a main report is missing`, to: '/todo?type=cannot', btn: 'See which' };
  if (bad) return { step: 3, t: `Fix ${bad} mistake${bad > 1 ? 's' : ''}`, to: b.todo.some(x => x.type === 'bad' && /no cost/i.test(x.text)) ? '/fixes' : '/todo?type=bad', btn: 'Fix now' };
  if (b.missing.length) return { step: 1, t: `Ask for ${b.missing.length} missing file${b.missing.length > 1 ? 's' : ''}`, to: '/missing', btn: 'Ask the VAs' };
  if (warn) return { step: 3, t: `Look at ${warn} thing${warn > 1 ? 's' : ''} to check`, to: '/todo?type=warn', btn: 'Check' };
  if (b.ready.length) return { step: 4, t: `Lock ${b.ready.length} clean month${b.ready.length > 1 ? 's' : ''}`, to: '/close', btn: 'Lock' };
  return { step: 5, t: 'All done for these months – share the report', to: '/group', btn: 'Group report' };
}
export function Shell({ children }: { children: ReactNode }) {
  const nav = useNavigate(); const loc = useLocation(); const { board, reload, loading, stale } = useData();
  const screens = Grid.useBreakpoint(); const phone = screens.md === false;
  const [zoom, setZoom] = useState(() => Number(store.get('ad4-zoom', '1')) || 1);
  const [dark, setDark] = useState(() => store.get('ad4-theme', '') === 'dark');
  const [tour, setTour] = useState(false); const [drawer, setDrawer] = useState(false);
  useEffect(() => { (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = String(zoom); store.set('ad4-zoom', String(zoom)); }, [zoom]);
  useEffect(() => { document.documentElement.toggleAttribute('data-dark', dark); store.set('ad4-theme', dark ? 'dark' : 'light'); window.dispatchEvent(new CustomEvent('ad4-theme', { detail: dark })); }, [dark]);
  const zi = ZOOMS.indexOf(zoom) < 0 ? 2 : ZOOMS.indexOf(zoom);

  const t = board?.totals; const todoN = board?.todo.length ?? 0; const missN = board?.missing.length ?? 0;
  const casesN = board?.cases?.filter(c => c.status !== 'closed').length ?? 0;
  const g = (label: string, children: NonNullable<MenuProps['items']>) => ({ type: 'group' as const, label: <span style={{ fontSize: 12, letterSpacing: '.06em', textTransform: 'uppercase', fontWeight: 700 }}>{label}</span>, children });
  const items: MenuProps['items'] = [
    { key: '/', icon: <HomeOutlined />, label: 'Today' },
    { key: '/hisab', icon: <WalletOutlined />, label: <b>All accounts</b> },
    { key: '/run', icon: <CalendarOutlined />, label: <b>Month run</b> },
    { key: '/start', icon: <PlayCircleOutlined />, label: <b>Start audit</b> },
    g('1 · Bring files', [
      { key: '/drive', icon: <GoogleOutlined />, label: 'Google Drive' },
      { key: '/import', icon: <CloudUploadOutlined />, label: 'From this device' },
      { key: '/accounts', icon: <ShopOutlined />, label: 'Accounts' },
      { key: '/missing', icon: <FileSearchOutlined />, label: <span>Files missing {missN ? <Badge count={missN} style={{ background: '#56657a', marginLeft: 6 }} /> : null}</span> },
    ]),
    g('2 · Check', [
      { key: '/board', icon: <AppstoreOutlined />, label: 'Board' },
      { key: '/todo', icon: <UnorderedListOutlined />, label: <span>To do {todoN ? <Badge count={todoN} overflowCount={999} style={{ background: board && board.totals.bad ? '#b4271f' : '#b26a00', marginLeft: 6 }} /> : null}</span> },
      { key: '/health', icon: <HeartOutlined />, label: 'Account health' },
      { key: '/held', icon: <PauseCircleOutlined />, label: 'Held money' },
      { key: '/bank', icon: <BankOutlined />, label: 'Bank match' },
    ]),
    g('3 · Fix', [
      { key: '/fixes', icon: <ThunderboltOutlined />, label: 'Fix it for me' },
      { key: '/cases', icon: <FolderOpenOutlined />, label: <span>Cases {casesN ? <Badge count={casesN} style={{ background: '#b26a00', marginLeft: 6 }} /> : null}</span> },
    ]),
    g('4 · Close', [
      { key: '/close', icon: <LockOutlined />, label: 'Close months' },
      { key: '/partners', icon: <TeamOutlined />, label: 'Partners' },
      { key: '/history', icon: <HistoryOutlined />, label: 'History' },
    ]),
    g('Reports', [
      { key: '/group', icon: <PieChartOutlined />, label: 'Group report' },
      { key: '/trends', icon: <LineChartOutlined />, label: 'Trends' },
      { key: '/scores', icon: <TrophyOutlined />, label: 'VA scores' },
      { key: '/stock', icon: <InboxOutlined />, label: 'Stock' },
    ]),
    g('Setup', [
      { key: '/lists', icon: <OrderedListOutlined />, label: 'Lists & fields' },
      { key: '/rules', icon: <ControlOutlined />, label: 'Rules' },
      { key: '/settings', icon: <SettingOutlined />, label: 'Settings' },
      { key: 'classic', icon: <AppstoreAddOutlined />, label: 'Classic screens' },
    ]),
  ];
  const sel = '/' + (loc.pathname.split('/')[1] || '');
  const go = (k: string) => { setDrawer(false); if (k === 'classic') { window.location.href = classicUrl('v=home'); return; } nav(k); };
  const menu = <Menu data-tour="nav" mode="inline" selectedKeys={[sel === '/audit' ? '/board' : sel]} items={items} onClick={e => go(e.key)} style={{ borderInlineEnd: 0, paddingTop: 8 }} />;

  const names: Record<string, string> = { '/': 'Today', '/board': 'Board', '/todo': 'To do', '/missing': 'Files missing', '/close': 'Close months', '/rules': 'Rules', '/cases': 'Cases', '/bank': 'Bank match', '/accounts': 'Accounts', '/import': 'Import', '/group': 'Group report', '/fixes': 'Fix it for me', '/settings': 'Settings', '/partners': 'Partners', '/trends': 'Trends', '/scores': 'VA scores', '/audit': 'Money lines', '/held': 'Held money', '/health': 'Account health', '/stock': 'Stock', '/history': 'History', '/lists': 'Lists & fields', '/drive': 'Google Drive', '/start': 'Start audit', '/hisab': 'All accounts', '/run': 'Month run' };
  const crumbs = [{ title: <Link to="/">Home</Link> }, ...(sel !== '/' ? [{ title: names[sel] || sel }] : [])];
  if (sel === '/hisab' && loc.pathname.split('/')[2]) { const acc = board?.accounts.find(x => x.id === decodeURIComponent(loc.pathname.split('/')[2])); crumbs.splice(1, 1, { title: <Link to="/hisab">All accounts</Link> }, { title: acc?.name ?? 'Full accounts' }); }
  if (sel === '/audit') { const [, , a, m] = loc.pathname.split('/'); const acc = board?.accounts.find(x => x.id === decodeURIComponent(a || '')); crumbs.splice(1, 1, { title: <Link to="/board">Board</Link> }, { title: `${acc?.name ?? ''} · ${m ?? ''}` }); }

  const steps: TourProps['steps'] = useMemo(() => (TOURS[sel] || []).filter(s => typeof document !== 'undefined').map(s => ({ title: s.title, description: s.text, target: () => document.querySelector(s.sel) as HTMLElement })), [sel, tour]);

  const brand = <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '18px 20px 10px' }}><img src={APP_LOGO} alt="Audit Desk logo" width={MAIN_HOST ? 46 : 34} height={MAIN_HOST ? 46 : 34} style={{ borderRadius: MAIN_HOST ? 17 : 7 }} /><Typography.Text strong style={{ fontSize: 19 }}>Audit Desk</Typography.Text></div>;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!phone && <Sider width={240} theme={dark ? 'dark' : 'light'} style={{ borderInlineEnd: '1px solid ' + (dark ? '#2a3542' : '#e3e8ee'), position: 'sticky', top: 0, height: `calc(100vh / ${zoom})`, overflow: 'auto' }}>{brand}{menu}
        <div style={{ padding: '18px 20px 14px', color: '#7a8796', fontSize: 13 }}>Version 4 (new screens) · engine {board?.version ?? '…'}</div></Sider>}
      <Drawer open={drawer} onClose={() => setDrawer(false)} placement="left" width={270} styles={{ body: { padding: 0 } }} title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><img src={APP_LOGO} alt="" width={MAIN_HOST ? 36 : 26} height={MAIN_HOST ? 36 : 26} style={{ borderRadius: MAIN_HOST ? 13 : 6 }} />Audit Desk</span>}>{menu}</Drawer>
      <Layout>
        <Header style={{ paddingInline: phone ? 10 : undefined, position: 'sticky', top: 0, zIndex: 20, display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid ' + (dark ? '#2a3542' : '#e3e8ee') }}>
          {phone && <Button aria-label="Menu" icon={<MenuOutlined />} onClick={() => setDrawer(true)} />}
          <Space.Compact>
            <Tooltip title="Back (Alt+←)"><Button aria-label="Back" icon={<ArrowLeftOutlined />} onClick={() => nav(-1)} /></Tooltip>
            <Tooltip title="Forward (Alt+→)"><Button aria-label="Forward" icon={<ArrowRightOutlined />} onClick={() => nav(1)} /></Tooltip>
          </Space.Compact>
          {!phone && <Breadcrumb items={crumbs} className="top-crumb" style={{ marginInlineStart: 12, fontSize: 15 }} />}
          {!phone && <div style={{ marginInlineStart: 12 }}><GlobalSearch screens={names} width="min(300px, 22vw)" /></div>}
          {stale && board && <Tooltip title="These are the numbers from your last visit. Fresh numbers replace them in a few seconds."><Tag color="processing" style={{ marginInlineStart: 8 }}>Updating… (numbers of {board.at.slice(11, 16)})</Tag></Tooltip>}
          <div style={{ flex: 1 }} />
          <ConnChip phone={phone} />
          {phone ? <Dropdown trigger={['click']} menu={{ items: [
              { key: 'zin', icon: <ZoomInOutlined />, label: 'Bigger', disabled: zi === ZOOMS.length - 1 },
              { key: 'zout', icon: <ZoomOutOutlined />, label: 'Smaller', disabled: zi === 0 },
              { key: 'z1', label: `Normal size (now ${Math.round(zoom * 100)}%)` },
              { key: 'ref', icon: <ReloadOutlined />, label: 'Fresh numbers' },
              { key: 'dark', icon: dark ? <SunOutlined /> : <MoonOutlined />, label: dark ? 'Light screen' : 'Dark screen' }],
              onClick: e => { if (e.key === 'zin') setZoom(ZOOMS[zi + 1]); if (e.key === 'zout') setZoom(ZOOMS[zi - 1]); if (e.key === 'z1') setZoom(1); if (e.key === 'ref') reload(); if (e.key === 'dark') setDark(!dark); } }}>
              <Button data-tour="zoom" aria-label="Size, refresh and screen" icon={<MoreOutlined />} /></Dropdown> : <>
          <Space.Compact data-tour="zoom">
            <Tooltip title="Smaller"><Button aria-label="Smaller" icon={<ZoomOutOutlined />} disabled={zi === 0} onClick={() => setZoom(ZOOMS[zi - 1])} /></Tooltip>
            <Tooltip title="Back to normal size"><Button onClick={() => setZoom(1)} style={{ minWidth: 64 }}>{Math.round(zoom * 100)}%</Button></Tooltip>
            <Tooltip title="Bigger"><Button aria-label="Bigger" icon={<ZoomInOutlined />} disabled={zi === ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[zi + 1])} /></Tooltip>
          </Space.Compact>
          <Tooltip title="Fresh numbers now"><Button aria-label="Refresh" icon={<ReloadOutlined spin={loading} />} onClick={reload} /></Tooltip>
          <Tooltip title={dark ? 'Light screen' : 'Dark screen'}><Button aria-label="Light or dark" icon={dark ? <SunOutlined /> : <MoonOutlined />} onClick={() => setDark(!dark)} /></Tooltip></>}
          {(TOURS[sel] || []).length > 0 && <Tooltip title="The tool shows you this screen step by step"><Button type="primary" icon={<PlayCircleOutlined />} onClick={() => setTour(true)}>{phone ? '' : 'Show me'}</Button></Tooltip>}
        </Header>
        <Content style={{ padding: phone ? 14 : 28, maxWidth: 1400, width: '100%', margin: '0 auto' }}>
          {phone && <div style={{ marginBottom: 12 }}><GlobalSearch screens={names} width="100%" /></div>}
          {t && t.bad > 0 && sel !== '/todo' && <div role="status" style={{ marginBottom: 16 }} />}
          {/github\.io$/.test(window.location.hostname) && <Alert type="info" showIcon style={{ marginBottom: 16, fontSize: 15 }} message="This is the BACKUP copy of Audit Desk" description="The main app is audit.moreorderz.com. Use this copy only if the main app has a problem. Both use the same Google Drive data, so work in one copy at a time." action={<Button type="primary" href="https://audit.moreorderz.com/next/">Open the main app</Button>} />}
          <ConnBar />
          {children}
          <div style={{ height: 70 }} />
        </Content>
        {board && (() => { const j = nextJob(board); if (!j) return null; const here = (loc.pathname + loc.search) === j.to; return (
          <div role="status" aria-live="polite" style={{ position: 'sticky', bottom: 0, zIndex: 15, background: dark ? '#17202a' : '#ffffff', borderTop: '1px solid ' + (dark ? '#2a3542' : '#e3e8ee'), padding: phone ? '8px 12px' : '10px 28px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 -4px 14px rgba(20,32,46,.06)' }}>
            <span style={{ fontWeight: 700, color: '#1d4f91', whiteSpace: 'nowrap' }}>Step {j.step} of 5</span>
            <span style={{ flex: 1, fontSize: phone ? 14 : 16, fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: phone ? 'normal' : 'nowrap' }}>Next: {j.t}</span>
            {!here && <Button type="primary" onClick={() => nav(j.to)}>{j.btn} →</Button>}
          </div>); })()}
      </Layout>
      <Tour open={tour} onClose={() => setTour(false)} steps={steps} indicatorsRender={(c, total) => <span style={{ fontWeight: 600 }}>{c + 1} / {total}</span>} />
    </Layout>
  );
}

// Alt+← / Alt+→ like big programs
export function useKeys() { const nav = useNavigate(); useEffect(() => { const f = (e: KeyboardEvent) => { if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); nav(-1); } if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); nav(1); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [nav]); }
