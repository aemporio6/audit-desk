import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getBoard, type Board } from './bridge';

interface S { board: Board | null; loading: boolean; error: string; all: boolean; setAll: (b: boolean) => void; reload: () => void }
const Ctx = createContext<S>({ board: null, loading: true, error: '', all: false, setAll: () => {}, reload: () => {} });

export function DataProvider({ children }: { children: ReactNode }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const reload = useCallback(() => {
    setLoading(true); setError('');
    getBoard(all).then(b => setBoard(b)).catch(e => setError(String(e && e.message || e))).finally(() => setLoading(false));
  }, [all]);
  useEffect(() => { reload(); }, [reload]);
  // fresh numbers every 2 minutes (the engine re-reads Drive files by itself)
  useEffect(() => { const t = setInterval(() => getBoard(all).then(setBoard).catch(() => {}), 120000); return () => clearInterval(t); }, [all]);
  return <Ctx.Provider value={{ board, loading, error, all, setAll, reload }}>{children}</Ctx.Provider>;
}
export const useData = () => useContext(Ctx);
