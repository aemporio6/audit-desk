import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { call, getAccounts, type AccountFull, type Ans, type Conn, type DItem } from './bridge';
import { useData } from './data';

// One place that knows if Google Drive is connected, when it was last checked, and what is being read right now.
interface S { c: Conn | null; busy: boolean; note: string; connect: (keep?: boolean) => Promise<Ans>; look: () => void }
const Ctx = createContext<S>({ c: null, busy: false, note: '', connect: async () => ({ ok: false }), look: () => {} });
export function ConnProvider({ children }: { children: ReactNode }) {
  const [c, setC] = useState<Conn | null>(null); const [busy, setBusy] = useState(false); const [note, setNote] = useState(''); const alive = useRef(true);
  const look = useCallback(() => { call<Conn>('conn').then(x => { if (alive.current) setC(x); }).catch(() => {}); }, []);
  useEffect(() => { alive.current = true; look(); const t = setInterval(() => { if (!document.hidden) look(); }, 2500); return () => { alive.current = false; clearInterval(t); }; }, [look]);
  const connect = async (keep = true) => { setBusy(true); setNote(''); try { const r = await call<Ans>('connect', keep); setNote(String(r.why || '')); look(); return r; } catch (e) { const r = { ok: false, why: String((e as Error).message || e) }; setNote(r.why); return r; } finally { setBusy(false); } };
  return <Ctx.Provider value={{ c, busy, note, connect, look }}>{children}</Ctx.Provider>;
}
export const useConn = () => useContext(Ctx);

export const ago = (iso?: string) => { if (!iso) return 'never'; const m = Math.floor((Date.now() - Date.parse(iso)) / 60000); if (Number.isNaN(m)) return 'never'; if (m < 1) return 'just now'; if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`; const h = Math.floor(m / 60); if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`; const d = Math.floor(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`; };
export const when = (iso?: string) => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

// what you picked in Google Drive, carried to "Start audit" (kept if the page is reloaded)
const KEY = 'ad4-basket';
export const basket = { get: (): DItem[] => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { return []; } }, set: (L: DItem[]) => { try { sessionStorage.setItem(KEY, JSON.stringify(L)); } catch { /* fine */ } } };

// every account the tool knows – also those without a single file yet
export function useAccounts() { const { board } = useData(); const [L, setL] = useState<AccountFull[]>([]); useEffect(() => { getAccounts().then(d => setL(d?.accounts ?? [])).catch(() => {}); }, [board?.at]); return L; }
