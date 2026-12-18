import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getBoard, getStamp, type Board } from './bridge';

interface S { board: Board | null; loading: boolean; error: string; all: boolean; setAll: (b: boolean) => void; reload: () => void }
const Ctx = createContext<S>({ board: null, loading: true, error: '', all: false, setAll: () => {}, reload: () => {} });

export function DataProvider({ children }: { children: ReactNode }) {
  const [board, setBoard] = useState<Board | null>(null);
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
  return <Ctx.Provider value={{ board, loading, error, all, setAll, reload }}>{children}</Ctx.Provider>;
}
export const useData = () => useContext(Ctx);
