import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getBoard, getStamp, type Board } from './bridge';

interface S { board: Board | null; stale: boolean; loading: boolean; error: string; all: boolean; setAll: (b: boolean) => void; reload: () => void }
const Ctx = createContext<S>({ board: null, stale: false, loading: true, error: '', all: false, setAll: () => {}, reload: () => {} });

export function DataProvider({ children }: { children: ReactNode }) {
  // the last numbers are shown at once (kept on this device), then replaced by fresh ones when the engine is ready
  const cached = (): Board | null => { try { return JSON.parse(localStorage.getItem('ad4-board') || 'null'); } catch { return null; } };
  const [board, setBoardRaw] = useState<Board | null>(cached); const [stale, setStale] = useState(() => !!cached());
  const setBoard = (b: Board) => { setBoardRaw(b); setStale(false); try { localStorage.setItem('ad4-board', JSON.stringify(b)); } catch { /* full or private */ } };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false); const seen = useRef(-1);
  const reload = useCallback(() => {
    setLoading(true); setError('');
    getStamp().then(st => { seen.current = st; return getBoard(all); }).then(b => setBoard(b)).catch(e => setError(String(e && e.message || e))).finally(() => setLoading(false));
  }, [all]);
  useEffect(() => { reload(); }, [reload]);
  // fresh numbers as soon as the engine's data changes (files read from Drive, a fix, a lock): it is asked every 3 seconds
  useEffect(() => { const t = setInterval(() => { getStamp().then(st => { if (seen.current >= 0 && st !== seen.current) { seen.current = st; getBoard(all).then(setBoard).catch(() => {}); } }).catch(() => {}); }, 3000); return () => clearInterval(t); }, [all]);
  return <Ctx.Provider value={{ board, stale, loading, error, all, setAll, reload }}>{children}</Ctx.Provider>;
}
export const useData = () => useContext(Ctx);
