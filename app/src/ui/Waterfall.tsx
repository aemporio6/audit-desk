import { money, type Bridge } from '../engine/bridge';

// A bridge drawn as a waterfall: totals as full bars, steps as floating bars going up (green) or down (red).
export function Waterfall({ b }: { b: Bridge }) {
  const rows = b.steps.filter(s => s.k === 'total' || s.v !== 0); let run = 0; const bars = rows.map(s => { if (s.k === 'total') { run = s.v; return { s, a: 0, z: s.v }; } const a = run; run += s.v; return { s, a, z: run }; });
  const lo = Math.min(0, ...bars.flatMap(x => [x.a, x.z])), hi = Math.max(1, ...bars.flatMap(x => [x.a, x.z]));
  const W = 1000, rowH = 38, L = 380, R = 130, X = (v: number) => L + (W - L - R) * (v - lo) / (hi - lo || 1);
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * rowH + 10}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="From profit to money in the bank">
      {lo < 0 && <line x1={X(0)} x2={X(0)} y1={0} y2={rows.length * rowH} stroke="#a9b4c0" />}
      {bars.map((x, i) => { const y = i * rowH + 6, tot = x.s.k === 'total', c = tot ? '#1d4f91' : x.s.v >= 0 ? '#1c7a44' : '#b4271f';
        return <g key={i}><text x={0} y={y + 20} fontSize={15} fontWeight={tot ? 700 : 400} fill="#14202e">{x.s.t}</text>
          <rect x={Math.min(X(x.a), X(x.z))} y={y + 4} width={Math.max(2, Math.abs(X(x.z) - X(x.a)))} height={rowH - 14} rx={3} fill={c} opacity={tot ? 1 : 0.85} />
          <text x={W - 4} y={y + 20} fontSize={15} textAnchor="end" fontWeight={tot ? 700 : 500} fill={c}>{tot ? money(x.s.v) : (x.s.v > 0 ? '+' : '') + money(x.s.v)}</text></g>; })}
    </svg>
  );
}
