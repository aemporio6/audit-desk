import { StrictMode, Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { Refine } from '@refinedev/core';
import routerProvider from '@refinedev/react-router-v6';
import { App as AntApp, ConfigProvider, theme as antTheme } from 'antd';
import enGB from 'antd/locale/en_GB';
import { theme } from './ui/theme';
import { Shell, useKeys } from './ui/Shell';
import { GuideProvider } from './ui/guide';
import { DataProvider } from './engine/data';
import { ConnProvider } from './engine/conn';
import { setFavicon } from './ui/Brand';
import { engine } from './engine/bridge';
setFavicon();
engine().catch(() => { /* the page shows the message */ }); // the engine starts at once, not only after the first screen is drawn
// seen once live (28-12): the first screen was drawn from memory but never came alive. If that happens the page opens itself again, once.
let alive = false; setTimeout(() => { try { if (alive || sessionStorage.getItem('ad4-again')) return; sessionStorage.setItem('ad4-again', '1'); location.reload(); } catch { /* private window */ } }, 15000);
import { Skeleton } from 'antd';
const Today = lazy(() => import('./pages/Today'));
const Board = lazy(() => import('./pages/Board'));
const TodoPage = lazy(() => import('./pages/Todo'));
const MissingPage = lazy(() => import('./pages/Missing'));
const Close = lazy(() => import('./pages/Close'));
const LedgerPage = lazy(() => import('./pages/Ledger'));
const Rules = lazy(() => import('./pages/Rules'));
const Cases = lazy(() => import('./pages/Cases'));
const Bank = lazy(() => import('./pages/Bank'));
const Accounts = lazy(() => import('./pages/Accounts'));
const Import = lazy(() => import('./pages/Import'));
const GroupPage = lazy(() => import('./pages/Group'));
const Trends = lazy(() => import('./pages/Trends'));
const Scores = lazy(() => import('./pages/Scores'));
const Fixes = lazy(() => import('./pages/Fixes'));
const Settings = lazy(() => import('./pages/Settings'));
const Partners = lazy(() => import('./pages/Partners'));
const Held = lazy(() => import('./pages/Held'));
const Health = lazy(() => import('./pages/Health'));
const StockPage = lazy(() => import('./pages/Stock'));
const HistoryPage = lazy(() => import('./pages/History'));
const Lists = lazy(() => import('./pages/Lists'));
const Drive = lazy(() => import('./pages/Drive'));
const Start = lazy(() => import('./pages/Start'));
const HisabPage = lazy(() => import('./pages/Hisab'));
const Run = lazy(() => import('./pages/Run'));
const HisabAcct = lazy(() => import('./pages/HisabAcct'));

function Routed() {
  useKeys();
  return (
    <Shell>
      <Suspense fallback={<Skeleton active paragraph={{ rows: 6 }} />}><Routes>
        <Route path="/" element={<Today />} />
        <Route path="/board" element={<Board />} />
        <Route path="/todo" element={<TodoPage />} />
        <Route path="/missing" element={<MissingPage />} />
        <Route path="/close" element={<Close />} />
        <Route path="/rules" element={<Rules />} />
        <Route path="/cases" element={<Cases />} />
        <Route path="/bank" element={<Bank />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/import" element={<Import />} />
        <Route path="/group" element={<GroupPage />} />
        <Route path="/trends" element={<Trends />} />
        <Route path="/scores" element={<Scores />} />
        <Route path="/fixes" element={<Fixes />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/partners" element={<Partners />} />
        <Route path="/held" element={<Held />} />
        <Route path="/health" element={<Health />} />
        <Route path="/stock" element={<StockPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/lists" element={<Lists />} />
        <Route path="/drive" element={<Drive />} />
        <Route path="/run" element={<Run />} />
        <Route path="/hisab" element={<HisabPage />} />
        <Route path="/hisab/:id" element={<HisabAcct />} />
        <Route path="/start" element={<Start />} />
        <Route path="/audit/:acct/:month" element={<LedgerPage />} />
        <Route path="*" element={<Today />} />
      </Routes></Suspense>
    </Shell>
  );
}

function Root() {
  useEffect(() => { alive = true; try { sessionStorage.removeItem('ad4-again'); } catch { /* fine */ } }, []);
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('ad4-theme') === 'dark'; } catch { return false; } });
  useEffect(() => { const f = (e: Event) => setDark(!!(e as CustomEvent).detail); window.addEventListener('ad4-theme', f); return () => window.removeEventListener('ad4-theme', f); }, []);
  const t = theme(dark);
  return (
    <ConfigProvider locale={enGB} theme={{ ...t, algorithm: dark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm }}>
      <AntApp>
        <HashRouter>
          <Refine routerProvider={routerProvider} options={{ disableTelemetry: true, syncWithLocation: true }}
            resources={[{ name: 'today', list: '/' }, { name: 'board', list: '/board' }, { name: 'todo', list: '/todo' }, { name: 'missing', list: '/missing' }, { name: 'close', list: '/close' }]}>
            <GuideProvider><DataProvider><ConnProvider><Routed /></ConnProvider></DataProvider></GuideProvider>
          </Refine>
        </HashRouter>
      </AntApp>
    </ConfigProvider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
