import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getBoard, getStamp, type Board } from './bridge';

interface S { board: Board | null; stale: boolean; loading: boolean; error: string; all: boolean; setAll: (b: boolean) => void; reload: () => void }
const Ctx = createContext<S>({ board: null, stale: false, loading: true, error: '', all: false, setAll: () => {}, reload: () => {} });

// months before the first audited one that only have a cost sheet are not a job: they are kept apart (live 28-12: 97 of 105 “cannot audit” lines were such old months)
export function splitOld(b: Board): Board { if (b.older || !b.cells.length) return b; const from = b.cells.reduce((m, c) => (c.month < m ? c.month : m), '9999'); const old = (x: Board['todo'][number]) => x.type === 'cannot' && x.month < from; return { ...b, older: b.todo.filter(old), todo: b.todo.filter(x => !old(x)) }; }

export function DataProvider({ children }: { children: ReactNode }) {
  // the last numbers are shown at once (kept on this device), then replaced by fresh ones when the engine is ready
  const cached = (): Board | null => { try { const b = JSON.parse(localStorage.getItem('ad4-board') || 'null'); return b ? splitOld(b) : null; } catch { return null; } };
  const [board, setBoardRaw] = useState<Board | null>(cached); const [stale, setStale] = useState(() => !!cached());
  const setBoard = (raw: Board) => { const b = splitOld(raw); setBoardRaw(b); setStale(false); try { const t = JSON.stringify(b); if (t.length < 1500000 && !(b as { enc?: boolean }).enc) localStorage.setItem('ad4-board', t); else localStorage.removeItem('ad4-board'); /* leaves room for the Google pass and the drafts */ } catch { /* full or private */ } };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // every month is shown from the start (owner 27-12: “the accounts do not show” – the last-3-months view hid 11 of 15); the choice is remembered
  const [all, setAllRaw] = useState(() => { try { return localStorage.getItem('ad4-all') !== '0'; } catch { return true; } }); const setAll = (b: boolean) => { setAllRaw(b); try { localStorage.setItem('ad4-all', b ? '1' : '0'); } catch { /* fine */ } }; const seen = useRef(-1);
  const reload = useCallback(() => {
    setLoading(true); setError('');
    getStamp().then(st => { seen.current = st; return getBoard(all); }).then(b => setBoard(b)).catch(e => setError(String(e && e.message || e))).finally(() => setLoading(false));
  }, [all]);
  useEffect(() => { reload(); }, [reload]);
  // fresh numbers as soon as the engine's data changes (files read from Drive, a fix, a lock): it is asked every 3 seconds
  const calm = useRef({ st: -1, n: 0 }); /* while files or settings are still coming in, it waits until nothing changed for 3 seconds (at most 12): at the start the same board was worked out three times */
  useEffect(() => { const t = setInterval(() => { getStamp().then(st => { if (seen.current >= 0 && st !== seen.current) { const c = calm.current; if (c.st !== st && c.n < 4) { c.st = st; c.n++; return; } c.n = 0; c.st = -1; seen.current = st; getBoard(all).then(setBoard).catch(() => {}); } }).catch(() => {}); }, 3000); return () => clearInterval(t); }, [all]);
  return <Ctx.Provider value={{ board, stale, loading, error, all, setAll, reload }}>{children}</Ctx.Provider>;
}
export const useData = () => useContext(Ctx);
