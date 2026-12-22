import type { AnalyzedMove } from '../../core/chessTypes';
import { scoreToWinPct } from '../../core/accuracy';
import { CLASSIFICATION_META } from '../../assets/badges/ClassificationBadge';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  height?: number;
  onSelectPly: (ply: number) => void;
}

const MARKER_TYPES = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);

export function EvalGraph({ moves, currentPly, height = 84, onSelectPly }: EvalGraphProps) {
  const width = 360;
  const totalPlies = moves.length;

  if (totalPlies === 0) {
    return (
      <div
        style={{
          height,
          background: 'var(--bg-well)',
          borderRadius: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        Evaluation graph appears after review
      </div>
    );
  }

  const points: Array<{ ply: number; x: number; y: number; cls?: string }> = [
    { ply: 0, x: 0, y: height / 2 },
  ];

  for (const m of moves) {
    const winW = scoreToWinPct(m.evalAfter, 'w');
    const x = (m.ply / totalPlies) * width;
    const y = height - (winW / 100) * height;
    points.push({ ply: m.ply, x, y, cls: m.classification });
  }

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const curX = Math.max(0, Math.min(width, (currentPly / totalPlies) * width));

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSelectPly(Math.round(frac * totalPlies));
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      style={{
        width: '100%',
        height,
        borderRadius: 6,
        background: '#191816',
        cursor: 'pointer',
        display: 'block',
        border: '1px solid var(--border-subtle)',
      }}
      onPointerDown={handlePointer}
      onPointerMove={(e) => {
        if (e.buttons === 1) handlePointer(e);
      }}
      role="img"
      aria-label="Evaluation advantage graph"
    >
      {/* White advantage filled area */}
      <path d={areaPath} fill="#f2f1ed" />
      {/* Midline */}
      <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="rgba(129, 182, 76, 0.45)" strokeWidth="1" />
      {/* Smooth contour */}
      <path d={linePath} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth="1.2" />
      {/* Current ply vertical marker */}
      <line x1={curX} y1="0" x2={curX} y2={height} stroke="#81b64c" strokeWidth="2.2" />

      {/* Critical move classification dots */}
      {points.map((p) => {
        if (!p.cls || !MARKER_TYPES.has(p.cls)) return null;
        const meta = CLASSIFICATION_META[p.cls as keyof typeof CLASSIFICATION_META];
        return (
          <circle
            key={p.ply}
            cx={p.x}
            cy={Math.max(4, Math.min(height - 4, p.y))}
            r={p.ply === currentPly ? 4.5 : 3}
            fill={meta.color}
            stroke="#1b1a18"
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
}
